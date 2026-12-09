import type { ReactNode } from "react";

const STEPS = ["올리기", "1차 판단", "신호등"];

export function Shell({ step, children }: { step: 1 | 2 | 3; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-xl flex-col px-4 py-6 sm:py-10">
      <header className="mb-6">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5" aria-hidden="true">
            <span className="lamp-square" />
            <span className="lamp-tri" />
            <span className="lamp-dot" />
          </span>
          <div>
            <p className="font-serif text-lg leading-none tracking-tight" style={{ fontFamily: "Georgia, Iowan Old Style, Palatino, serif" }}>
              NDA 신호등
            </p>
            <p className="mt-1 text-xs text-muted">가칭 · 검토 보조</p>
          </div>
        </div>
        <ol className="mt-4 flex gap-2 text-xs text-muted">
          {STEPS.map((label, index) => (
            <li key={label} className={index + 1 === step ? "font-semibold text-ink" : ""}>
              {index + 1}. {label}
            </li>
          ))}
        </ol>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="mt-10 space-y-1 border-t border-line pt-4 text-xs text-muted">
        <p>법률 자문이 아닌 검토 보조</p>
        <p>AI 초안 — 사람 확인 전</p>
      </footer>
    </div>
  );
}

export function SignalMark({ color, label }: { color: "red" | "yellow" | "green" | "review"; label: string }) {
  return (
    <span className="inline-flex items-center gap-2">
      {color === "red" ? <span className="lamp-square" /> : null}
      {color === "yellow" ? <span className="lamp-tri" /> : null}
      {color === "green" ? <span className="lamp-dot" /> : null}
      {color === "review" ? <span className="lamp-dash" /> : null}
      <span>{label}</span>
    </span>
  );
}
