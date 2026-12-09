/** Hand-drawn SVG illustrations and icons. Decorative only (aria-hidden). */

export function DocScanArt({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 150" className={className} aria-hidden="true">
      <rect x="62" y="18" width="84" height="108" rx="8" fill="var(--accent)" opacity="0.18" />
      <rect x="50" y="26" width="84" height="108" rx="8" fill="#fff" stroke="var(--accent)" strokeOpacity="0.35" />
      <path d="M114 26v18h20" fill="none" stroke="var(--accent)" strokeOpacity="0.35" />
      <rect x="64" y="52" width="54" height="6" rx="3" fill="var(--sig-red-line)" opacity="0.55" />
      <rect x="64" y="66" width="44" height="6" rx="3" fill="var(--line)" />
      <rect x="64" y="80" width="54" height="6" rx="3" fill="var(--sig-yellow-line)" opacity="0.5" />
      <rect x="64" y="94" width="38" height="6" rx="3" fill="var(--line)" />
      <rect x="64" y="108" width="50" height="6" rx="3" fill="var(--sig-green-line)" opacity="0.5" />
      <rect className="scan-bar" x="44" y="40" width="96" height="3" rx="1.5" fill="var(--accent)" opacity="0.7" />
      <circle cx="150" cy="104" r="20" fill="#fff" stroke="var(--accent)" strokeWidth="4" />
      <path d="M164 118l14 14" stroke="var(--accent)" strokeWidth="6" strokeLinecap="round" />
      <rect x="38" y="138" width="124" height="4" rx="2" fill="var(--accent)" opacity="0.25" />
    </svg>
  );
}

export function SampleIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden="true">
      <rect x="8" y="4" width="22" height="30" rx="4" fill="#fff" opacity="0.95" />
      <rect x="12" y="11" width="14" height="3" rx="1.5" fill="var(--sig-red-line)" />
      <rect x="12" y="17" width="10" height="3" rx="1.5" fill="var(--sig-yellow-line)" />
      <rect x="12" y="23" width="12" height="3" rx="1.5" fill="var(--sig-green-line)" />
      <circle cx="31" cy="31" r="7" fill="#fff" />
      <path d="M28 31l2.2 2.2L34 29" stroke="var(--accent)" strokeWidth="2" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function UploadIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden="true">
      <rect x="4" y="8" width="32" height="26" rx="6" fill="var(--accent)" opacity="0.12" />
      <path d="M20 27V13m0 0l-6 6m6-6l6 6" stroke="var(--accent)" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="12" y="29" width="16" height="2.5" rx="1.25" fill="var(--accent)" opacity="0.5" />
    </svg>
  );
}

export function PasteIcon() {
  return (
    <svg viewBox="0 0 40 40" className="h-9 w-9" aria-hidden="true">
      <rect x="8" y="7" width="24" height="28" rx="5" fill="var(--accent)" opacity="0.12" />
      <rect x="14" y="4" width="12" height="6" rx="2" fill="var(--accent)" opacity="0.45" />
      <rect x="13" y="16" width="14" height="2.5" rx="1.25" fill="var(--accent)" opacity="0.6" />
      <rect x="13" y="21" width="10" height="2.5" rx="1.25" fill="var(--accent)" opacity="0.4" />
      <rect x="13" y="26" width="12" height="2.5" rx="1.25" fill="var(--accent)" opacity="0.4" />
    </svg>
  );
}

export function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z" fill="var(--accent)" opacity="0.15" stroke="var(--accent)" strokeWidth="1.5" />
      <path d="M9 12l2 2 4-4" stroke="var(--accent)" strokeWidth="1.8" fill="none" strokeLinecap="round" />
    </svg>
  );
}

/** NDA Brief mark: an otter face with a confirmed check. Same drawing as app/icon.svg. */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1d4ed8" />
          <stop offset="1" stopColor="#4f86ff" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#logo-g)" />
      <circle cx="5.6" cy="13.2" r="2.3" fill="#7a4e2f" />
      <circle cx="26.4" cy="13.2" r="2.3" fill="#7a4e2f" />
      <ellipse cx="16" cy="17.2" rx="11.2" ry="9.4" fill="#8a5a38" />
      <ellipse cx="16" cy="21" rx="8.6" ry="5.6" fill="#ecd2b4" />
      <ellipse cx="16" cy="13" rx="5.5" ry="2.6" fill="#a87550" opacity=".7" />
      <circle cx="11.3" cy="16" r="1.35" fill="#24160b" />
      <circle cx="20.7" cy="16" r="1.35" fill="#24160b" />
      <circle cx="11.7" cy="15.6" r=".45" fill="#fff" />
      <circle cx="21.1" cy="15.6" r=".45" fill="#fff" />
      <ellipse cx="13.6" cy="21.3" rx="2.6" ry="2" fill="#f6e2cb" />
      <ellipse cx="18.4" cy="21.3" rx="2.6" ry="2" fill="#f6e2cb" />
      <path d="M14.3 18.6h3.4a.9.9 0 0 1 .6 1.5l-1.7 1.4a.9.9 0 0 1-1.2 0l-1.7-1.4a.9.9 0 0 1 .6-1.5z" fill="#24160b" />
      <g fill="#5b3a22">
        <circle cx="12.6" cy="21.6" r=".35" />
        <circle cx="13.8" cy="22.3" r=".35" />
        <circle cx="19.4" cy="21.6" r=".35" />
        <circle cx="18.2" cy="22.3" r=".35" />
      </g>
      <path d="M9.6 21.2l-3.4-.6M9.7 22.6l-3.2.5M22.4 21.2l3.4-.6M22.3 22.6l3.2.5" stroke="#f6e2cb" strokeWidth=".55" strokeLinecap="round" />
      <circle cx="26" cy="26" r="4.4" fill="#0f1218" stroke="#fff" strokeWidth="1.1" />
      <path d="M24.1 26.1l1.3 1.3 2.5-2.6" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
