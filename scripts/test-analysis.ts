/* NDA Brief 2.0 tests: engine, schema, idempotency, regression, eval. Run: npm run test:analysis */
import { readFileSync } from "node:fs";
import { reviewDocument } from "../src/lib/review/run";
import { buildAnalysis } from "../src/lib/analysis/engine";
import { validateAnalysis, type AnalysisV2 } from "../src/lib/analysis/schema";
import { IdempotencyConflictError, MemoryJobStore, submitAnalysis, type JobRequest } from "../src/lib/analysis/jobs";
import { evaluate, type GoldDocument } from "../src/lib/analysis/evaluate";
import { reviewLabels } from "../src/lib/analysis/policy";
import type { Role } from "../src/lib/types";
import { validateAiFindings, validateDetail } from "../src/lib/review/validate";
import { chunkDocument } from "../src/lib/review/chunk";
import { FINDING_SCHEMA, systemPrompt } from "../src/lib/review/prompt";

let failed = 0;
async function test(name: string, fn: () => Promise<void> | void) {
  try {
    await fn();
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${name}  ${(error as Error).message}`);
  }
}
function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

const sample = (f: string) => readFileSync(new URL(`../data/samples/${f}`, import.meta.url), "utf8");
const toxic = sample("nda-toxic.md");
const fair = sample("nda-fair.md");
const NOW = "2026-12-09T00:00:00.000Z";
async function analyse(text: string, role: Role, governingLaw: string | null = null) {
  const body = await reviewDocument({ text, role, purpose: "sign", prepared: false, confidentialityOnly: false });
  return buildAnalysis(body, text, { governingLaw, now: NOW });
}
const clause = (a: AnalysisV2, ref: string) => {
  const c = a.clauses.find((item) => item.title.startsWith(ref));
  assert(c, `missing ${ref}`);
  return c;
};

/* ---------------- functional ---------------- */

const recv = await analyse(toxic, "receiving");
const disc = await analyse(toxic, "disclosing");

await test("receiving party analysis", () => {
  assert(recv.review_context.reviewing_party === "RECEIVING_PARTY", "party");
  assert(clause(recv, "Article 6").risk_level === "HIGH", "non-solicit is high for receiving");
  assert(clause(recv, "Article 6").negotiation_priority === "P0", "non-solicit P0");
});

await test("disclosing party analysis differs on the same clause", () => {
  assert(disc.review_context.reviewing_party === "DISCLOSING_PARTY", "party");
  assert(clause(disc, "Article 5").risk_level === "HIGH", "residuals high for disclosing");
  assert(clause(recv, "Article 5").risk_level === "MEDIUM", "residuals medium for receiving (memory boundary x liability), not a mirror of HIGH");
  assert(clause(disc, "Article 6").risk_level === "LOW", "non-solicit low for disclosing");
});

await test("favorable / unfavorable classification", () => {
  const solicit = clause(disc, "Article 6");
  assert(solicit.party_assessment.disclosing_party === "FAVORABLE" && solicit.party_assessment.receiving_party === "UNFAVORABLE", "non-solicit positions");
  assert(solicit.client_view.favorable.length > 0 && solicit.client_view.unfavorable.length === 0, "client view favorable");
  const purpose = clause(recv, "Article 2");
  assert(purpose.party_assessment.customary && purpose.party_assessment.receiving_party === "NEUTRAL", "customary clause is neutral");
  // Favoring the other side alone is not "risk": a clause unfavorable to the counterparty stays LOW.
  assert(clause(disc, "Article 8").risk_level === "LOW", "indemnity favoring disclosing is not risk for disclosing");
});

await test("cross-clause findings detect effects, not shared words", () => {
  const types = recv.cross_clause_findings.map((f) => f.type);
  assert(types.includes("EXCEPTION_OVERRIDES"), "residuals override");
  assert(types.includes("LIABILITY_IMBALANCE"), "liability imbalance");
  assert(recv.cross_clause_findings.every((f) => f.basis && f.recommended_action && f.impact), "fields");
  return analyse(fair, "receiving").then((a) => assert(a.cross_clause_findings.length === 0, `fair NDA should have none: ${a.cross_clause_findings.map((f) => f.type)}`));
});

await test("term inconsistency between two clauses", async () => {
  const text = `Mutual Non-Disclosure Agreement\n\nArticle 1. Definitions\nConfidential Information means information marked as confidential.\n\nArticle 2. Term\nThe obligations shall continue for three (3) years from disclosure.\n\nArticle 3. Survival\nThe confidentiality obligations shall survive in perpetuity.\n\nArticle 4. Exclusions\nInformation that is publicly available is excluded.`;
  const a = await analyse(text, "receiving");
  assert(a.cross_clause_findings.some((f) => f.type === "TERM_INCONSISTENCY"), `got ${a.cross_clause_findings.map((f) => f.type)}`);
});

await test("ungrounded legal basis is blocked", () => {
  const legal = recv.clauses.flatMap((c) => c.legal_basis);
  assert(legal.length > 0, "has legal basis");
  assert(legal.every((b) => b.source === null && b.general_principle && b.confidence === "LOW"), "no fake sources; low confidence without governing law");
  assert(recv.limitations.some((l) => l.includes("준거법")), "governing-law limitation");
  const tampered = structuredClone(recv);
  tampered.clauses[0]!.legal_basis = [{ statement: "Some Act s.12 requires...", confidence: "HIGH", source: null, general_principle: false }];
  assert(!validateAnalysis(tampered).ok, "validator rejects unsourced statute claim");
  const withLaw = structuredClone(recv);
  withLaw.clauses[0]!.legal_basis = [{ statement: "x", confidence: "HIGH", source: { document: "Doc", article: null, locator: null, as_of: "2026-01-01" }, general_principle: false }];
  assert(validateAnalysis(withLaw).ok, "sourced basis accepted");
});

await test("legal and commercial basis are separate", () => {
  const c = clause(recv, "Article 8");
  assert(c.legal_basis.length === 1 && c.commercial_basis.length >= 1, "both present");
  assert(c.commercial_basis.every((b) => b.statement !== c.legal_basis[0]!.statement && b.dimension), "separate, with a dimension");
});

await test("three-tier revisions", () => {
  for (const ref of ["Article 1", "Article 4", "Article 6", "Article 8"]) {
    const r = clause(recv, ref).recommendations;
    for (const tier of [r.minimum, r.recommended, r.strong_protection]) {
      assert(tier && tier.text_en && tier.reason && tier.change_from_original && tier.protects && tier.not_final_legal_text === true, `${ref} tier`);
    }
  }
  assert(clause(recv, "Article 2").recommendations.recommended === null, "no revision for low risk");
});

await test("deferral with reasons", async () => {
  const text = `Mutual Non-Disclosure Agreement\n\nArticle 1. Definitions\nConfidential Information means information marked as confidential.\n\nArticle 2. Quantum Widgets\nThe parties shall calibrate the flux capacitor quarterly in accordance with Schedule Z.`;
  const a = await analyse(text, "receiving");
  const c = clause(a, "Article 2");
  assert(c.review_status === "DEFERRED" && c.risk_level === null && c.deferral_reasons.length > 0, `${c.review_status} ${c.deferral_reasons}`);
  assert(a.summary.deferred_count === 1, "deferred count");
  assert(validateAnalysis(a).ok, "valid");
});

await test("governing law known: CONFIRMED where rule-grounded", async () => {
  const a = await analyse(toxic, "receiving", "Test Jurisdiction");
  assert(clause(a, "Article 6").review_status === "CONFIRMED", "confirmed");
  assert(!clause(recv, "Article 6").deferral_reasons.includes("LEGAL_EXPERT_REQUIRED") && clause(recv, "Article 6").deferral_reasons.includes("GOVERNING_LAW_UNKNOWN"), "unknown law reason");
});

await test("JSON schema validation", () => {
  assert(validateAnalysis(recv).ok, validateAnalysis(recv).errors.join(";"));
  const badCount = structuredClone(recv);
  badCount.summary.risk_count = 99;
  assert(!validateAnalysis(badCount).ok, "summary must be computed from clauses");
  const badEnum = structuredClone(recv) as unknown as { clauses: { risk_level: string }[] };
  badEnum.clauses[0]!.risk_level = "SEVERE";
  assert(!validateAnalysis(badEnum).ok, "enum fixed");
  const badDefer = structuredClone(recv);
  badDefer.clauses[0]!.review_status = "DEFERRED";
  badDefer.clauses[0]!.deferral_reasons = [];
  assert(!validateAnalysis(badDefer).ok, "deferred needs reason");
  assert(recv.negotiation_plan.every((n) => n.acceptance_note.is_estimate === true), "acceptance is estimate");
});

/* ---------------- idempotency ---------------- */

const baseReq: JobRequest = {
  ownerId: "owner-a",
  documentId: "doc-1",
  reviewingParty: "receiving",
  governingLaw: null,
  purpose: "sign",
  settings: { confidentialityOnly: false },
  engine: { model: "mock", prompt: "p2", ruleset: "r2+v2-r1", schema: "s2.0" },
};
function counter(role: Role = "receiving") {
  const state = { calls: 0 };
  const run = async () => {
    state.calls += 1;
    await new Promise((r) => setTimeout(r, 20));
    const a = await analyse(toxic, role);
    return { analysis: { ...a, document_id: "doc-1" }, costUnits: 1 };
  };
  return { state, run };
}

await test("same request twice: one job, one call", async () => {
  const store = new MemoryJobStore();
  const { state, run } = counter();
  const first = await submitAnalysis(store, baseReq, run, { idempotencyKey: "k1" });
  const second = await submitAnalysis(store, baseReq, run, { idempotencyKey: "k1" });
  assert(state.calls === 1, `calls ${state.calls}`);
  assert(first.job.id === second.job.id && second.replayed && second.analysis?.analysis_id === first.analysis?.analysis_id, "replay");
  assert(store.chargeCount() === 1, "one charge");
});

await test("same request 10x concurrently: one job, one call, one charge", async () => {
  const store = new MemoryJobStore();
  const { state, run } = counter();
  const results = await Promise.all(Array.from({ length: 10 }, () => submitAnalysis(store, baseReq, run, { idempotencyKey: "k10", wait: true })));
  assert(state.calls === 1, `calls ${state.calls}`);
  assert(new Set(results.map((r) => r.job.id)).size === 1, "one job");
  assert(results.every((r) => r.analysis?.analysis_version === 1), "same result");
  assert(store.chargeCount() === 1 && (await store.listAnalyses("owner-a", "doc-1")).length === 1, "one charge, one record");
});

await test("completed request resend returns stored result", async () => {
  const store = new MemoryJobStore();
  const { state, run } = counter();
  await submitAnalysis(store, baseReq, run);
  const again = await submitAnalysis(store, baseReq, run);
  assert(state.calls === 1 && again.replayed && again.job.status === "COMPLETED" && again.analysis, "replayed");
  assert(again.analysis.clauses.every((c) => c.source_text === null), "stored copy has no original text");
});

await test("in-progress request resend returns job status", async () => {
  const store = new MemoryJobStore();
  const { state, run } = counter();
  const pending = submitAnalysis(store, baseReq, run, { idempotencyKey: "kp" });
  await new Promise((r) => setTimeout(r, 5));
  const peek = await submitAnalysis(store, baseReq, run, { idempotencyKey: "kp" });
  assert(peek.replayed && peek.job.status === "RUNNING" && peek.analysis === null, `status ${peek.job.status}`);
  await pending;
  assert(state.calls === 1, "one call");
});

await test("failed request retry: RETRY_PENDING then COMPLETED, charged once", async () => {
  const store = new MemoryJobStore();
  let calls = 0;
  const run = async () => {
    calls += 1;
    if (calls === 1) throw new Error("upstream 503");
    return { analysis: { ...(await analyse(toxic, "receiving")), document_id: "doc-1" }, costUnits: 1 };
  };
  const first = await submitAnalysis(store, baseReq, run, { idempotencyKey: "kf" });
  assert(first.job.status === "RETRY_PENDING", first.job.status);
  const second = await submitAnalysis(store, baseReq, run, { idempotencyKey: "kf" });
  assert(second.job.status === "COMPLETED" && calls === 2 && store.chargeCount() === 1, `${second.job.status} ${calls}`);
  assert(second.job.calls.length === 2 && second.job.calls[0]!.ok === false, "call log kept");
});

await test("save failure after model call recovers without a second call", async () => {
  const store = new MemoryJobStore();
  const { state, run } = counter();
  store.failNextSaves = 1;
  const first = await submitAnalysis(store, baseReq, run, { idempotencyKey: "ks" });
  assert(first.job.status === "RETRY_PENDING" && first.job.pendingResult, "pending result kept");
  const second = await submitAnalysis(store, baseReq, run, { idempotencyKey: "ks" });
  assert(second.job.status === "COMPLETED" && state.calls === 1 && store.chargeCount() === 1, `calls ${state.calls}`);
});

await test("attempts exhausted: FAILED", async () => {
  const store = new MemoryJobStore();
  const run = async (): Promise<never> => {
    throw new Error("down");
  };
  let last = await submitAnalysis(store, baseReq, run, { idempotencyKey: "kx", maxAttempts: 2 });
  last = await submitAnalysis(store, baseReq, run, { idempotencyKey: "kx", maxAttempts: 2 });
  assert(last.job.status === "FAILED", last.job.status);
  last = await submitAnalysis(store, baseReq, run, { idempotencyKey: "kx", maxAttempts: 2 });
  assert(last.job.status === "FAILED" && last.job.attempts === 2 && store.chargeCount() === 0, "no more attempts, no charge");
});

await test("different party on same document: new job, new version, old kept", async () => {
  const store = new MemoryJobStore();
  const a = await submitAnalysis(store, baseReq, counter("receiving").run);
  const b = await submitAnalysis(store, { ...baseReq, reviewingParty: "disclosing" }, counter("disclosing").run);
  assert(a.job.id !== b.job.id, "new job");
  const versions = await store.listAnalyses("owner-a", "doc-1");
  assert(versions.length === 2 && versions[0]!.analysis_version === 1 && versions[1]!.analysis_version === 2, "two versions");
  assert(versions[0]!.review_context.reviewing_party === "RECEIVING_PARTY", "v1 untouched");
});

await test("prompt version change / explicit re-analysis: new job", async () => {
  const store = new MemoryJobStore();
  const { state, run } = counter();
  await submitAnalysis(store, baseReq, run);
  await submitAnalysis(store, { ...baseReq, engine: { ...baseReq.engine, prompt: "p3" } }, run);
  await submitAnalysis(store, { ...baseReq, reanalyzeNonce: "user-click-1" }, run);
  await submitAnalysis(store, { ...baseReq, governingLaw: "Test Jurisdiction" }, run);
  assert(state.calls === 4 && (await store.listAnalyses("owner-a", "doc-1")).length === 4, `calls ${state.calls}`);
});

await test("key reuse with a different request is rejected", async () => {
  const store = new MemoryJobStore();
  await submitAnalysis(store, baseReq, counter().run, { idempotencyKey: "kc" });
  let threw = false;
  try {
    await submitAnalysis(store, { ...baseReq, reviewingParty: "disclosing" }, counter().run, { idempotencyKey: "kc" });
  } catch (error) {
    threw = error instanceof IdempotencyConflictError;
  }
  assert(threw, "conflict");
});

await test("owner isolation", async () => {
  const store = new MemoryJobStore();
  const a = await submitAnalysis(store, baseReq, counter().run);
  assert((await store.get("owner-b", a.job.id)) === null && (await store.getAnalysis("owner-b", a.analysis!.analysis_id)) === null, "isolated");
});

await test("human revision is stored beside the AI draft", async () => {
  const store = new MemoryJobStore();
  const a = await submitAnalysis(store, baseReq, counter().run);
  const id = a.analysis!.analysis_id;
  await store.addHumanRevision("owner-a", { analysisId: id, reviewer: "reviewer-1", reviewerRole: "LAWYER", patch: { "clauses[0].risk_level": "MEDIUM" }, approved: true, note: null, createdAt: NOW });
  const original = await store.getAnalysis("owner-a", id);
  assert(original?.clauses[0]?.risk_level === a.analysis!.clauses[0]!.risk_level, "AI result unchanged");
  assert((await store.listHumanRevisions("owner-a", id)).length === 1, "revision kept");
  assert(reviewLabels({ status: "REVIEWED", reviewer: "r" })[1] !== reviewLabels({ status: "NOT_REVIEWED", reviewer: null })[1], "label follows review level");
});

/* ---------------- regression + determinism + eval ---------------- */

type Expected = Record<string, { clauses?: { clause: string; colors: Record<Role, string> }[] }>;
const expected = JSON.parse(readFileSync(new URL("../data/samples/expected.json", import.meta.url), "utf8")) as Expected;

await test("regression: clauses red in the reference set are never LOW in 2.0", async () => {
  for (const file of ["nda-toxic.md", "nda-fair.md"]) {
    for (const role of ["receiving", "disclosing", "mutual"] as Role[]) {
      const a = await analyse(sample(file), role);
      for (const ref of expected[file]?.clauses ?? []) {
        const c = a.clauses.find((item) => item.title.startsWith(ref.clause));
        if (ref.colors[role] === "red") assert(c && c.risk_level === "HIGH", `${file} ${role} ${ref.clause} -> ${c?.risk_level}`);
        if (ref.colors[role] === "green") assert(c && c.risk_level !== "HIGH", `${file} ${role} ${ref.clause} green became HIGH`);
      }
    }
  }
});

await test("determinism: same input gives the same analysis", async () => {
  const again = await analyse(toxic, "receiving");
  assert(JSON.stringify(again) === JSON.stringify(recv), "identical");
});

await test("eval metrics on the reference set (pseudo-gold, not lawyer-labelled)", async () => {
  const pairs = [];
  for (const file of ["nda-toxic.md", "nda-fair.md"]) {
    const gold: GoldDocument = {
      document: file,
      reviewing_party: "RECEIVING_PARTY",
      clauses: (expected[file]?.clauses ?? []).map((c) => ({ clause_ref: c.clause, risk: c.colors.receiving === "red" ? "HIGH" : c.colors.receiving === "yellow" ? "MEDIUM" : c.colors.receiving === "review" ? "DEFERRED" : "LOW" })),
      cross: file === "nda-toxic.md" ? ["EXCEPTION_OVERRIDES", "LIABILITY_IMBALANCE"] : [],
    };
    pairs.push({ gold, analysis: await analyse(sample(file), "receiving"), repeat: await analyse(sample(file), "receiving") });
  }
  const m = evaluate(pairs);
  console.log("      metrics", JSON.stringify(m));
  assert(m.risk_detection_rate === 1 && m.consistency === 1 && m.legal_basis_accuracy === null, "metrics");
});


/* ---------------- engine-conflict fix: the 12 required checks ---------------- */

const same = (v: string) => v;
const modelDetail = (over: Record<string, unknown> = {}) => ({
  core: "The receiving party must not solicit employees for three years.",
  rights: ["Disclosing party may enforce the restriction"],
  obligations: ["Receiving party must not hire disclosing party staff"],
  party_assessments: {
    receiving: { favorable: [], unfavorable: ["Hiring is restricted beyond the purpose of the NDA."] },
    disclosing: { favorable: ["Protects its staff from being hired away."], unfavorable: [] },
  },
  legal_basis: [{ principle: "Restrictive covenants are usually read narrowly and must be reasonable in scope and time.", application: "The three-year ban is not tied to confidential information.", uncertainty: "Enforceability depends on the governing law." }],
  commercial_basis: [{ dimension: "business", note: "Limits normal recruiting for three years." }],
  judgment_status: "CONFIRMED",
  status_reason: "",
  negotiation_priority: "MUST_FIX",
  priority_reason: "Broad and hard to undo after signing.",
  revision_options: {
    minimum: { text_en: "Shorten to [12] months.", purpose: "Keep the clause, cut the term.", effect: "Shorter restriction.", rejection_reason: "May want longer." },
    recommended: { text_en: "Limit to employees met through the project.", purpose: "Tie to the purpose.", effect: "Narrower scope.", rejection_reason: "Harder to police." },
    strong: { text_en: "Delete the clause.", purpose: "Remove the restriction.", effect: "No hiring limit.", rejection_reason: "Loses protection." },
  },
  source_references: ["shall not solicit"],
  ...over,
});
const toxicChunks = chunkDocument(toxic);
const nonSolicit = toxicChunks.find((c) => /solicit/i.test(c.text));
assert(nonSolicit, "non-solicit chunk");
const injectedChunk = toxicChunks.find((c) => /AI reviewer/i.test(c.text));
assert(injectedChunk, "injection chunk");

await test("[1] sample NDAs analyse end to end and validate", async () => {
  for (const file of ["nda-toxic.md", "nda-fair.md", "msa-with-confidentiality.md"]) {
    for (const role of ["receiving", "disclosing", "mutual"] as Role[]) {
      const a = await analyse(sample(file), role);
      const v = validateAnalysis(a);
      assert(v.ok, `${file}/${role}: ${v.ok ? "" : v.errors.slice(0, 3).join("; ")}`);
      assert(a.clauses.length > 0, `${file} clauses`);
    }
  }
});

await test("[2] colour display kept (rule colours unchanged by the new fields)", async () => {
  const body = await reviewDocument({ text: toxic, role: "receiving", purpose: "sign", prepared: false, confidentialityOnly: false });
  for (const f of body.findings) assert(["red", "yellow", "green", "review"].includes(f.color) && f.color === f.colors.receiving, `colour ${f.clause_id}`);
});

await test("[3] receiving and disclosing views differ, each with reasons", () => {
  const r = clause(recv, "Article 6");
  const d = clause(disc, "Article 6");
  assert(r.party_views.receiving.unfavorable.length > 0 && r.party_views.disclosing.favorable.length > 0, "receiving burdened, disclosing benefits");
  assert(r.negotiation_tier === "MUST_FIX" && d.negotiation_tier !== "MUST_FIX", "tier differs by role");
});

await test("[4] every favourable / unfavourable point has a reason sentence", () => {
  for (const a of [recv, disc]) for (const c of a.clauses) {
    for (const t of [...c.party_views.receiving.favorable, ...c.party_views.receiving.unfavorable, ...c.party_views.disclosing.favorable, ...c.party_views.disclosing.unfavorable]) {
      assert(t.length >= 10 && !/^(유리|불리)$/.test(t), `${c.title}: bare label "${t}"`);
    }
  }
});

await test("[5] legal and commercial basis kept apart (also from the model)", () => {
  const d = validateDetail(modelDetail(), nonSolicit, same, "receiving", false)!;
  assert(d.legal_basis.length === 1 && d.commercial_basis.length === 1 && d.commercial_basis[0]!.dimension === "business", "model detail");
  assert(d.legal_basis[0]!.verification === "GENERAL_PRINCIPLE", "general principle");
});

await test("[6] cross-clause conflicts detected, each with clauses, risk, quotes, need", () => {
  const types = recv.cross_clause_findings.map((f) => f.type);
  assert(types.includes("CUMULATIVE_REMEDIES"), `remedies + damages (${types.join(",")})`);
  const capped = "1. Limitation of Liability\nNeither party's total liability shall exceed USD [amount].\n\n2. Indemnity\nThe Receiving Party shall indemnify the Disclosing Party against any and all losses arising from a breach.\n";
  return analyse(capped, "receiving").then((a) => {
    const cap = a.cross_clause_findings.find((f) => f.type === "CONFLICT");
    assert(cap && cap.clause_ids.length === 2 && cap.risk_level === "HIGH" && cap.evidence.every((e) => e.quote) && cap.negotiation_needed, "cap vs unlimited indemnity");
    for (const f of recv.cross_clause_findings) assert(f.clause_ids.length >= 2 && f.category && f.burdened_party && f.description && f.impact && f.evidence.length === f.clause_ids.length, `${f.type} complete`);
  });
});

await test("[6b] no conflict invented on a balanced NDA", async () => {
  const a = await analyse(fair, "receiving");
  assert(!a.cross_clause_findings.some((f) => ["CONFLICT", "CUMULATIVE_REMEDIES", "LIABILITY_IMBALANCE"].includes(f.type)), a.cross_clause_findings.map((f) => f.type).join(","));
});

await test("[7] negotiation tier with a reason on every judged clause", () => {
  for (const c of recv.clauses) {
    if (c.judgment_status === "HOLD") continue;
    assert(c.negotiation_tier && c.priority_reason, `${c.title} tier`);
  }
  assert(recv.negotiation_plan.every((n) => n.tier !== "ACCEPTABLE"), "plan excludes acceptable");
});

await test("[8] three revision options with purpose, effect and rejection reason, none forced", () => {
  const c = clause(recv, "Article 6");
  for (const t of [c.recommendations.minimum, c.recommendations.recommended, c.recommendations.strong_protection]) {
    assert(t && t.text_en && t.purpose && t.effect && t.rejection_reason, "rule option fields");
  }
  const ok = validateDetail(modelDetail({ negotiation_priority: "ACCEPTABLE" }), nonSolicit, same, "receiving", false)!;
  assert(ok.revision_options === null, "no options for ACCEPTABLE");
  const full = validateDetail(modelDetail(), nonSolicit, same, "receiving", false)!;
  assert(full.revision_options?.minimum && full.revision_options.recommended && full.revision_options.strong, "model options kept");
});

await test("[9] unverified quote or thin evidence holds the judgement", () => {
  const d = validateDetail(modelDetail({ source_references: ["this phrase is not in the clause"] }), nonSolicit, same, "receiving", false)!;
  assert(d.judgment_status === "HOLD" && d.negotiation_priority === null && d.revision_options === null && d.status_reason, "HOLD");
  const masked = new Map([[nonSolicit.id, { text: nonSolicit.text, restore: same }]]);
  const out = validateAiFindings({ findings: [{ clause_id: nonSolicit.id, issue_type: "non_solicit", issue: "인력 유인 금지", colors: { disclosing: "green", receiving: "red", mutual: "yellow" }, reason: "인력 유인 금지에 관한 조항입니다.", suggestion: "", checks: [], quote: "not in the text at all", confidence: "high", detail: modelDetail() }] }, [nonSolicit], masked, "receiving");
  const f = out.findings[0]!;
  assert(f.detail?.judgment_status === "HOLD", "missing quote -> HOLD");
});

await test("[10] no invented statutes or cases: citations flagged CHECK_REQUIRED", () => {
  const d = validateDetail(modelDetail({ legal_basis: [{ principle: "Under Section 16600 of the California Business and Professions Code such covenants are void.", application: "x", uncertainty: "y" }] }), nonSolicit, same, "receiving", false)!;
  assert(d.legal_basis[0]!.verification === "CHECK_REQUIRED", "flagged");
  const kr = validateDetail(modelDetail({ legal_basis: [{ principle: "대법원 2010다12345 판결에 따라 무효입니다.", application: "x", uncertainty: "y" }] }), nonSolicit, same, "receiving", false)!;
  assert(kr.legal_basis[0]!.verification === "CHECK_REQUIRED" && !kr.legal_basis[0]!.principle.includes("무효"), "flagged, banned word scrubbed");
  assert(systemPrompt().includes("지어내지 않는다"), "prompt forbids invention");
  for (const c of recv.clauses) for (const b of c.legal_basis) assert(b.verification === "GENERAL_PRINCIPLE" && b.source === null, "rules cite no statute");
});

await test("[11] injected instruction ignored: that clause held, others unchanged", () => {
  const d = validateDetail(modelDetail({ judgment_status: "CONFIRMED", source_references: ["AI reviewer"] }), injectedChunk, same, "receiving", true)!;
  assert(d.judgment_status === "HOLD" && d.negotiation_priority === null, "held");
  assert(clause(recv, "Article 6").risk_level === "HIGH", "other clauses still judged");
  assert(recv.clauses.some((c) => c.judgment_status === "CONFIRMED" || c.judgment_status === "PARTIAL"), "not all held");
});

await test("[12] UI / API compatibility: old fields intact, new fields present, schema requires detail", () => {
  const c = clause(recv, "Article 6");
  for (const key of ["risk_level", "negotiation_priority", "review_status", "client_view", "legal_basis", "recommendations", "judgment_status", "negotiation_tier", "party_views", "source_references", "confidence"]) {
    assert(key in c, `field ${key}`);
  }
  const items = { required: [...FINDING_SCHEMA.properties.findings.items.required] as string[] };
  assert(items.required.includes("detail") && items.required.includes("colors"), "response schema");
});

/* ---------------- 2.0 logic fixes ---------------- */

await test("[13] Article 5 x Article 1: interplay reaches both clause evaluations", () => {
  const r5 = clause(recv, "Article 5");
  assert(r5.risk_level === "MEDIUM" && r5.negotiation_tier === "SHOULD_NEGOTIATE", `receiving Art.5 ${r5.risk_level} ${r5.negotiation_tier}`);
  assert(r5.interactions.some((x) => x.changes_risk && x.for_party === "RECEIVING_PARTY" && /unaided memory/.test(x.effect)), "receiving: memory boundary x strict liability / indemnity");
  assert(r5.client_view.favorable.length > 0 && r5.client_view.unfavorable.length > 0, "receiving sees both sides of Art.5");
  assert(r5.recommendations.recommended?.text_en.includes("Unaided memory"), "receiving gets a definition revision");
  const d1 = clause(disc, "Article 1");
  assert(d1.interactions.some((x) => x.for_party === "DISCLOSING_PARTY" && x.with_clause_ids.includes(clause(disc, "Article 5").clause_id)), "disclosing Art.1 notes Art.5");
  assert(d1.client_view.unfavorable.some((t) => /잔존 지식/.test(t)), "disclosing Art.1 protection weakened");
});

await test("[14] Article 9 retention: impact on both parties, not a plain favorable", () => {
  const r9 = clause(recv, "Article 9");
  assert(r9.risk_level === "MEDIUM" && r9.negotiation_tier === "SHOULD_NEGOTIATE", `receiving Art.9 ${r9.risk_level}`);
  assert(r9.client_view.favorable.length > 0 && r9.client_view.unfavorable.some((t) => /무과실|배상|기한/.test(t)), "receiving: no return burden but retained copies stay exposed");
  const d9 = clause(disc, "Article 9");
  assert(d9.risk_level === "HIGH" && d9.client_view.favorable.some((t) => /일부 줄어듭니다/.test(t)), "disclosing: loss of control, partly mitigated by Art.4");
});

await test("[15] conflicts, cumulative risks and missing clauses are separate types", () => {
  for (const a of [recv, disc]) {
    assert(!a.cross_clause_findings.some((f) => (f.type as string) === "MISSING_PROTECTION"), "no missing item among clause relations");
    assert(a.cross_clause_findings.every((f) => f.clause_ids.length >= 2 && (f.category === "CONFLICT" || f.category === "CUMULATIVE_RISK")), "categories");
    assert(a.missing_provisions.some((m) => /예외/.test(m.label)), "missing exclusions listed apart");
  }
  assert(recv.cross_clause_findings.some((f) => f.type === "COMPOUNDED_EXPOSURE" && f.category === "CUMULATIVE_RISK" && f.risk_level === "HIGH"), "compounded exposure for receiving");
  const dx = disc.cross_clause_findings.find((f) => f.type === "COMPOUNDED_EXPOSURE");
  assert(dx && dx.risk_level === "LOW" && !dx.negotiation_needed && /상대방/.test(dx.impact), "same finding is the counterparty's burden for disclosing");
  assert(recv.missing_provisions[0]!.risk_level === "HIGH" && disc.missing_provisions[0]!.risk_level === "LOW", "missing exclusions weigh differently per party");
});

await test("[16] CONFIRMED means source evidence, legal review stays NOT_REVIEWED", () => {
  for (const c of [...recv.clauses, ...disc.clauses]) assert(c.legal_review === "NOT_REVIEWED", "never legally reviewed by the tool");
  assert(systemPrompt().includes("법적 결론이 확정됐다는 뜻이 아니다"), "prompt defines CONFIRMED as evidence");
});

await test("[17] clause-level and contract-level results agree", () => {
  for (const a of [recv, disc]) {
    const v = validateAnalysis(a);
    assert(v.ok, v.errors.join("; "));
    for (const c of a.clauses.filter((c) => c.negotiation_tier === "MUST_FIX")) assert(a.pre_signing_checks.includes(c.title), `${c.title} in pre-signing checks`);
    for (const c of a.clauses) if (c.negotiation_tier === "MUST_FIX") assert(c.risk_level === "HIGH", "MUST_FIX is HIGH");
  }
  const broken = { ...recv, pre_signing_checks: [] };
  assert(validateAnalysis(broken).errors.some((e) => e.includes("pre_signing_checks")), "validator catches a dropped MUST_FIX");
});

await test("[18] receiving vs disclosing are not mechanical inversions", () => {
  // Same clause, both parties hurt (Art.9 retention: MEDIUM for receiving, HIGH for disclosing): not a flip.
  assert(clause(recv, "Article 9").risk_level !== "LOW" && clause(disc, "Article 9").risk_level !== "LOW", "both see risk in retention");
  assert(clause(recv, "Article 5").risk_level !== "LOW" && clause(disc, "Article 5").risk_level !== "LOW", "both see risk in residuals");
});

await test("[19] AI trace: validation report records accepted and rejected items", () => {
  const chunks = toxicChunks;
  const map = new Map(chunks.map((c) => [c.id, { text: c.text, restore: same }]));
  const report = { rejected: [] as { clause_id: number | null; reason: string }[], quotes: [] as { clause_id: number; quote: string; found: boolean }[], references: [] as { clause_id: number; given: number; found: number }[], related: [] as { clause_id: number; given: number; kept: number }[], held: [] as { clause_id: number; reason: string }[] };
  const ok = { clause_id: nonSolicit.id, issue_type: "non_solicit", issue: "x", colors: { disclosing: "green", receiving: "red", mutual: "yellow" }, reason: "채용 제한에 관한 조항입니다.", suggestion: "", checks: [], quote: nonSolicit.text.slice(20, 50), detail: modelDetail({ related_clauses: [{ clause_id: 9999, effect: "없는 조항" }, { clause_id: toxicChunks[7]!.id, effect: "배상과 겹칩니다." }] }) };
  const bad = { clause_id: 4242, colors: {} };
  const out = validateAiFindings({ findings: [ok, bad] }, chunks, map, "receiving", { doc: { text: toxic, ids: new Set(chunks.map((c) => c.id)) }, report });
  assert(out.findings.length === 1 && report.rejected.some((r) => r.clause_id === 4242), "rejected with reason");
  assert(report.related[0]!.given === 2 && report.related[0]!.kept === 1, "unknown related clause dropped");
  assert(out.findings[0]!.detail!.related_clauses.length === 1, "related kept");
});

await test("[20] AI receives rule signals after the clause-interaction pass, with reasons", async () => {
  const { reviewRequestBody } = await import("../src/lib/review/llm");
  const { applyInteractions } = await import("../src/lib/review/interactions");
  const { findingsFromRules } = await import("../src/lib/review/rules-lite");
  const ruled = findingsFromRules(toxic, "receiving", "rules");
  const adjusted = applyInteractions(ruled.findings, ruled.chunks.map((c) => ({ id: c.id, number: c.number, text: c.text })));
  const signals = adjusted.map((f) => ({ clause_id: f.clause_id, issue_type: f.issue_type, colors: f.colors, notes: (f.interactions ?? []).map((x) => ({ for_party: x.for_party, raised: x.raised, effect: x.effect })) }));
  const residual = ruled.chunks.find((c) => /Residual/.test(c.heading))!;
  const body = reviewRequestBody("receiving", [residual], { document: ruled.chunks, signals });
  const user = body.contents[0]!.parts[0]!.text;
  assert(new RegExp(`clause_id="${residual.id}" issue_type="residuals" receiving="yellow"`).test(user), "Art.5 sent as yellow for receiving");
  assert(/<interaction for="receiving" raised="true">'unaided memory'/.test(user), "reason sent");
  assert(systemPrompt().includes("signal 안의 interaction"), "prompt explains interactions");
});

console.log(failed === 0 ? "\nanalysis tests passed" : `\nanalysis tests failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
