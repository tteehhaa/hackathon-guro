/* NDA Brief 2.0 tests: engine, schema, idempotency, regression, eval. Run: npm run test:analysis */
import { readFileSync } from "node:fs";
import { reviewDocument } from "../src/lib/review/run";
import { buildAnalysis } from "../src/lib/analysis/engine";
import { validateAnalysis, type AnalysisV2 } from "../src/lib/analysis/schema";
import { IdempotencyConflictError, MemoryJobStore, submitAnalysis, type JobRequest } from "../src/lib/analysis/jobs";
import { evaluate, type GoldDocument } from "../src/lib/analysis/evaluate";
import { reviewLabels } from "../src/lib/analysis/policy";
import type { Role } from "../src/lib/types";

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
  assert(clause(recv, "Article 5").risk_level === "LOW", "residuals low for receiving");
  assert(clause(disc, "Article 6").risk_level === "LOW", "non-solicit low for disclosing");
});

await test("favorable / unfavorable classification", () => {
  const residual = clause(recv, "Article 5");
  assert(residual.party_assessment.receiving_party === "FAVORABLE" && residual.party_assessment.disclosing_party === "UNFAVORABLE", "residual positions");
  assert(residual.client_view.favorable.length > 0 && residual.client_view.unfavorable.length === 0, "client view favorable");
  const purpose = clause(recv, "Article 2");
  assert(purpose.party_assessment.customary && purpose.party_assessment.receiving_party === "NEUTRAL", "customary clause is neutral");
  // Favoring the other side alone is not "risk": a clause unfavorable to the counterparty stays LOW.
  assert(clause(recv, "Article 9").risk_level === "LOW", "retention favoring receiving is not risk for receiving");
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
  assert(c.legal_basis.length === 1 && c.commercial_basis.length === 1 && c.legal_basis[0]!.statement !== c.commercial_basis[0]!.statement, "separate");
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

console.log(failed === 0 ? "\nanalysis tests passed" : `\nanalysis tests failed ${failed}`);
process.exit(failed === 0 ? 0 : 1);
