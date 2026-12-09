"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { clearRecords, confirmClause, confirmMap, readCached, readCurrent, readDraft, readLast, readScreen, saveCurrent, saveLast, undoClause } from "@/lib/client-store";
import { decodeShare, encodeShare, shareFromReview, summaryText, type SharePayload } from "@/lib/share";
import { COLOR_LABEL, COLOR_RANK, PURPOSE_LABEL, ROLE_LABEL, type Color, type Finding, type Purpose, type ReviewBody, type Role, type ScreenReport } from "@/lib/types";
import { Shell, SignalMark } from "./shell";

const TONE: Record<Color, string> = {
  red: "border-sig-red bg-[var(--red-soft)]",
  yellow: "border-sig-yellow bg-[var(--yellow-soft)]",
  green: "border-sig-green bg-[var(--green-soft)]",
  review: "border-sig-grey bg-[var(--grey-soft)]",
};

function recolor(body: ReviewBody, role: Role): ReviewBody {
  return {
    ...body,
    role,
    summary: body.summaryByRole[role],
    findings: body.findings.map((finding) => ({ ...finding, color: finding.colors[role] })),
  };
}

function keyFor(key: string, role: Role) {
  const parts = key.split(":");
  parts[1] = role;
  return parts.join(":");
}

export default function ReviewView() {
  const [body, setBody] = useState<ReviewBody | null>(() => {
    if (typeof window === "undefined" || window.location.hash.startsWith("#v1")) return null;
    return readCurrent();
  });
  const [screen] = useState<ScreenReport | null>(() => (typeof window === "undefined" ? null : readScreen()));
  const [share, setShare] = useState<SharePayload | null>(null);
  const [purpose, setPurpose] = useState<Purpose>(() => {
    if (typeof window === "undefined" || window.location.hash.startsWith("#v1")) return "sign";
    return readCurrent()?.purpose ?? "sign";
  });
  const [confirmed, setConfirmed] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    const current = readCurrent();
    return current ? confirmMap(current.docHash) : {};
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [compare] = useState(() => {
    if (typeof window === "undefined" || window.location.hash.startsWith("#v1")) return "";
    const current = readCurrent();
    const last = readLast();
    if (!current || !last || last.h === current.docHash.slice(0, 8)) return "";
    const delta = current.summary.red - last.summary.red;
    return `지난번보다 빨강 ${delta > 0 ? "+" : ""}${delta}`;
  });
  const [highlight, setHighlight] = useState("");
  const [sourceText] = useState(() => (typeof window === "undefined" ? "" : readDraft()?.text ?? ""));

  useEffect(() => {
    const hash = window.location.hash.replace(/^#/, "");
    if (hash.startsWith("v1")) {
      void decodeShare(decodeURIComponent(hash)).then((payload) => {
        if (payload) setShare(payload);
      });
      return;
    }
    const current = readCurrent();
    if (!current) return;
    saveLast({
      h: current.docHash.slice(0, 8),
      summary: current.summary,
      at: new Date().toISOString(),
      top: current.findings.filter((finding) => finding.color === "red").slice(0, 3).map((finding) => finding.issue),
    });
  }, []);

  const findings = useMemo(() => {
    if (!body) return [];
    return [...body.findings].sort((a, b) => COLOR_RANK[a.color] - COLOR_RANK[b.color] || a.clause_id - b.clause_id);
  }, [body]);

  async function changeRole(role: Role) {
    if (!body || busy) return;
    const draft = readDraft();
    const optimistic = recolor(body, role);
    setBody(optimistic);
    const cached = readCached(keyFor(body.reviewKey, role));
    if (cached) {
      setBody(cached);
      saveCurrent(cached);
      return;
    }
    if (!draft?.text) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/review", {
        method: "POST",
        headers: { "content-type": "application/json", "Idempotency-Key": keyFor(body.reviewKey, role) },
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
        setMessage(next.error?.message ?? "설명을 다시 가져오지 못했어요.");
        return;
      }
      if (next.role !== role) return;
      setBody(next);
      saveCurrent(next);
      setConfirmed(confirmMap(next.docHash));
    } catch {
      setMessage("설명을 다시 가져오지 못했어요.");
    } finally {
      setBusy(false);
    }
  }

  async function copySummary() {
    const source = share
      ? summaryText({
          role: share.role,
          summary: share.summary,
          top: share.top.map((item) => item.issue),
          missing: share.missing,
        })
      : body
        ? summaryText({
            role: body.role,
            summary: body.summary,
            top: findings.filter((finding) => finding.color !== "green").slice(0, 3).map((finding) => finding.issue),
            missing: (screen?.missing ?? []).map((item) => item.label),
          })
        : "";
    await navigator.clipboard.writeText(source);
    setMessage("결과 요약을 복사했어요.");
  }

  async function makeShare() {
    if (!body) return;
    const payload = shareFromReview(body, screen, purpose);
    const encoded = await encodeShare(payload);
    const url = `${window.location.origin}/review#${encoded.token}`;
    if (url.length > 2000) {
      await copySummary();
      setMessage("링크가 길어 복사로 대신합니다. 받는 사람은 원문을 볼 수 없어요.");
      return;
    }
    await navigator.clipboard.writeText(url);
    setMessage("공유 링크를 복사했어요. 받는 사람은 원문을 볼 수 없어요.");
  }

  if (share) {
    return (
      <Shell step={3}>
        <p className="text-xs text-muted">공유된 결과 요약 · 받는 사람은 원문을 볼 수 없어요</p>
        <h1 className="mt-2 text-2xl font-semibold">검토 요약</h1>
        <ProfileBits
          verdict={share.verdict}
          structure={share.structure}
          role={share.role}
          purpose={share.purpose}
          law={null}
          term={null}
          count={share.saved ?? 0}
        />
        <SummaryGrid summary={share.summary} confirmed={0} total={0} />
        <ul className="mt-4 space-y-2">
          {share.top.map((item) => (
            <li key={item.issue} className={`rounded-xl border px-3 py-3 text-sm ${TONE[item.color]}`}>
              <SignalMark color={item.color} label={COLOR_LABEL[item.color]} />
              <p className="mt-2 font-medium">{item.issue}</p>
            </li>
          ))}
        </ul>
        {share.missing.length ? <Missing labels={share.missing} /> : null}
        {share.clauseOnly ? <p className="mt-3 text-sm">이 계약 전체를 검토한 것이 아닙니다.</p> : null}
        <Link href="/" className="mt-6 block rounded-xl bg-accent px-4 py-3 text-center text-sm font-semibold text-white">
          내 NDA도 1분 검토하기
        </Link>
      </Shell>
    );
  }

  if (!body) {
    return (
      <Shell step={3}>
        <p className="text-sm">{message || "보여줄 검토 결과가 없어요."}</p>
        <Link href="/" className="mt-4 inline-block text-sm underline">
          처음으로
        </Link>
      </Shell>
    );
  }

  const savedMinutes = body.confidentialityOnly ? body.findings.length : (screen?.clauseCount ?? body.findings.length);
  const done = findings.filter((finding) => confirmed[String(finding.clause_id)]).length;

  return (
    <Shell step={3}>
      <p className="text-sm font-medium">약 {savedMinutes}분 절약 (추정)</p>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full border border-line px-2 py-1">{body.modeLabel}</span>
        <span className="rounded-full border border-line px-2 py-1">{body.mode === "live" ? "AI 판단" : body.mode === "mixed" ? "일부 규칙 판단" : "규칙 판단"}</span>
        <span>AI 초안 — 사람 확인 전</span>
      </div>
      {body.confidentialityOnly ? <p className="mt-3 text-sm">이 계약 전체를 검토한 것이 아닙니다.</p> : null}
      {screen ? (
        <ProfileBits
          verdict={screen.isNda.verdict}
          structure={screen.partyStructure}
          role={body.role}
          purpose={purpose}
          law={screen.governingLaw}
          term={screen.term}
          count={screen.clauseCount}
        />
      ) : null}
      <div className="mt-4 grid grid-cols-3 gap-2">
        {(Object.keys(ROLE_LABEL) as Role[]).map((value) => (
          <button key={value} type="button" disabled={busy} onClick={() => void changeRole(value)} className={`rounded-xl border px-2 py-2 text-sm ${body.role === value ? "border-accent bg-card" : "border-line"}`}>
            {ROLE_LABEL[value]}
          </button>
        ))}
      </div>
      <label className="mt-3 block text-sm">
        검토 목적
        <select value={purpose} onChange={(event) => setPurpose(event.target.value as Purpose)} className="mt-1 w-full rounded-xl border border-line bg-card px-3 py-2">
          {(Object.keys(PURPOSE_LABEL) as Purpose[]).map((value) => (
            <option key={value} value={value}>
              {PURPOSE_LABEL[value]}
            </option>
          ))}
        </select>
      </label>
      <SummaryGrid summary={body.summary} confirmed={done} total={findings.length} />
      {compare ? <p className="mt-3 text-sm">지난번 NDA와 비교: {compare}</p> : null}
      {busy ? <p className="mt-2 text-xs text-muted">방향을 바꿔 설명을 다시 작성하는 중</p> : null}
      <div className="mt-4 space-y-3">
        {findings.map((finding) => (
          <article key={`${finding.clause_id}-${finding.issue_type}`} id={`c-${finding.clause_id}`} className={`rounded-2xl border px-3 py-3 ${TONE[finding.color]}`}>
            <div className="flex items-start justify-between gap-3">
              <SignalMark color={finding.color} label={COLOR_LABEL[finding.color]} />
              <span className="text-xs">{finding.source === "ai" ? "AI 판단" : "규칙 판단"}</span>
            </div>
            <h2 className="mt-2 text-base font-semibold">
              <button
                type="button"
                className="underline"
                onClick={() => {
                  setHighlight(finding.quote);
                  requestAnimationFrame(() => document.getElementById("src-mark")?.scrollIntoView({ block: "center" }));
                }}
              >
                {chunkLabel(body, finding)}
              </button>
              <span className="ml-2 font-normal">{finding.issue}</span>
            </h2>
            <p className="mt-2 text-sm leading-6">{purpose === "report" ? finding.reason : purpose === "amend" ? null : finding.reason}</p>
            {purpose === "sign" ? <p className="mt-2 text-xs font-medium">서명 전에 확인할 점</p> : null}
            {purpose === "amend" ? <p className="mt-2 text-xs font-medium">상대에게 보낼 수정 문구</p> : null}
            {purpose === "report" ? <p className="mt-2 text-xs font-medium">내부 보고용 한 줄</p> : null}
            {purpose !== "report" && finding.suggestion && finding.suggestion !== "No change suggested." ? (
              <p className="mt-1 text-sm leading-6">{finding.suggestion}</p>
            ) : null}
            {finding.quote ? <p className="mt-2 text-xs leading-5 text-muted">“{finding.quote}”</p> : null}
            {finding.source === "ai" ? <p className="mt-1 text-xs">AI 초안 — 사람 확인 전</p> : null}
            <div className="mt-3 flex gap-3 text-sm">
              <button
                type="button"
                onClick={() => setConfirmed(confirmClause(body.docHash, String(finding.clause_id)))}
                className={`rounded-lg px-3 py-1.5 ${confirmed[String(finding.clause_id)] ? "border border-accent text-ink" : "bg-accent text-white"}`}
              >
                사람 확인함
              </button>
              {confirmed[String(finding.clause_id)] ? (
                <button type="button" className="text-muted underline" onClick={() => setConfirmed(undoClause(body.docHash, String(finding.clause_id)))}>
                  되돌리기
                </button>
              ) : null}
            </div>
          </article>
        ))}
      </div>
      {screen?.missing.length ? <Missing labels={screen.missing.map((item) => item.label)} /> : null}
      {screen ? (
        <p className="mt-4 text-sm text-muted">
          못 찾은 핵심 조항: {screen.coreClauses.items.filter((item) => !item.found).map((item) => item.name).join(", ") || "없음"}
        </p>
      ) : null}
      {sourceText ? (
        <details className="mt-4 rounded-xl border border-line bg-card px-3 py-2 text-sm" open={Boolean(highlight)}>
          <summary>원문 보기</summary>
          <p className="mt-2 whitespace-pre-wrap leading-6">{highlight ? highlightQuote(sourceText, highlight) : sourceText}</p>
        </details>
      ) : null}
      <div className="mt-5 grid gap-2">
        <button type="button" onClick={() => void copySummary()} className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
          결과 요약 복사
        </button>
        <button type="button" onClick={() => void makeShare()} className="rounded-xl border border-line bg-card px-4 py-3 text-sm">
          공유 링크
        </button>
        <p className="text-xs text-muted">받는 사람은 원문을 볼 수 없어요.</p>
        <button type="button" disabled className="rounded-xl border border-dashed border-line px-4 py-3 text-sm text-muted">
          변호사 검토 연결 · 준비 중 (v2)
        </button>
        <button
          type="button"
          onClick={() => {
            clearRecords();
            setMessage("내 기기의 기록을 지웠어요.");
            setBody(null);
            setConfirmed({});
          }}
          className="text-sm text-muted underline"
        >
          내 기록 지우기
        </button>
      </div>
      {message ? <p className="mt-3 text-sm">{message}</p> : null}
      {body.notices.map((notice) => (
        <p key={notice} className="mt-2 text-sm text-muted">
          {notice}
        </p>
      ))}
      <p className="mt-6 text-[11px] text-muted">
        검토 키 {body.reviewKey} · {body.promptVersion} · {body.model} · {body.rulesVersion}
      </p>
    </Shell>
  );
}

function chunkLabel(body: ReviewBody, finding: Finding) {
  const chunk = body.chunks.find((item) => item.id === finding.clause_id);
  return chunk ? `${chunk.number} ${chunk.heading}` : `조항 ${finding.clause_id}`;
}

function highlightQuote(text: string, quote: string) {
  const at = text.indexOf(quote);
  if (at < 0) return text;
  return (
    <>
      {text.slice(0, at)}
      <mark id="src-mark" className="bg-[#f3d48a]">{quote}</mark>
      {text.slice(at + quote.length)}
    </>
  );
}

function SummaryGrid({ summary, confirmed, total }: { summary: ReviewBody["summary"]; confirmed: number; total: number }) {
  const cells: { key: Color; n: number }[] = [
    { key: "red", n: summary.red },
    { key: "yellow", n: summary.yellow },
    { key: "green", n: summary.green },
    { key: "review", n: summary.review },
  ];
  return (
    <div className="mt-4">
      {total ? <p className="mb-2 text-sm">확인 {confirmed}/{total}</p> : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {cells.map((cell) => (
          <div key={cell.key} className={`rounded-xl border px-2 py-2 text-sm ${TONE[cell.key]}`}>
            <SignalMark color={cell.key} label={COLOR_LABEL[cell.key]} />
            <p className="mt-1 text-lg font-semibold">{cell.n}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function ProfileBits(props: {
  verdict: string;
  structure: string;
  role: Role;
  purpose: Purpose;
  law: string | null;
  term: string | null;
  count: number;
}) {
  const structure = props.structure === "mutual" ? "쌍방" : props.structure === "unilateral" ? "일방" : "불명";
  const verdict = props.verdict === "nda" ? "NDA로 보여요" : props.verdict === "ambiguous" ? "애매해요" : "NDA로 보이지 않아요";
  return (
    <section className="mt-4 rounded-2xl border border-line bg-card px-3 py-3 text-sm leading-6">
      <h2 className="font-semibold">NDA 프로필</h2>
      <p>
        {verdict} · {structure} · {ROLE_LABEL[props.role]} · {PURPOSE_LABEL[props.purpose]}
      </p>
      <p>
        {props.law ? `준거법 ${props.law}` : "준거법 표시 없음"}
        {props.term ? ` · 기간 ${props.term}` : ""} · 조항 {props.count}
      </p>
    </section>
  );
}

function Missing({ labels }: { labels: string[] }) {
  return (
    <section className="mt-4 rounded-2xl border border-dashed border-sig-grey bg-card px-3 py-3 text-sm">
      <h2 className="font-semibold">
        <SignalMark color="review" label="빠진 조항" />
      </h2>
      <ul className="mt-2 space-y-1">
        {labels.map((label) => (
          <li key={label}>{label} · 확인 권장</li>
        ))}
      </ul>
    </section>
  );
}
