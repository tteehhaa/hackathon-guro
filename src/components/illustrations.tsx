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

/** The NDA Brief otter, floating on its back with a checked brief. Same drawing as the share image. */
export function OtterArt({ className = "h-24 w-36" }: { className?: string }) {
  const BR = "#7a4e2f";
  const BR2 = "#94633f";
  const DARK = "#3a2414";
  return (
    <svg viewBox="80 160 820 410" className={className} aria-hidden="true">
      <ellipse cx="460" cy="515" rx="370" ry="45" fill="#78b4ff" opacity=".28" />
      <path d="M150 500 Q240 490 330 500 M560 505 Q670 495 780 505 M330 535 Q465 525 600 535" stroke="#5a96f5" strokeOpacity=".6" strokeWidth="7" fill="none" strokeLinecap="round" />
      <polygon points="640,420 860,360 870,385 660,470" fill={BR} />
      <ellipse cx="857" cy="372" rx="28" ry="23" fill={BR} />
      <ellipse cx="475" cy="400" rx="245" ry="100" fill={BR} />
      <ellipse cx="495" cy="405" rx="195" ry="75" fill="#c39066" />
      <ellipse cx="680" cy="330" rx="40" ry="30" fill={BR} />
      <ellipse cx="677" cy="305" rx="22" ry="15" fill={DARK} />
      <ellipse cx="595" cy="312" rx="35" ry="28" fill={BR} />
      <ellipse cx="592" cy="288" rx="22" ry="14" fill={DARK} />
      <circle cx="150" cy="200" r="25" fill={BR2} />
      <circle cx="152" cy="202" r="12.5" fill={DARK} />
      <circle cx="330" cy="200" r="25" fill={BR2} />
      <circle cx="330" cy="202" r="12.5" fill={DARK} />
      <ellipse cx="245" cy="310" rx="125" ry="120" fill={BR2} />
      <ellipse cx="247" cy="340" rx="88" ry="80" fill="#ecd2b4" />
      <ellipse cx="200" cy="278" rx="15" ry="16.5" fill={DARK} />
      <ellipse cx="295" cy="278" rx="15" ry="16.5" fill={DARK} />
      <circle cx="198" cy="273" r="5" fill="#fff" />
      <circle cx="293" cy="273" r="5" fill="#fff" />
      <rect x="225" y="300" width="50" height="30" rx="14" fill={DARK} />
      <path d="M250 330v15m0 0l-15 12-13-7m28-5l15 12 13-7" stroke={DARK} strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="182" cy="332" rx="17" ry="12" fill="#f09690" opacity=".45" />
      <ellipse cx="318" cy="332" rx="17" ry="12" fill="#f09690" opacity=".45" />
      <path d="M195 332l-55-6M195 345l-55 4M305 332l55-6M305 345l55 4" stroke="#5a3c28" strokeOpacity=".7" strokeWidth="3" strokeLinecap="round" />
      <rect x="372" y="250" width="148" height="170" rx="14" fill="#fff" stroke="#c9d6f5" strokeWidth="3" />
      <polygon points="480,250 520,290 480,290" fill="#cddbff" />
      <rect x="398" y="318" width="82" height="14" rx="7" fill="#2459f5" />
      <rect x="398" y="348" width="57" height="14" rx="7" fill="#a7bdfb" />
      <circle cx="500" cy="398" r="30" fill="#0f1218" />
      <path d="M484 398l12 12 20-22" stroke="#fff" strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="372" cy="375" rx="27" ry="25" fill={BR2} />
      <ellipse cx="525" cy="357" rx="30" ry="27" fill={BR2} />
      <circle cx="357" cy="367" r="5" fill={DARK} />
      <circle cx="371" cy="361" r="5" fill={DARK} />
      <circle cx="385" cy="367" r="5" fill={DARK} />
    </svg>
  );
}
