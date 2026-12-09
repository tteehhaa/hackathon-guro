"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { readDraft, readPrefs, saveCurrent, savePrefs, saveScreen, type Draft } from "@/lib/client-store";
import { PURPOSE_LABEL, ROLE_LABEL, type Purpose, type ReviewBody, type Role, type ScreenReport } from "@/lib/types";
import { Shell } from "./shell";

const MISSING_SHORT: Record<string, string> = {
  definition: "정의",
  exceptions: "예외",
  term: "기간",
  return_destroy: "반환·파기",
};

function headline(report: ScreenReport) {
  const core = `핵심 조항 ${report.coreClauses.found}/${report.coreClauses.total}`;
  if (report.isNda.verdict === "not_nda") return report.contractTypeGuess.label ?? "NDA로 보이지 않아요";
  const who = report.partyStructure === "mutual" ? "쌍방" : report.partyStructure === "unilateral" ? "일방" : "구조가 불명확한";
  const checklist = report.missing.map((item) => MISSING_SHORT[item.item] ?? item.label);
  const other = report.coreClauses.items.filter((item) => !item.found).map((item) => item.name);
  const gap = checklist.length ? checklist : other;
  const gapText = gap.length ? ` · 빠진 조항 ${gap.length} (${gap.join(", ")})` : "";
  if (report.isNda.verdict === "ambiguous") return `NDA인지 애매해요 · ${core}${gapText}`;
  return `${who} NDA로 보여요 · ${core}${gapText}`;
}

export default function ScreenView() {
  const router = useRouter();
  const [draft] = useState<Draft | null>(() => (typeof window === "undefined" ? null : readDraft()));
  const [report, setReport] = useState<ScreenReport | null>(null);
  const [error, setError] = useState("");
  const [role, setRole] = useState<Role>("receiving");
  const [purpose, setPurpose] = useState<Purpose>(() => (typeof window === "undefined" ? "sign" : readPrefs().purpose ?? "sign"));
  const [accepted, setAccepted] = useState(false);
  const [forceNda, setForceNda] = useState(false);
  const [busy, setBusy] = useState(false);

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
          setError(body.error?.message ?? "1차 판단을 만들지 못했어요.");
          return;
        }
        setReport(body);
        setRole(body.estimatedRole.value);
        saveScreen(body);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError("1차 판단을 만들지 못했어요.");
      });
    return () => controller.abort();
  }, [draft]);

  async function startReview(confidentialityOnly: boolean) {
    if (!draft || busy) return;
    setBusy(true);
    setError("");
    savePrefs({ role, purpose });
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: draft.text,
          role,
          purpose,
          sampleId: draft.sampleId,
          confidentialityOnly,
        }),
      });
      const body = (await response.json()) as ReviewBody & { error?: { message: string } };
      if (!response.ok || !body.findings) {
        setError(body.error?.message ?? "검토를 시작하지 못했어요.");
        return;
      }
      saveCurrent(body);
      router.push("/review");
    } catch {
      setError("검토를 시작하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  if (!draft?.text) {
    return (
      <Shell step={2}>
        <p className="text-sm text-muted">올릴 글이 없어요.</p>
        <Link href="/" className="mt-4 inline-block text-sm underline">
          처음으로
        </Link>
      </Shell>
    );
  }

  if (!report) {
    return (
      <Shell step={2}>
        <p className="text-sm text-muted">{error || "규칙으로 읽고 있어요."}</p>
        {error ? (
          <Link href="/" className="mt-4 inline-block text-sm underline">
            처음으로
          </Link>
        ) : null}
      </Shell>
    );
  }

  const notNda = report.isNda.verdict === "not_nda";
  const ambiguous = report.isNda.verdict === "ambiguous";
  const showChoices = !notNda && (!ambiguous || accepted) || forceNda || (notNda && report.confidentialityClauseOnly);
  const clauseOnly = notNda && report.confidentialityClauseOnly && !forceNda;

  return (
    <Shell step={2}>
      <p className="text-xs font-medium text-muted">규칙 기반 1차 판단 · AI 비용 없음 · 규칙 판단</p>
      {report.optionalAiUsed ? <p className="mt-1 text-xs">AI 보조 판단 — 사람 확인 전</p> : null}
      <h1 className="mt-3 text-2xl font-semibold leading-snug tracking-tight">{headline(report)}</h1>
      <p className="mt-2 text-sm text-muted">
        점수 {report.isNda.score} · 신뢰도 {report.isNda.confidence === "high" ? "높음" : report.isNda.confidence === "low" ? "낮음" : "보통"}
        {report.contractTypeGuess.type && report.isNda.verdict !== "nda" ? ` · ${report.contractTypeGuess.label}` : ""}
      </p>

      {report.decisiveSignals.length ? (
        <ul className="mt-4 space-y-2 text-sm">
          {report.decisiveSignals.map((signal) => (
            <li key={signal.signal} className="rounded-xl border border-line bg-card px-3 py-2">
              {signal.clause} {signal.heading} — {signal.cue} ({signal.penalty})
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm">결정적 반대 신호: 없음</p>
      )}

      <details className="mt-4 rounded-xl border border-line bg-card px-3 py-2 text-sm">
        <summary>근거와 핵심 조항</summary>
        <p className="mt-2">
          찾은 조항: {report.coreClauses.items.filter((item) => item.found).map((item) => `${item.name}(${item.clause})`).join(" · ") || "없음"}
        </p>
        <p className="mt-1">
          못 찾은 핵심 조항: {report.coreClauses.items.filter((item) => !item.found).map((item) => item.name).join(" · ") || "없음"}
        </p>
        <ul className="mt-2 space-y-1 text-xs text-muted">
          {report.evidence.slice(0, 12).map((item, index) => (
            <li key={`${item.kind}-${index}`}>
              {item.clause ?? "제목"}: {item.quote}
            </li>
          ))}
        </ul>
      </details>

      {showChoices ? (
        <div className="mt-5 space-y-3">
          <fieldset>
            <legend className="text-sm font-medium">
              방향 {report.estimatedRole.needsConfirm && !forceNda ? "· 우리 회사 방향을 확인해 주세요" : ""}
            </legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(Object.keys(ROLE_LABEL) as Role[]).map((value) => (
                <label key={value} className={`rounded-xl border px-2 py-2 text-center text-sm ${role === value ? "border-accent bg-card" : "border-line"}`}>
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
                <label key={value} className={`rounded-xl border px-3 py-2 text-sm ${purpose === value ? "border-accent bg-card" : "border-line"}`}>
                  <input type="radio" name="purpose" className="sr-only" checked={purpose === value} onChange={() => setPurpose(value)} />
                  {PURPOSE_LABEL[value]}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      ) : null}

      <div className="mt-5 space-y-2">
        {report.isNda.verdict === "nda" || forceNda || (ambiguous && accepted) ? (
          <button type="button" disabled={busy} onClick={() => void startReview(false)} className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "검토를 준비하는 중" : "AI 검토 시작"}
          </button>
        ) : null}
        {ambiguous && !accepted ? (
          <button type="button" onClick={() => setAccepted(true)} className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white">
            NDA로 보고 진행
          </button>
        ) : null}
        {clauseOnly ? (
          <button type="button" disabled={busy} onClick={() => void startReview(true)} className="w-full rounded-xl bg-accent px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
            {busy ? "검토를 준비하는 중" : "비밀유지 조항만 검토"}
          </button>
        ) : null}
        {notNda ? (
          <Link
            href="/"
            className={`block px-4 py-3 text-center text-sm ${forceNda || clauseOnly ? "text-muted underline" : "rounded-xl bg-accent font-semibold text-white"}`}
          >
            다른 문서 올리기
          </Link>
        ) : null}
        {notNda && !forceNda ? (
          <button type="button" onClick={() => setForceNda(true)} className="w-full text-sm text-muted underline">
            그래도 NDA로 검토
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm text-sig-red">{error}</p> : null}
      {ambiguous && !accepted ? (
        <p className="mt-3 text-sm">NDA로 보고 진행할까요? 여기서는 AI를 호출하지 않습니다.</p>
      ) : null}
    </Shell>
  );
}
