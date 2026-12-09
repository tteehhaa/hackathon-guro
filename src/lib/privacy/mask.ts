import { sha256Hex } from "../sha256";

const COMPANY =
  /\b([A-Z][\p{L}0-9&.'’-]*(?:\s+[A-Z][\p{L}0-9&.'’-]*){0,6})\s+(Ltd\.|Limited|Inc\.|LLC|Co\.|Corp\.|GmbH)(?=\W|$)/gu;
const KO_COMPANY = /주식회사\s*[가-힣A-Za-z0-9]{2,40}/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?:\+82[-\s.]?)?0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}|\b\d{3}[-.\s]\d{3,4}[-.\s]\d{4}\b/g;
const SIGNATURE = /(^|\n)((?:Name|By)\s*:\s*)([A-Z][A-Za-z .'-]{2,80})/g;

export type Mask = {
  text: string;
  restore: (value: string) => string;
};

function placeholder(kind: string, value: string) {
  const norm = value.normalize("NFC").replace(/\s+/g, " ").trim();
  return `[${kind}${sha256Hex(norm).slice(0, 8)}]`;
}

export function maskText(input: string): Mask {
  const pairs: { token: string; value: string }[] = [];
  const take = (value: string, kind: string) => {
    const existing = pairs.find((pair) => pair.value === value);
    if (existing) return existing.token;
    const token = placeholder(kind, value);
    pairs.push({ token, value });
    return token;
  };
  let text = input.replace(COMPANY, (full) => take(full, "당사자"));
  text = text.replace(KO_COMPANY, (full) => take(full, "당사자"));
  text = text.replace(EMAIL, (full) => take(full, "이메일"));
  text = text.replace(PHONE, (full) => take(full, "전화"));
  text = text.replace(SIGNATURE, (_full, lead: string, label: string, name: string) => `${lead}${label}${take(name.trim(), "이름")}`);
  const restore = (value: string) => {
    let out = value;
    const ordered = [...pairs].sort((a, b) => b.token.length - a.token.length);
    for (const pair of ordered) out = out.split(pair.token).join(pair.value);
    return out;
  };
  return { text, restore };
}
