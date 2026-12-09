"use client";

import type { KeyboardEvent } from "react";

export type MarkKind = "red" | "yellow" | "green" | "review" | "core" | "decisive";

export type SourceDetail = {
  title: string;
  reason: string;
  suggestion: string;
  checks: string[];
};

export type SourceMark = {
  id: string;
  start: number;
  end: number;
  quoteStart?: number | null;
  quoteEnd?: number | null;
  kind: MarkKind;
  label: string;
  aria: string;
  detail?: SourceDetail;
};

const RANK: Record<MarkKind, number> = { red: 0, yellow: 1, review: 2, decisive: 3, core: 4, green: 5 };

export function SourcePane({
  text,
  marks,
  selectedId,
  hoverId,
  confirmedIds,
  legend,
  onSelect,
  onHover,
}: {
  text: string;
  marks: SourceMark[];
  selectedId: string | null;
  hoverId: string | null;
  confirmedIds?: Set<string>;
  legend: "signal" | "screen";
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const ordered = [...marks].filter((mark) => mark.end > mark.start).sort((a, b) => a.start - b.start || RANK[a.kind] - RANK[b.kind]);
  const used: SourceMark[] = [];
  for (const mark of ordered) {
    const overlap = used.some((item) => mark.start < item.end && mark.end > item.start);
    if (!overlap) used.push(mark);
  }
  used.sort((a, b) => a.start - b.start);

  const nodes = [];
  let cursor = 0;
  let stagger = 0;
  for (const mark of used) {
    const start = Math.max(0, Math.min(text.length, mark.start));
    const end = Math.max(start, Math.min(text.length, mark.end));
    if (start > cursor) nodes.push(<span key={`p-${cursor}`}>{text.slice(cursor, start)}</span>);
    nodes.push(
      <ClauseBlock
        key={mark.id}
        mark={{ ...mark, start, end }}
        text={text}
        selected={selectedId === mark.id}
        hover={hoverId === mark.id}
        confirmed={confirmedIds?.has(mark.id) ?? false}
        delay={Math.min(stagger, 12) * 28}
        onSelect={onSelect}
        onHover={onHover}
      />,
    );
    stagger += 1;
    cursor = end;
  }
  if (cursor < text.length) nodes.push(<span key={`p-${cursor}`}>{text.slice(cursor)}</span>);

  return (
    <div className="pane rounded-[16px] border border-line bg-surface shadow-sm">
      <div className="sticky top-0 z-10 border-b border-line bg-surface px-3 py-2 text-[12px] leading-[18px]">
        {legend === "signal" ? <SignalLegend /> : <ScreenLegend />}
      </div>
      <div className="whitespace-pre-wrap px-3 py-3 text-[15px] leading-[26px]">{nodes}</div>
    </div>
  );
}

function ClauseBlock({
  mark,
  text,
  selected,
  hover,
  confirmed,
  delay,
  onSelect,
  onHover,
}: {
  mark: SourceMark;
  text: string;
  selected: boolean;
  hover: boolean;
  confirmed: boolean;
  delay: number;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
}) {
  const quoteStart = mark.quoteStart ?? null;
  const quoteEnd = mark.quoteEnd ?? null;
  const hasQuote = quoteStart !== null && quoteEnd !== null && quoteEnd > quoteStart && quoteStart >= mark.start && quoteEnd <= mark.end;
  const before = text.slice(mark.start, hasQuote ? quoteStart : mark.end);
  const quote = hasQuote ? text.slice(quoteStart, quoteEnd) : "";
  const after = hasQuote ? text.slice(quoteEnd, mark.end) : "";
  const tone = mark.kind === "review" ? "grey" : mark.kind;
  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(mark.id);
    }
  }
  return (
    <div
      id={`src-clause-${mark.id}`}
      data-clause-id={mark.id}
      role="button"
      tabIndex={0}
      aria-label={mark.aria}
      aria-pressed={selected}
      onClick={() => onSelect(mark.id)}
      onKeyDown={onKey}
      onMouseEnter={() => onHover(mark.id)}
      onMouseLeave={() => onHover(null)}
      className={`bar-${tone} hl-in relative my-1 px-2 py-0.5 ${selected ? "z-30 hl-selected" : ""} ${hover ? "hl-hover" : ""}`}
      style={{ scrollMarginTop: 56, animationDelay: `${delay}ms` }}
    >
      <span className="sr-only">
        {mark.label}
        {confirmed ? " 확인" : ""}
      </span>
      {confirmed ? <span className="mr-2 text-[12px] font-medium text-muted">확인</span> : null}
      <span className={`hl hl-${tone}`}>{before}</span>
      {hasQuote ? <span className={`hl hl-quote-${tone}`}>{quote}</span> : null}
      {hasQuote ? <span className={`hl hl-${tone}`}>{after}</span> : null}
      {selected && mark.detail ? (
        <div
          role="dialog"
          aria-label={mark.detail.title}
          className="popover absolute left-2 top-full z-30 mt-1 w-[min(24rem,calc(100%-1rem))] rounded-[10px] border border-line bg-surface p-3 text-left text-sm leading-[22px] shadow-lg"
          onClick={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <p className="font-semibold">{mark.detail.title}</p>
          <p className="mt-2 text-[12px] font-medium">조항 요약</p>
          <p className="mt-1">{mark.detail.reason}</p>
          {mark.detail.checks.length > 0 ? (
            <>
              <p className="mt-2 text-[12px] font-medium">확인할 부분</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted" aria-label="확인할 부분">
                {mark.detail.checks.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </>
          ) : null}
          {mark.detail.suggestion ? (
            <>
              <p className="mt-2 text-[12px] font-medium">수정 예시</p>
              <p className="mt-1 text-muted">{mark.detail.suggestion}</p>
            </>
          ) : null}
          <button
            type="button"
            className="press mt-2 text-xs text-muted underline"
            onClick={(event) => {
              event.stopPropagation();
              onSelect("");
            }}
          >
            닫기
          </button>
        </div>
      ) : null}
    </div>
  );
}

function SignalLegend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted">
      <li className="inline-flex items-center gap-1"><span className="inline-block h-3 border-l-4 border-solid border-[var(--sig-red-line)]" /> 위험</li>
      <li className="inline-flex items-center gap-1"><span className="inline-block h-3 border-l-4 border-double border-[var(--sig-yellow-line)]" /> 주의</li>
      <li className="inline-flex items-center gap-1"><span className="inline-block h-3 border-l-2 border-solid border-[var(--sig-green-line)]" /> 양호</li>
      <li className="inline-flex items-center gap-1"><span className="inline-block h-3 border-l-4 border-dotted border-[var(--sig-grey-line)]" /> 판단 보류</li>
    </ul>
  );
}

function ScreenLegend() {
  return (
    <ul className="flex flex-wrap gap-x-3 gap-y-1 text-muted">
      <li className="inline-flex items-center gap-1"><span className="inline-block h-3 border-l-4 border-solid border-[#667085]" /> 핵심 조항 찾음</li>
      <li className="inline-flex items-center gap-1"><span className="inline-block h-3 border-l-4 border-dotted border-[#667085]" /> NDA 외 계약 신호</li>
    </ul>
  );
}

export function scrollToId(id: string) {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(id)?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
}
