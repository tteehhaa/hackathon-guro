"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { readDraftFor, readPrefs, readResult, resetUploadState, saveCurrent, savePrefs, saveResult, saveScreen, type Draft } from "@/lib/client-store";
import { resultCacheKey } from "@/lib/review/cache-key";
import { notNdaPanel } from "@/lib/screen/panel";
import { normalizeText } from "@/lib/review/normalize";
import { chunkDocument } from "@/lib/review/chunk";
import { PURPOSE_LABEL, ROLE_LABEL, type Purpose, type ReviewBody, type Role, type ScreenReport } from "@/lib/types";
import { Shell } from "./shell";
import { SourcePane, scrollToId, type SourceMark } from "./source-pane";
import { ReviewLoading } from "./review-loading";
import { CLIENT_REVIEW_TIMEOUT_MS } from "@/lib/review/budget";

const MISSING_SHORT: Record<string, string> = {
  definition: "정의",
  exceptions: "예외",
  term: "기간",
  return_destroy: "반환·파기",
};

function headline(report: ScreenReport) {
  const core = `핵심 조항 ${report.coreClauses.found}/${report.coreClauses.total}`;
  if (report.isNda.verdict === "not_nda") return report.contractTypeGuess.label ?? "NDA가 아닙니다. NDA만 검토합니다.";
  const who = report.partyStructure === "mutual" ? "쌍방 " : report.partyStructure === "unilateral" ? "일방 " : "";
  const checklist = report.missing.map((item) => MISSING_SHORT[item.item] ?? item.label);
  const other = report.coreClauses.items.filter((item) => !item.found).map((item) => item.name);
  const gap = checklist.length ? checklist : other;
  const gapText = gap.length ? ` 빠진 조항 ${gap.length}건 (${gap.join(", ")}).` : "";
  if (report.isNda.verdict === "ambiguous") return `NDA 여부가 불분명합니다. ${core}.${gapText}`;
  return `${who}NDA입니다. ${core}.${gapText}`;
}

function locate(text: string, quote: string) {
  const at = text.indexOf(quote);
  if (at >= 0) return { start: at, end: at + quote.length };
  return null;
}

export default function ScreenView({ docId = "" }: { docId?: string }) {
  const router = useRouter();
  const [draft] = useState<Draft | null>(() => (typeof window === "undefined" ? null : readDraftFor(docId)));
  const [report, setReport] = useState<ScreenReport | null>(null);
  const [error, setError] = useState("");
  const [role, setRole] = useState<Role>("receiving");
  const [purpose, setPurpose] = useState<Purpose>(() => (typeof window === "undefined" ? "sign" : readPrefs().purpose ?? "sign"));
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [tab, setTab] = useState<"source" | "report">("report");
  const reviewAbort = useRef<AbortController | null>(null);
  const cancelRequested = useRef(false);

  useEffect(() => {
    if (!draft?.text) return;
    const controller = new AbortController();
    void fetch("/api/screen", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: draft.text, consent: !draft.sampleId, sampleId: draft.sampleId }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const body = (await response.json()) as ScreenReport & { error?: { message: string } };
        if (!response.ok) {
          setError(body.error?.message ?? "1차 검토를 완료하지 못했습니다. 다시 시도해 주십시오.");
          return;
        }
        setReport(body);
        setRole(body.estimatedRole.value);
        saveScreen(body);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError("1차 검토를 완료하지 못했습니다. 다시 시도해 주십시오.");
      });
    return () => controller.abort();
  }, [draft]);

  const text = useMemo(() => (draft?.text ? normalizeText(draft.text) : ""), [draft]);
  const marks = useMemo(() => buildMarks(text, report), [text, report]);

  function cancelReview() {
    cancelRequested.current = true;
    reviewAbort.current?.abort();
    setBusy(false);
  }

  async function startReview(confidentialityOnly: boolean) {
    if (!draft || busy) return;
    const controller = new AbortController();
    reviewAbort.current = controller;
    cancelRequested.current = false;
    const timer = window.setTimeout(() => controller.abort(), CLIENT_REVIEW_TIMEOUT_MS);
    setBusy(true);
    setError("");
    savePrefs({ role, purpose });
    const cacheKey = resultCacheKey(draft.text, role, purpose, confidentialityOnly);
    try {
      const cached = readResult(cacheKey);
      if (cached) {
        saveCurrent(cached);
        const doc = sessionStorage.getItem("nda-signal:active") ?? "";
        router.push(doc ? `/review?doc=${doc}` : "/review");
        return;
      }
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({ text: draft.text, role, purpose, sampleId: draft.sampleId, confidentialityOnly }),
      });
      const raw = await response.text();
      let body: (ReviewBody & { error?: { message: string; code?: string } }) | null = null;
      try {
        body = JSON.parse(raw) as ReviewBody & { error?: { message: string; code?: string } };
      } catch {
        setError("응답을 처리하지 못했습니다. 다시 시도해 주십시오.");
        return;
      }
      if (!response.ok || !body?.findings) {
        setError(body?.error?.message ?? "검토를 시작하지 못했습니다. 다시 시도해 주십시오.");
        return;
      }
      saveCurrent(body);
      saveResult(cacheKey, body);
      const doc = sessionStorage.getItem("nda-signal:active") ?? "";
      router.push(doc ? `/review?doc=${doc}` : "/review");
    } catch {
      if (!cancelRequested.current) setError("검토 시간이 초과되었습니다. 다시 시도해 주십시오.");
    } finally {
      window.clearTimeout(timer);
      reviewAbort.current = null;
      setBusy(false);
    }
  }

  function focusMark(id: string) {
    setSelectedId(id);
    setTab("source");
    requestAnimationFrame(() => scrollToId(`src-clause-${id}`));
  }

  if (!draft?.text) {
    return (
      <Shell step={2} wide>
        <p className="text-sm text-muted">검토할 문서가 없습니다.</p>
        <Link href="/" className="mt-4 inline-block text-sm underline">처음으로</Link>
      </Shell>
    );
  }

  if (busy && draft?.text) {
    return (
      <Shell step={2} wide>
        <ReviewLoading text={draft.text} onCancel={cancelReview} />
        {error ? <p className="mt-3 text-sm text-sig-red">{error}</p> : null}
      </Shell>
    );
  }

  if (!report) {
    return (
      <Shell step={2} wide>
        <p className="text-sm text-muted">{error || "문서를 확인하고 있습니다."}</p>
        {error ? <Link href="/" className="mt-4 inline-block text-sm underline">처음으로</Link> : null}
      </Shell>
    );
  }

  const notNda = notNdaPanel(report);
  if (notNda) {
    return (
      <Shell step={2}>
        <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
          <h1 className="text-[20px] font-semibold leading-7">{notNda.verdict}</h1>
          <button
            type="button"
            onClick={() => router.push(resetUploadState())}
            className="mt-5 w-full max-w-sm rounded-[10px] bg-accent px-4 py-3 text-sm font-semibold text-white"
          >
            {notNda.primaryLabel}
          </button>
        </div>
      </Shell>
    );
  }

  const ambiguous = report.isNda.verdict === "ambiguous";
  const showChoices = !ambiguous || accepted;

  const reportPane = (
    <div className="pane rounded-[10px] border border-line bg-surface p-4">
      <h1 className="mt-3 text-[20px] font-semibold leading-7">{headline(report)}</h1>
      <p className="mt-3 text-sm">NDA 외 계약 신호: {report.decisiveSignals.length ? "" : "없음"}</p>
      <ul className="mt-2 space-y-2">
        {report.decisiveSignals.map((signal) => (
          <li key={signal.signal}>
            <button type="button" className={`w-full rounded-[6px] border px-3 py-2 text-left text-sm ${selectedId === signal.signal ? "border-ink" : "border-line"}`} onClick={() => focusMark(signal.signal)}>
              {signal.clause} {signal.heading} — {signal.cue} ({signal.penalty})
            </button>
          </li>
        ))}
      </ul>
      {showChoices ? (
        <div className="mt-5 space-y-3">
          <fieldset>
            <legend className="text-sm font-medium">당사 입장{report.estimatedRole.needsConfirm ? " (확인 필요)" : ""}</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(Object.keys(ROLE_LABEL) as Role[]).map((value) => (
                <label key={value} className={`rounded-[6px] border px-2 py-2 text-center text-sm ${role === value ? "border-accent bg-bg" : "border-line"}`}>
                  <input type="radio" name="role" className="sr-only" checked={role === value} onChange={() => setRole(value)} />
                  {ROLE_LABEL[value]}
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-medium">검토 목적</legend>
            <div className="mt-2 grid gap-2">
              {(Object.keys(PURPOSE_LABEL) as Purpose[]).map((value) => (
                <label key={value} className={`rounded-[6px] border px-3 py-2 text-sm ${purpose === value ? "border-accent bg-bg" : "border-line"}`}>
                  <input type="radio" name="purpose" className="sr-only" checked={purpose === value} onChange={() => setPurpose(value)} />
                  {PURPOSE_LABEL[value]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}
      <div className="mt-5 space-y-2">
        {report.isNda.verdict === "nda" || (ambiguous && accepted) ? (
          <button type="button" disabled={busy} onClick={() => void startReview(false)} className="w-full rounded-[10px] bg-accent px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "검토 준비 중" : "검토 시작"}
          </button>
        ) : null}
        {ambiguous && !accepted ? (
          <button type="button" onClick={() => setAccepted(true)} className="w-full rounded-[10px] bg-accent px-4 py-3 text-sm font-semibold text-white">
            NDA로 간주하고 진행
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-sig-red">{error}</p> : null}
      <details className="mt-4 text-sm">
        <summary>근거 및 핵심 조항</summary>
        <p className="mt-2">찾은 조항: {report.coreClauses.items.filter((item) => item.found).map((item) => `${item.name}(${item.clause})`).join(" · ") || "없음"}</p>
        <p className="mt-1">못 찾은 핵심 조항: {report.coreClauses.items.filter((item) => !item.found).map((item) => item.name).join(" · ") || "없음"}</p>
        <ul className="mt-2 space-y-1">
          {report.evidence.map((item, index) => (
            <li key={`${item.kind}-${index}`}>
              <button type="button" className="text-left underline" onClick={() => focusMark(item.kind === "title" ? "title" : item.kind === "decisive" ? report.decisiveSignals.find((signal) => signal.cue === item.quote)?.signal ?? `e-${index}` : `core-${item.clause}`)}>
                {item.clause ?? "제목"}: {item.quote}
              </button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );

  return (
    <Shell step={2} wide>
      <div className="no-print mb-3 flex gap-2 md:hidden">
        <button type="button" className={`rounded-[6px] px-3 py-1.5 text-sm ${tab === "source" ? "bg-accent text-white" : "border border-line"}`} onClick={() => setTab("source")}>원문</button>
        <button type="button" className={`rounded-[6px] px-3 py-1.5 text-sm ${tab === "report" ? "bg-accent text-white" : "border border-line"}`} onClick={() => setTab("report")}>1차 검토</button>
      </div>
      <div className="review-grid grid gap-4 md:grid-cols-2">
        <div className={tab === "source" ? "block" : "hidden md:block"}>
          <SourcePane
            text={text}
            marks={marks}
            legend="screen"
            selectedId={selectedId}
            hoverId={hoverId}
            onSelect={(id) => {
              setSelectedId(id);
              setTab("report");
            }}
            onHover={setHoverId}
          />
        </div>
        <div className={tab === "report" ? "block" : "hidden md:block"}>{reportPane}</div>
      </div>
    </Shell>
  );
}

function buildMarks(text: string, report: ScreenReport | null): SourceMark[] {
  if (!text || !report) return [];
  const chunks = chunkDocument(text);
  const marks: SourceMark[] = [];
  const title = report.evidence.find((item) => item.kind === "title");
  if (title) {
    const spot = locate(text, title.quote);
    if (spot) {
      const lineStart = text.lastIndexOf("\n", Math.max(0, spot.start - 1)) + 1;
      marks.push({
        id: "title",
        start: lineStart,
        end: spot.end,
        quoteStart: spot.start,
        quoteEnd: spot.end,
        kind: "core",
        label: "제목",
        aria: "문서 제목, 핵심 조항 찾음",
      });
    }
  }
  for (const signal of report.decisiveSignals) {
    const chunk = chunks.find((item) => item.number === signal.clause);
    const spot = locate(text, signal.cue);
    if (!chunk && !spot) continue;
    const start = chunk?.start ?? spot?.start ?? 0;
    const end = chunk?.end ?? spot?.end ?? start;
    marks.push({
      id: signal.signal,
      start,
      end,
      quoteStart: spot?.start ?? null,
      quoteEnd: spot?.end ?? null,
      kind: "decisive",
      label: "NDA 외 계약 신호",
      aria: `${signal.clause} ${signal.heading}, NDA 외 계약 신호`,
    });
  }
  for (const item of report.coreClauses.items) {
    if (!item.found || !item.clause || !item.quote) continue;
    if (marks.some((mark) => mark.kind === "decisive" && chunks.find((chunk) => chunk.number === item.clause && chunk.start === mark.start))) continue;
    const chunk = chunks.find((entry) => entry.number === item.clause);
    const spot = locate(text, item.quote);
    if (!chunk && !spot) continue;
    marks.push({
      id: `core-${item.clause}`,
      start: chunk?.start ?? spot?.start ?? 0,
      end: chunk?.end ?? spot?.end ?? 0,
      quoteStart: spot?.start ?? null,
      quoteEnd: spot?.end ?? null,
      kind: "core",
      label: "핵심",
      aria: `${item.clause} ${item.name}, 핵심 조항 찾음`,
    });
  }
  return marks;
}
