import type { Purpose, ReviewBody, Role, ScreenReport } from "./types";

const DRAFT = "nda-signal:draft";
const SCREEN = "nda-signal:screen";
const CURRENT = "nda-signal:current";
const CACHE = "nda-signal:cache";
const PREFS = "nda-signal:prefs";
const LAST = "nda-signal:last";

export type Draft = {
  text: string;
  source: string;
  sampleId?: string;
  warnings: string[];
  confidentialityOnly?: boolean;
};

export type Prefs = { role?: Role; purpose?: Purpose };
export type LastSummary = {
  h: string;
  summary: ReviewBody["summary"];
  at: string;
  top: string[];
};

function readJson<T>(store: Storage, key: string): T | null {
  try {
    const raw = store.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft) {
  sessionStorage.setItem(DRAFT, JSON.stringify(draft));
}

export function readDraft(): Draft | null {
  if (typeof window === "undefined") return null;
  return readJson<Draft>(sessionStorage, DRAFT);
}

export function saveScreen(report: ScreenReport) {
  sessionStorage.setItem(SCREEN, JSON.stringify(report));
}

export function readScreen(): ScreenReport | null {
  if (typeof window === "undefined") return null;
  return readJson<ScreenReport>(sessionStorage, SCREEN);
}

export function saveCurrent(body: ReviewBody) {
  sessionStorage.setItem(CURRENT, JSON.stringify(body));
  const cache = readJson<Record<string, ReviewBody>>(sessionStorage, CACHE) ?? {};
  cache[body.reviewKey] = body;
  sessionStorage.setItem(CACHE, JSON.stringify(cache));
}

export function readCurrent(): ReviewBody | null {
  if (typeof window === "undefined") return null;
  return readJson<ReviewBody>(sessionStorage, CURRENT);
}

export function readCached(reviewKey: string): ReviewBody | null {
  const cache = readJson<Record<string, ReviewBody>>(sessionStorage, CACHE) ?? {};
  return cache[reviewKey] ?? null;
}

export function readPrefs(): Prefs {
  if (typeof window === "undefined") return {};
  return readJson<Prefs>(localStorage, PREFS) ?? {};
}

export function savePrefs(prefs: Prefs) {
  localStorage.setItem(PREFS, JSON.stringify(prefs));
}

export function readLast(): LastSummary | null {
  if (typeof window === "undefined") return null;
  return readJson<LastSummary>(localStorage, LAST);
}

export function saveLast(last: LastSummary) {
  localStorage.setItem(LAST, JSON.stringify(last));
}

function kstNow() {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
  return `${parts.replace(" ", "T")}+09:00`;
}

export function confirmMap(docHash: string): Record<string, string> {
  if (typeof window === "undefined") return {};
  return readJson<{ confirmed?: Record<string, string> }>(localStorage, `nda-signal:v1:${docHash}`)?.confirmed ?? {};
}

export function confirmClause(docHash: string, clauseId: string) {
  const confirmed = confirmMap(docHash);
  if (!confirmed[clauseId]) {
    confirmed[clauseId] = kstNow();
    localStorage.setItem(`nda-signal:v1:${docHash}`, JSON.stringify({ confirmed }));
  }
  return confirmMap(docHash);
}

export function undoClause(docHash: string, clauseId: string) {
  const confirmed = confirmMap(docHash);
  delete confirmed[clauseId];
  localStorage.setItem(`nda-signal:v1:${docHash}`, JSON.stringify({ confirmed }));
  return confirmMap(docHash);
}

export function clearRecords() {
  for (const store of [localStorage, sessionStorage]) {
    const keys: string[] = [];
    for (let index = 0; index < store.length; index += 1) {
      const key = store.key(index);
      if (key?.startsWith("nda-signal:")) keys.push(key);
    }
    keys.forEach((key) => store.removeItem(key));
  }
}
