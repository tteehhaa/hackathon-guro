"use client";

const KEY = "nda-brief:visitor";

/** A random id for this browser, kept in localStorage. It carries no personal data. */
export function visitorId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && /^[A-Za-z0-9_-]{16,64}$/.test(saved)) return saved;
    const id = crypto.randomUUID().replaceAll("-", "");
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return "";
  }
}

/** Headers that tag a call with this browser's visitor id. */
export function visitorHeaders(): Record<string, string> {
  const id = visitorId();
  return id ? { "x-visitor-id": id } : {};
}
