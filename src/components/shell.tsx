"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { activeDocId } from "@/lib/client-store";
import type { Color } from "@/lib/types";

export function Shell({ step, wide, children }: { step: 1 | 2 | 3; wide?: boolean; children: ReactNode }) {
  const [doc, setDoc] = useState("");
  useEffect(() => {
    const read = () => setDoc(activeDocId());
    const timer = window.setTimeout(read, 0);
    window.addEventListener("nda-draft", read);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("nda-draft", read);
    };
  }, []);
  const query = doc ? `?doc=${doc}` : "";
  const steps = [
    { n: 1, label: "올리기", href: "/" },
    { n: 2, label: "1차 판단", href: `/screen${query}` },
    { n: 3, label: "신호등", href: `/review${query}` },
  ] as const;
  return (
    <div className={`mx-auto flex min-h-full w-full flex-col px-4 ${wide ? "max-w-[1400px]" : "max-w-[720px]"}`}>
      <header className="no-print sticky top-0 z-30 border-b border-line bg-bg/95 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <Link href="/" className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex items-center gap-1" aria-hidden="true">
              <span className="lamp-square" />
              <span className="lamp-tri" />
              <span className="lamp-dot" />
            </span>
            NDA 신호등 (가칭)
          </Link>
          <nav className="flex items-center gap-1 text-sm" aria-label="단계">
            {steps.map((item, index) => (
              <span key={item.n} className="flex items-center gap-1">
                {index > 0 ? <span className="text-line" aria-hidden="true">·</span> : null}
                <Link
                  href={item.href}
                  aria-current={item.n === step ? "step" : undefined}
                  className={item.n === step ? "font-semibold text-ink" : "text-muted hover:text-ink"}
                >
                  {item.n} {item.label}
                </Link>
              </span>
            ))}
          </nav>
          <div className="text-right text-[12px] leading-[18px] text-muted">
            <p>법률 자문이 아닌 검토 보조</p>
            <p>AI 초안 — 사람 확인 전</p>
            <p>원문은 이 브라우저에만 있어요</p>
          </div>
        </div>
      </header>
      <p className="print-only mb-4 text-xs">법률 자문이 아닌 검토 보조 · AI 초안 — 사람 확인 전</p>
      <main className="screen-enter flex-1 py-4">{children}</main>
    </div>
  );
}

export function SignalMark({ color, label }: { color: Color; label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {color === "red" ? <span className="lamp-square" /> : null}
      {color === "yellow" ? <span className="lamp-tri" /> : null}
      {color === "green" ? <span className="lamp-dot" /> : null}
      {color === "review" ? <span className="lamp-dash" /> : null}
      {label ? <span>{label}</span> : null}
    </span>
  );
}
