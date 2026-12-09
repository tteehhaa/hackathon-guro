"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { clearRecords, confirmClause, confirmMap, readCached, readCurrentFor, readDraft, readDraftFor, readLast, readResult, readScreenFor, saveCurrent, saveLast, saveResult, undoClause } from "@/lib/client-store";
import { resultCacheKey } from "@/lib/review/cache-key";
import { CLIENT_REVIEW_TIMEOUT_MS } from "@/lib/review/budget";
import { normalizeText } from "@/lib/review/normalize";
import { revisionLetter } from "@/lib/revision-letter";
import { decodeShare, type SharePayload } from "@/lib/share";
import { PrintReport } from "./print-report";
import { AnalysisBrief, ClauseDetail, PARTY } from "./analysis-brief";
import { buildAnalysis } from "@/lib/analysis/engine";
import { reviewLabels } from "@/lib/analysis/policy";
import type { ClauseAnalysis } from "@/lib/analysis/schema";
import { shownFields } from "@/lib/review/level";
import { COLOR_LABEL, COLOR_RANK, PURPOSE_LABEL, ROLE_LABEL, type Color, type Finding, type Purpose, type ReviewBody, type Role, type ScreenReport } from "@/lib/types";
import { Shell, SignalMark } from "./shell";
import { SourcePane, scrollToId, type SourceMark } from "./source-pane";

const TONE: Record<Color, string> = {
  red: "border-[var(--sig-red-line)] bg-[var(--sig-red-soft)]",
  yellow: "border-[var(--sig-yellow-line)] bg-[var(--sig-yellow-soft)]",
  green: "border-[var(--sig-green-line)] bg-[var(--sig-green-soft)]",
  review: "border-dashed border-[var(--sig-grey-line)] bg-[var(--sig-grey-soft)]",
};

const SHORT: Record<Color, string> = { red: "위험", yellow: "주의", green: "양호", review: "판단 보류" };

function recolor(body: ReviewBody, role: Role): ReviewBody {
  return {
    ...body,
    role,
    summary: body.summaryByRole[role],
    findings: body.findings.map((finding) => {
      const color = finding.colors[role];
      const fields = shownFields({ ...finding, color });
      return { ...finding, color, suggestion: fields.suggestion, checks: fields.checks };
    }),
  };
}

function keyFor(key: string, role: Role) {
  const parts = key.split(":");
  parts[1] = role;
  return parts.join(":");
}

function leadLine(summary: ReviewBody["summary"]) {
  if (summary.red > 0) return `위험 조항 ${summary.red}건`;
  if (summary.yellow > 0) return `주의 조항 ${summary.yellow}건`;
  if (summary.review > 0) return `판단 보류 조항 ${summary.review}건`;
  return `전체 ${summary.green}건 양호`;
}

export default function ReviewView({ docId = "" }: { docId?: string }) {
  const [body, setBody] = useState<ReviewBody | null>(() => {
    if (typeof window === "undefined" || window.location.hash.startsWith("#v1")) return null;
    return readCurrentFor(docId);
  });
  const [screen] = useState<ScreenReport | null>(() => (typeof window === "undefined" ? null : readScreenFor(docId)));
  const [share, setShare] = useState<SharePayload | null>(null);
  const [purpose, setPurpose] = useState<Purpose>(() => {
    if (typeof window === "undefined" || window.location.hash.startsWith("#v1")) return "sign";
    return readCurrentFor(docId)?.purpose ?? "sign";
  });
  const [confirmed, setConfirmed] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    const current = readCurrentFor(docId);
    return current ? confirmMap(current.docHash) : {};
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [compare] = useState(() => {
    if (typeof window === "undefined" || window.location.hash.startsWith("#v1")) return "";
    const current = readCurrentFor(docId);
    const last = readLast();
    if (!current || !last || last.h === current.docHash.slice(0, 8)) return "";
    const delta = current.summary.red - last.summary.red;
    return `위험 ${delta > 0 ? "+" : ""}${delta}건`;
  });
  const [sourceText] = useState(() => (typeof window === "undefined" ? "" : normalizeText(readDraftFor(docId)?.text ?? "")));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Color | "all">("all");
  const [tab, setTab] = useState<"source" | "signals">("signals");
  const [letterOpen, setLetterOpen] = useState(false);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash.startsWith("v1")) {
      void decodeShare(decodeURIComponent(hash)).then((payload) => {
        if (payload) setShare(payload);
      });
      return;
    }
    const current = readCurrentFor(docId);
    if (!current) return;
    saveLast({
      h: current.docHash.slice(0, 8),
      summary: current.summary,
      at: new Date().toISOString(),
      top: current.findings.filter((finding) => finding.color === "red").slice(0, 3).map((finding) => finding.issue),
    });
  }, [docId]);

  const findings = useMemo(() => {
    if (!body) return [];
    return [...body.findings].sort((a, b) => COLOR_RANK[a.color] - COLOR_RANK[b.color] || a.clause_id - b.clause_id);
  }, [body]);

  const visible = useMemo(
    () => (filter === "all" ? findings : findings.filter((finding) => finding.color === filter)),
    [filter, findings],
  );
  const marks = useMemo(() => (body ? buildMarks(body, sourceText, filter) : []), [body, sourceText, filter]);
  const confirmedIds = useMemo(() => new Set(Object.keys(confirmed)), [confirmed]);
  const analysis = useMemo(
    () => (body && sourceText ? buildAnalysis(body, sourceText, { governingLaw: screen?.governingLaw ?? null }) : null),
    [body, sourceText, screen],
  );
  const { detailOf, numericOf } = useMemo(() => {
    const detail = new Map<number, ClauseAnalysis>();
    const numeric = new Map<string, number>();
    if (body && analysis) {
      for (const chunk of body.chunks) {
        const found = analysis.clauses.find((c) => c.clause_id === chunk.stableId);
        if (found) {
          detail.set(chunk.id, found);
          numeric.set(found.clause_id, chunk.id);
        }
      }
    }
    return { detailOf: detail, numericOf: numeric };
  }, [body, analysis]);

  const choose = useCallback((id: string, from: "source" | "card") => {
    setSelectedId(id);
    if (from === "source") {
      setTab("signals");
      requestAnimationFrame(() => scrollToId(`card-${id}`));
    } else {
      setTab("source");
      requestAnimationFrame(() => scrollToId(`src-clause-${id}`));
    }
  }, []);

  const step = useCallback((direction: 1 | -1) => {
    if (!visible.length) return;
    const index = visible.findIndex((finding) => String(finding.clause_id) === selectedId);
    const next = visible[(index + direction + visible.length) % visible.length];
    if (next) choose(String(next.clause_id), "card");
  }, [choose, selectedId, visible]);

  const stepRed = useCallback((direction: 1 | -1) => {
    const reds = findings.filter((finding) => finding.color === "red");
    if (!reds.length) return;
    const index = reds.findIndex((finding) => String(finding.clause_id) === selectedId);
    const next = reds[(index + direction + reds.length) % reds.length];
    if (next) choose(String(next.clause_id), "card");
  }, [choose, findings, selectedId]);

  const showHighRisk = useCallback(() => {
    setFilter("red");
    setTab("signals");
    const reds = findings.filter((finding) => finding.color === "red");
    if (!reds.length) return;
    const index = reds.findIndex((finding) => String(finding.clause_id) === selectedId);
    const next = reds[index < 0 ? 0 : (index + 1) % reds.length];
    if (!next) return;
    const id = String(next.clause_id);
    setSelectedId(id);
    requestAnimationFrame(() => {
      scrollToId(`card-${id}`);
      scrollToId(`src-clause-${id}`);
    });
  }, [findings, selectedId]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const tag = (event.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "j" || event.key === "J") {
        event.preventDefault();
        step(1);
      } else if (event.key === "k" || event.key === "K") {
        event.preventDefault();
        step(-1);
      } else if (event.key === "r" || event.key === "R") {
        event.preventDefault();
        stepRed(1);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, stepRed]);

  async function loadReview(role: Role, bypass: boolean) {
    if (!body || busy) return;
    const draft = readDraftFor(docId) ?? readDraft();
    if (draft?.text && !bypass) {
      const hit = readResult(resultCacheKey(draft.text, role, purpose, body.confidentialityOnly));
      if (hit) {
        setBody(hit);
        saveCurrent(hit);
        return;
      }
    }
    setBody(recolor(body, role));
    const cached = readCached(keyFor(body.reviewKey, role));
    if (!bypass && cached && cached.purpose === purpose) {
      setBody(cached);
      saveCurrent(cached);
      return;
    }
    if (!draft?.text) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), CLIENT_REVIEW_TIMEOUT_MS);
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": keyFor(body.reviewKey, role) },
        signal: controller.signal,
        body: JSON.stringify({
          text: draft.text,
          role,
          purpose,
          sampleId: draft.sampleId,
          confidentialityOnly: body.confidentialityOnly,
        }),
      });
      const next = (await response.json()) as ReviewBody & { error?: { message: string } };
      if (!response.ok || !next.findings) {
        setMessage(next.error?.message ?? "결과를 불러오지 못했습니다. 다시 시도해 주십시오.");
        return;
      }
      if (next.role !== role) return;
      setBody(next);
      saveCurrent(next);
      if (draft?.text) saveResult(resultCacheKey(draft.text, role, purpose, next.confidentialityOnly), next);
      setConfirmed(confirmMap(next.docHash));
    } catch {
      setMessage("결과를 불러오지 못했습니다. 다시 시도해 주십시오.");
    } finally {
      window.clearTimeout(timer);
      setBusy(false);
    }
  }

  const letter = useMemo(() => (body ? revisionLetter({ findings, chunks: body.chunks }) : null), [body, findings]);

  async function copyLetter() {
    if (!letter) return;
    await navigator.clipboard.writeText(letter);
    setToast(true);
    window.setTimeout(() => setToast(false), 2400);
  }

  if (share) return <ShareView payload={share} />;

  if (!body) {
    return (
      <Shell step={3} wide>
        <p className="text-sm">{message || "검토 결과가 없습니다."}</p>
        <Link href="/" className="mt-4 inline-block text-sm underline">처음으로</Link>
      </Shell>
    );
  }

  const p0 = analysis ? analysis.negotiation_plan.filter((item) => item.priority === "P0").length : 0;
  const done = findings.filter((finding) => confirmed[String(finding.clause_id)]).length;
  const structure = screen?.partyStructure === "mutual" ? "쌍방" : screen?.partyStructure === "unilateral" ? "일방" : "";
  const core = screen ? `핵심 조항 ${screen.coreClauses.found}/${screen.coreClauses.total}` : "";

  const signalPane = (
    <div className="pane space-y-2 pr-1">
      <div className="no-print flex flex-wrap items-center gap-2">
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")}>전체</FilterChip>
        {(["red", "yellow", "green", "review"] as Color[]).map((color) => (
          <FilterChip
            key={color}
            active={filter === color}
            onClick={() => {
              if (color === "red") {
                showHighRisk();
                return;
              }
              setFilter(filter === color ? "all" : color);
            }}
          >
            {SHORT[color]} {body.summary[color]}
          </FilterChip>
        ))}
        <button type="button" className="rounded-[6px] border border-line px-2 py-1 text-xs" onClick={() => stepRed(-1)}>이전 위험</button>
        <button type="button" className="rounded-[6px] border border-line px-2 py-1 text-xs" onClick={() => stepRed(1)}>다음 위험</button>
      </div>
      {visible.map((finding) => {
        const id = String(finding.clause_id);
        const open = selectedId === id;
        const chunk = body.chunks.find((item) => item.id === finding.clause_id);
        const shown = shownFields(finding);
        const detail = detailOf.get(finding.clause_id);
        const hasTiers = Boolean(detail && (detail.recommendations.minimum || detail.recommendations.recommended || detail.recommendations.strong_protection));
        return (
          <article
            key={`${finding.clause_id}-${finding.issue_type}`}
            id={`card-${id}`}
            className={`card-in rounded-[10px] border px-3 py-3 ${TONE[finding.color]} ${open ? "hl-selected" : ""} ${hoverId === id ? "hl-hover" : ""}`}
            style={{ scrollMarginTop: 12 }}
            onMouseEnter={() => setHoverId(id)}
            onMouseLeave={() => setHoverId(null)}
          >
            <button type="button" className="w-full text-left" onClick={() => choose(id, "card")}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <SignalMark color={finding.color} label={SHORT[finding.color]} />
                {confirmed[id] ? <span className="text-[12px] text-muted">확인 완료</span> : null}
              </div>
              <h2 className="mt-1 text-[16px] font-semibold leading-6">
                {chunk ? `${chunk.number} ${chunk.heading}` : `조항 ${finding.clause_id}`}
              </h2>
              <p className="text-sm leading-[22px]">{finding.issue}</p>
            </button>
            {open ? (
              <div className="card-expand mt-2 space-y-2 text-sm leading-[22px]">
                <p className="text-[12px] font-medium">조항 요약</p>
                <p>{finding.reason}</p>
                {shown.checks.length > 0 ? (
                  <>
                    <p className="text-[12px] font-medium">확인할 부분</p>
                    <ul className="list-disc space-y-0.5 pl-4" aria-label="확인할 부분">
                      {shown.checks.map((line) => <li key={line}>{line}</li>)}
                    </ul>
                  </>
                ) : null}
                {detail ? <ClauseDetail c={detail} /> : null}
                {shown.suggestion && !hasTiers ? (
                  <>
                    <p className="text-[12px] font-medium">수정 예시</p>
                    <p>{shown.suggestion}</p>
                  </>
                ) : null}
                {finding.quote ? <p className="text-[12px] leading-[18px] text-muted">“{finding.quote}”</p> : null}
                {!finding.quote_span ? <p className="text-[12px]">원문에서 해당 문구를 찾지 못했습니다.</p> : null}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rounded-[6px] border border-line bg-surface px-2 py-1 text-xs" onClick={() => choose(id, "card")}>원문에서 보기</button>
                  <button
                    type="button"
                    className={`rounded-[6px] px-3 py-1.5 text-sm ${confirmed[id] ? "border border-accent" : "bg-accent text-white"}`}
                    onClick={() => setConfirmed(confirmClause(body.docHash, id))}
                  >
                    확인 완료
                  </button>
                  {confirmed[id] ? (
                    <button type="button" className="text-xs text-muted underline" onClick={() => setConfirmed(undoClause(body.docHash, id))}>확인 취소</button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </article>
        );
      })}
      {screen?.missing.length ? (
        <section className="rounded-[10px] border border-dashed border-[var(--sig-grey-line)] bg-surface px-3 py-3 text-sm">
          <h2 className="font-semibold">빠진 조항</h2>
          <ul className="mt-1">
            {screen.missing.map((item) => <li key={item.item}>{item.label}</li>)}
          </ul>
        </section>
      ) : null}
      {screen ? (
        <p className="text-xs text-muted">찾지 못한 핵심 조항: {screen.coreClauses.items.filter((item) => !item.found).map((item) => item.name).join(", ") || "없음"}</p>
      ) : null}
    </div>
  );

  return (
    <Shell step={3} wide>
      <div className="no-print">
      <div className="mb-3">
        <section className="summary-in hero-soft rounded-[16px] border border-line p-5" aria-label="검토 요약">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[12px] text-muted">{analysis ? `${PARTY[analysis.review_context.reviewing_party]} 관점 · 준거법 ${analysis.review_context.governing_law ?? "확인되지 않음"}` : ROLE_LABEL[body.role]}</p>
              <h1 className="mt-1 flex items-baseline gap-2 font-semibold">
                {p0 > 0 ? (
                  <>
                    <span className="text-[18px]">서명 전 해결</span>
                    <span className="text-[44px] leading-none text-[var(--sig-red)]">{p0}</span>
                    <span className="text-[18px]">건</span>
                  </>
                ) : (
                  <span className="text-[28px] leading-9">{leadLine(body.summary)}</span>
                )}
              </h1>
              {p0 > 0 ? <p className="mt-1 text-sm">{leadLine(body.summary)}{compare ? ` · 이전 검토 대비 ${compare}` : ""}</p> : compare ? <p className="mt-1 text-sm">이전 검토 대비 {compare}</p> : null}
            </div>
            <div className="flex items-center gap-2 rounded-[12px] bg-surface px-3 py-2 shadow-sm">
              <svg viewBox="0 0 36 36" className="h-10 w-10" aria-hidden="true">
                <circle cx="18" cy="18" r="15" fill="none" stroke="var(--line)" strokeWidth="4" />
                <circle cx="18" cy="18" r="15" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" strokeDasharray={`${findings.length ? (done / findings.length) * 94.2 : 0} 94.2`} transform="rotate(-90 18 18)" />
              </svg>
              <p className="text-sm leading-5"><span className="text-[12px] text-muted">사람 확인</span><br /><span className="font-semibold">{done}/{findings.length}</span></p>
            </div>
          </div>
          {findings.length ? (
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-line" role="img" aria-label={`위험 ${body.summary.red}, 주의 ${body.summary.yellow}, 양호 ${body.summary.green}, 판단 보류 ${body.summary.review}`}>
              {([["red", "var(--sig-red-line)"], ["yellow", "var(--sig-yellow-line)"], ["green", "var(--sig-green-line)"], ["review", "var(--sig-grey-line)"]] as const).map(([key, color]) =>
                body.summary[key] ? <span key={key} style={{ width: `${(body.summary[key] / findings.length) * 100}%`, background: color }} /> : null,
              )}
            </div>
          ) : null}
          <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-sm">
            <button type="button" className="inline-flex" onClick={showHighRisk}>
              <SignalMark color="red" label={`위험 ${body.summary.red}`} />
            </button>
            <SignalMark color="yellow" label={`주의 ${body.summary.yellow}`} />
            <SignalMark color="green" label={`양호 ${body.summary.green}`} />
            <SignalMark color="review" label={`판단 보류 ${body.summary.review}`} />
          </p>
          {analysis?.pre_signing_checks.length ? (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="font-medium">서명 전 확인</span>
              {analysis.pre_signing_checks.slice(0, 4).map((item) => (
                <span key={item} className="rounded-full border border-[var(--sig-red-line)] bg-surface px-2.5 py-0.5 text-[12px]">{item.length > 40 ? `${item.slice(0, 40)}…` : item}</span>
              ))}
            </div>
          ) : null}
          <p className="mt-3 flex flex-wrap gap-2 text-[12px]">
            {(analysis ? reviewLabels(analysis.human_review) : [body.disclaimer, body.aiNotice]).map((label) => (
              <span key={label} className="rounded-full border border-line bg-surface px-2.5 py-0.5">{label}</span>
            ))}
          </p>
        </section>
        <div className="no-print mt-2 flex flex-wrap items-center gap-2 text-sm">
          {(Object.keys(ROLE_LABEL) as Role[]).map((value) => (
            <button key={value} type="button" disabled={busy} onClick={() => void loadReview(value, false)} className={`rounded-[6px] border px-2 py-1 ${body.role === value ? "border-accent bg-surface font-semibold" : "border-line"}`}>
              {ROLE_LABEL[value]}
            </button>
          ))}
          <label className="inline-flex items-center gap-1">
            목적
            <select value={purpose} onChange={(event) => setPurpose(event.target.value as Purpose)} className="rounded-[6px] border border-line bg-surface px-2 py-1">
              {(Object.keys(PURPOSE_LABEL) as Purpose[]).map((value) => <option key={value} value={value}>{PURPOSE_LABEL[value]}</option>)}
            </select>
          </label>
          <span className="text-muted">{ROLE_LABEL[body.role]}{structure ? ` · ${structure} NDA` : ""}{core ? ` · ${core}` : ""}</span>
        </div>
        {body.confidentialityOnly ? <p className="mt-2 text-sm">비밀유지 조항만 검토했습니다.</p> : null}
        {busy ? <p className="mt-1 text-xs text-muted">결과를 다시 불러오는 중입니다.</p> : null}
      </div>
      <div className="no-print mb-3 flex gap-2 md:hidden">
        <button type="button" className={`rounded-[6px] px-3 py-1.5 text-sm ${tab === "source" ? "bg-accent text-white" : "border border-line"}`} onClick={() => setTab("source")}>원문</button>
        <button type="button" className={`rounded-[6px] px-3 py-1.5 text-sm ${tab === "signals" ? "bg-accent text-white" : "border border-line"}`} onClick={() => setTab("signals")}>신호 {findings.length}</button>
      </div>
      <div className="review-grid grid items-start gap-4 md:grid-cols-[minmax(0,58%)_minmax(0,42%)]">
        <div className={tab === "source" ? "block" : "hidden md:block"}>
          {sourceText ? (
            <SourcePane
              text={sourceText}
              marks={marks}
              legend="signal"
              selectedId={selectedId}
              hoverId={hoverId}
              confirmedIds={confirmedIds}
              onSelect={(id) => {
                if (!id || id === selectedId) setSelectedId(null);
                else choose(id, "source");
              }}
              onHover={setHoverId}
            />
          ) : (
            <div className="rounded-[10px] border border-line bg-surface p-4 text-sm">
              <p>원문을 불러오지 못했습니다. 문서를 다시 올려 주십시오.</p>
              <Link href="/" className="mt-3 inline-block underline">처음으로</Link>
            </div>
          )}
          {tab === "source" && selectedId ? (
            <div className="no-print sticky bottom-0 mt-2 rounded-[10px] border border-line bg-surface p-3 text-sm md:hidden">
              <p>{findings.find((finding) => String(finding.clause_id) === selectedId)?.issue}</p>
              <button type="button" className="mt-2 underline" onClick={() => setTab("signals")}>신호 목록에서 보기</button>
            </div>
          ) : null}
        </div>
        <div className={tab === "signals" ? "block" : "hidden md:block"}>{signalPane}</div>
      </div>
      <div className="no-print mt-4 flex flex-wrap items-center gap-3 text-sm">
        <button
          type="button"
          disabled={!letter}
          onClick={() => setLetterOpen(true)}
          className="rounded-[6px] bg-accent px-3 py-2 font-semibold text-white disabled:border disabled:border-line disabled:bg-surface disabled:font-normal disabled:text-muted"
        >
          {letter ? "수정 요청서 복사" : "수정 요청 사항 없음"}
        </button>
        <button type="button" disabled={busy} onClick={() => void loadReview(body.role, true)} className="rounded-[6px] border border-line bg-surface px-3 py-2">다시 검토</button>
        <button type="button" onClick={() => window.print()} className="rounded-[6px] border border-line bg-surface px-3 py-2">인쇄</button>
        <button
          type="button"
          className="text-sm text-muted underline"
          onClick={() => {
            clearRecords();
            setMessage("이 기기에 저장된 기록을 삭제했습니다.");
            setBody(null);
            setConfirmed({});
          }}
        >
          기록 삭제
        </button>
      </div>
      {message ? <p className="mt-2 text-sm">{message}</p> : null}
      {body.notices.map((notice) => <p key={notice} className="mt-1 text-sm text-muted">{notice}</p>)}
      {analysis ? (
        <AnalysisBrief
          analysis={analysis}
          onPick={(clauseId) => {
            const id = numericOf.get(clauseId);
            if (id === undefined) return;
            setFilter("all");
            setSelectedId(String(id));
            window.setTimeout(() => {
              document.querySelector(".review-grid")?.scrollIntoView({ block: "start" });
              document.getElementById(`card-${id}`)?.scrollIntoView({ block: "nearest" });
              document.getElementById(`src-clause-${id}`)?.scrollIntoView({ block: "nearest" });
            }, 0);
          }}
        />
      ) : null}
      </div>
      {letterOpen && letter ? (
        <div className="no-print fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center" role="dialog" aria-label="수정 요청서">
          <div className="max-h-[80vh] w-full max-w-lg overflow-auto rounded-[12px] border border-line bg-surface p-4">
            <h2 className="text-sm font-semibold">수정 요청서</h2>
            <pre className="mt-3 whitespace-pre-wrap font-sans text-sm leading-6">{letter}</pre>
            <div className="mt-4 flex gap-2">
              <button type="button" className="rounded-[6px] bg-accent px-3 py-2 text-sm font-semibold text-white" onClick={() => void copyLetter()}>복사</button>
              <button type="button" className="rounded-[6px] border border-line px-3 py-2 text-sm" onClick={() => setLetterOpen(false)}>닫기</button>
            </div>
          </div>
        </div>
      ) : null}
      {toast ? <p className="no-print fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-[8px] bg-accent px-3 py-2 text-sm text-white">복사되었습니다</p> : null}
      <PrintReport text={sourceText} chunks={body.chunks} findings={findings} role={body.role} purpose={purpose} summary={body.summary} />
    </Shell>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={`rounded-full border px-2 py-1 text-xs ${active ? "border-accent bg-surface font-semibold" : "border-line"}`}>
      {children}
    </button>
  );
}

function buildMarks(body: ReviewBody, text: string, filter: Color | "all"): SourceMark[] {
  if (!text) return [];
  const best = new Map<number, Finding>();
  for (const finding of body.findings) {
    const current = best.get(finding.clause_id);
    if (!current || COLOR_RANK[finding.color] < COLOR_RANK[current.color]) best.set(finding.clause_id, finding);
  }
  const marks: SourceMark[] = [];
  for (const chunk of body.chunks) {
    const finding = best.get(chunk.id);
    if (!finding) continue;
    if (filter !== "all" && finding.color !== filter) continue;
    const start = clamp(chunk.start, text.length);
    const end = clamp(Math.max(chunk.end, start), text.length);
    let quoteStart: number | null = null;
    let quoteEnd: number | null = null;
    if (finding.quote_span && finding.quote_span.start >= start && finding.quote_span.end <= end) {
      quoteStart = finding.quote_span.start;
      quoteEnd = finding.quote_span.end;
    } else if (finding.quote) {
      const at = text.slice(start, end).indexOf(finding.quote);
      if (at >= 0) {
        quoteStart = start + at;
        quoteEnd = quoteStart + finding.quote.length;
      }
    }
    marks.push({
      id: String(chunk.id),
      start,
      end,
      quoteStart,
      quoteEnd,
      kind: finding.color,
      label: `${SHORT[finding.color]} ${COLOR_LABEL[finding.color]}`,
      aria: `${chunk.number} ${chunk.heading}, ${SHORT[finding.color]} ${COLOR_LABEL[finding.color]}`,
      detail: {
        title: `${COLOR_LABEL[finding.color]} · ${finding.issue}`,
        reason: finding.reason,
        ...shownFields(finding),
      },
    });
  }
  return marks;
}

function clamp(value: number, length: number) {
  return Math.max(0, Math.min(length, value));
}

function ShareView({ payload }: { payload: SharePayload }) {
  return (
    <Shell step={3}>
      <p className="text-xs text-muted">NDA Brief · 검토 요약 (원문 미포함)</p>
      <h1 className="mt-2 text-[24px] font-semibold leading-8">{leadLine(payload.summary)}</h1>
      <p className="mt-2 flex flex-wrap gap-3 text-sm">
        <SignalMark color="red" label={`위험 ${payload.summary.red}`} />
        <SignalMark color="yellow" label={`주의 ${payload.summary.yellow}`} />
        <SignalMark color="green" label={`양호 ${payload.summary.green}`} />
        <SignalMark color="review" label={`판단 보류 ${payload.summary.review}`} />
      </p>
      <ul className="mt-4 space-y-2">
        {payload.top.map((item) => (
          <li key={item.issue} className={`rounded-[10px] border px-3 py-3 text-sm ${TONE[item.color]}`}>
            <SignalMark color={item.color} label={COLOR_LABEL[item.color]} />
            <p className="mt-1 font-semibold">{item.issue}</p>
          </li>
        ))}
      </ul>
      {payload.missing.length ? (
        <p className="mt-3 text-sm">빠진 조항: {payload.missing.join(", ")}</p>
      ) : null}
      {payload.clauseOnly ? <p className="mt-2 text-sm">비밀유지 조항만 검토했습니다.</p> : null}
      <Link href="/" className="mt-6 block rounded-[10px] bg-accent px-4 py-3 text-center text-sm font-semibold text-white">
        NDA 검토 시작
      </Link>
    </Shell>
  );
}
