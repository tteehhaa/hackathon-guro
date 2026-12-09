"use client";

import { useEffect, useMemo, useState } from "react";
import tips from "../../data/loading-tips.json";
import { DocScanArt } from "./illustrations";

const STEPS = [
  { label: "개인정보를 가리고 있습니다", hint: "이메일·전화번호 같은 정보는 외부로 보내지 않습니다." },
  { label: "조항을 나누고 있습니다", hint: "제목과 번호를 기준으로 조항을 나눕니다." },
  { label: "조항별 유불리를 보고 있습니다", hint: "받는 쪽·주는 쪽 각각에 유리한지 불리한지 봅니다." },
  { label: "조항 간 충돌을 찾고 있습니다", hint: "기간·책임·예외 조항이 서로 어긋나는지 확인합니다." },
];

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
      <section className="hero-soft flex flex-col items-center rounded-[16px] border border-line px-5 py-6 text-center">
        <DocScanArt className="h-32 w-44" />
        <h1 className="mt-2 text-[22px] font-semibold leading-8 text-accent">계약서를 살펴보고 있습니다</h1>
        <p className="mt-1 text-sm text-muted">서명 전에 챙길 점을 곧 알려드리겠습니다.</p>
        <p className="mt-4 rounded-full bg-surface px-3 py-1 text-sm font-medium shadow-sm">{STEPS[step]?.label}</p>
        <p className="mt-1 text-xs text-muted">{STEPS[step]?.hint}</p>
        <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
      </section>
      <ol className="mt-3 space-y-1 text-sm">
        {STEPS.map(({ label }, index) => (
          <li key={label} className={index === step ? "font-semibold text-ink" : index < step ? "text-muted" : "text-muted/70"}>
            <span className={`mr-2 inline-block h-2 w-2 rounded-full ${index <= step ? "bg-accent" : "bg-line"}`} aria-hidden="true" />
            {label}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-sm text-muted">
        {seconds}초 경과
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
          {STEPS.map(({ label }) => (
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
