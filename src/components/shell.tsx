"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import type { Color } from "@/lib/types";

/** `step` is kept for callers; the header no longer shows step links. */
export function Shell({ wide, children }: { step: 1 | 2 | 3; wide?: boolean; children: ReactNode }) {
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
            NDA Brief
          </Link>
          <div className="text-right text-[12px] leading-[18px] text-muted">
            <p>법률 자문이 아닌 검토 보조</p>
          </div>
        </div>
      </header>
      <p className="print-only mb-4 text-xs">법률 자문이 아닌 검토 보조</p>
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
