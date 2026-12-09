"use client";

import { useEffect, useMemo, useState } from "react";
import tips from "../../data/loading-tips.json";

const STEPS = ["개인정보 비식별화", "조항 분리", "리스크 판단", "근거 검증"];

export function ReviewLoading({ text, onCancel }: { text: string; onCancel: () => void }) {
  const slides = useMemo(() => {
    const max = Math.max(...tips.categories.map((category) => category.lines.length));
    const list: { label: string; text: string }[] = [];
    for (let index = 0; index < max; index += 1) {
      for (const category of tips.categories) {
        const line = category.lines[index];
        if (line) list.push({ label: category.label, text: line });
      }
    }
    return list;
  }, []);
  const [step, setStep] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setStep(1), 2000),
      window.setTimeout(() => setStep(2), 6000),
      window.setTimeout(() => setStep(3), 12000),
    ];
    const clock = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    const rotate = window.setInterval(() => setSlide((value) => (value + 1) % slides.length), 6000);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.clearInterval(clock);
      window.clearInterval(rotate);
    };
  }, [slides.length]);

  const current = slides[slide] ?? slides[0];

  return (
    <div className="screen-enter">
      <ol className="space-y-1 text-sm">
        {STEPS.map((label, index) => (
          <li key={label} className={index === step ? "font-semibold text-ink" : index < step ? "text-muted" : "text-muted/70"}>
            <span className={`mr-2 inline-block h-2 w-2 rounded-full ${index <= step ? "bg-accent" : "bg-line"}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        {seconds}초 · 평균 30초 이내
      </p>
      <button type="button" onClick={onCancel} className="mt-3 rounded-[10px] border border-line bg-surface px-4 py-2 text-sm">
        취소
      </button>
      <div className="mt-5 grid gap-4 md:grid-cols-[minmax(0,58%)_minmax(0,42%)]">
        <div className="relative h-64 overflow-hidden rounded-[10px] border border-line bg-surface">
          <p className="max-h-64 overflow-hidden whitespace-pre-wrap p-3 text-[15px] leading-[26px] text-ink/40">{text.slice(0, 1400)}</p>
          <div className="scan-shimmer pointer-events-none absolute inset-0" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          {STEPS.map((label) => (
            <div key={label} className="h-16 rounded-[10px] border border-line bg-surface" />
          ))}
        </div>
      </div>
      {current ? (
        <article className="tip-fade mt-5 min-w-0 max-w-full rounded-[10px] border border-line bg-surface p-4" key={`${current.label}-${current.text}`}>
          <p className="text-[12px] font-medium text-muted">{current.label}</p>
          <p className="mt-1 min-w-0 text-sm leading-6 break-words">{current.text}</p>
          <div className="mt-3 flex gap-1.5" aria-hidden="true">
            {slides.map((item, index) => (
              <span key={`${item.label}-${item.text}`} className={`h-1.5 w-1.5 rounded-full ${index === slide ? "bg-ink" : "bg-line"}`} />
            ))}
          </div>
        </article>
      ) : null}
    </div>
  );
}
