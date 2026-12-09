"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DocScanArt, OtterArt } from "./illustrations";

const STEPS = [
  { label: "개인정보를 가리고 있습니다", hint: "이메일·전화번호 같은 정보는 외부로 보내지 않습니다." },
  { label: "조항을 나누고 있습니다", hint: "제목과 번호를 기준으로 조항을 나눕니다." },
  { label: "조항별 유불리를 보고 있습니다", hint: "받는 쪽·주는 쪽 각각에 유리한지 불리한지 봅니다." },
  { label: "조항 간 충돌을 찾고 있습니다", hint: "기간·책임·예외 조항이 서로 어긋나는지 확인합니다." },
];

/** The otter swims around the page behind the loading card. Rendered on body so page transforms cannot clip it. */
function WanderingOtter() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      <div className="otter-wander">
        <div className="otter-face">
          <div className="otter-bob">
            <OtterArt className="h-auto w-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReviewLoading({ onCancel }: { text?: string; onCancel: () => void }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const timers = [
      window.setTimeout(() => setStep(1), 1300),
      window.setTimeout(() => setStep(2), 2800),
      window.setTimeout(() => setStep(3), 4300),
    ];
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);

  return (
    <div className="screen-enter relative flex min-h-[70vh] items-center justify-center">
      {typeof document === "undefined" ? null : createPortal(<WanderingOtter />, document.body)}
      <section className="hero-band relative z-10 flex w-full max-w-xl flex-col items-center rounded-[18px] border px-6 py-9 text-center" aria-live="polite">
        <DocScanArt className="h-32 w-44" />
        <h1 className="mt-2 text-[22px] font-bold leading-8 tracking-tight">계약서를 살펴보고 있습니다</h1>
        <p className="mt-1 text-sm text-muted">서명 전에 챙길 점을 곧 알려드리겠습니다.</p>
        <p className="mt-4 rounded-full bg-surface px-3 py-1 text-sm font-medium shadow-sm">{STEPS[step]?.label}</p>
        <p className="mt-1 text-xs text-muted">{STEPS[step]?.hint}</p>
        <div className="mt-3 h-1.5 w-48 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div className="h-full rounded-full bg-accent transition-all duration-700" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
        <button type="button" onClick={onCancel} className="mt-5 text-xs text-muted underline hover:text-ink">
          취소
        </button>
      </section>
    </div>
  );
}
