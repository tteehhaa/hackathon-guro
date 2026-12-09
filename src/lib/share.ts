import { ROLE_LABEL, type Color, type Purpose, type ReviewBody, type Role, type ScreenReport, type Summary } from "./types";

export type SharePayload = {
  v: 1;
  h: string;
  verdict: string;
  structure: string;
  role: Role;
  purpose: Purpose;
  summary: Summary;
  top: { issue: string; color: Color }[];
  missing: string[];
  rules: string;
  prompt: string;
  clauseOnly?: boolean;
  saved?: number;
};

function bytesToB64url(bytes: Uint8Array) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 1) binary += String.fromCharCode(bytes[index] ?? 0);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64urlToBytes(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

export async function encodeShare(payload: SharePayload): Promise<{ token: string; compressed: boolean }> {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  if (typeof CompressionStream !== "undefined") {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"));
    const packed = new Uint8Array(await new Response(stream).arrayBuffer());
    return { token: `v1c.${bytesToB64url(packed)}`, compressed: true };
  }
  return { token: `v1r.${bytesToB64url(bytes)}`, compressed: false };
}

export async function decodeShare(token: string): Promise<SharePayload | null> {
  try {
    const dot = token.indexOf(".");
    if (dot < 0) return null;
    const kind = token.slice(0, dot);
    const data = token.slice(dot + 1);
    const bytes = b64urlToBytes(data);
    let json = "";
    if (kind === "v1c" && typeof DecompressionStream !== "undefined") {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      json = await new Response(stream).text();
    } else if (kind === "v1r") {
      json = new TextDecoder().decode(bytes);
    } else return null;
    const parsed = JSON.parse(json) as SharePayload;
    if (parsed?.v !== 1 || !parsed.summary) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function summaryText(input: {
  role: Role;
  summary: Summary;
  top: string[];
  missing: string[];
}) {
  const top = input.top.length ? input.top.join(", ") : "없음";
  const missing = input.missing.length ? input.missing.join(", ") : "없음";
  return `NDA 신호등 (가상) · ${ROLE_LABEL[input.role]} 기준 · 고위험 ${input.summary.red} · 주의 ${input.summary.yellow} · 양호 ${input.summary.green} · 판단 보류 ${input.summary.review} / 핵심: ${top} / 빠진 조항: ${missing} / 법률 자문이 아닌 검토 보조`;
}

export function shareFromReview(body: ReviewBody, screen: ScreenReport | null, purpose: Purpose): SharePayload {
  const ranked = [...body.findings].sort((a, b) => colorRank(a.color) - colorRank(b.color));
  const notable = ranked.filter((finding) => finding.color === "red" || finding.color === "yellow");
  const topSource = (notable.length ? notable : ranked).slice(0, 3);
  return {
    v: 1,
    h: body.docHash.slice(0, 8),
    verdict: screen?.isNda.verdict ?? "nda",
    structure: screen?.partyStructure ?? "unknown",
    role: body.role,
    purpose,
    summary: body.summary,
    top: topSource.map((finding) => ({ issue: finding.issue, color: finding.color })),
    missing: (screen?.missing ?? []).map((item) => item.label),
    rules: body.rulesVersion,
    prompt: body.promptVersion,
    clauseOnly: body.confidentialityOnly,
    saved: body.findings.length,
  };
}

function colorRank(color: Color) {
  if (color === "red") return 0;
  if (color === "yellow") return 1;
  if (color === "review") return 2;
  return 3;
}
