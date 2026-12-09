const COMPANY =
  /\b([A-Z][\p{L}0-9&.'’-]*(?:\s+[A-Z][\p{L}0-9&.'’-]*){0,6})\s+(Ltd\.|Limited|Inc\.|LLC|Co\.|Corp\.|GmbH)\b/gu;
const KO_COMPANY = /주식회사\s*[가-힣A-Za-z0-9]{2,40}/g;
const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?:\+82[-\s.]?)?0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}|\b\d{3}[-.\s]\d{3,4}[-.\s]\d{4}\b/g;
const SIGNATURE = /(^|\n)((?:Name|By)\s*:\s*)([A-Z][A-Za-z .'-]{2,80})/g;

const PARTY = "ABCDE";

export type Mask = {
  text: string;
  restore: (value: string) => string;
};

export function maskText(input: string): Mask {
  const pairs: { token: string; value: string }[] = [];
  let companyN = 0;
  let emailN = 0;
  let phoneN = 0;
  let nameN = 0;
  const take = (value: string, token: string) => {
    const existing = pairs.find((pair) => pair.value === value);
    if (existing) return existing.token;
    pairs.push({ token, value });
    return token;
  };
  let text = input.replace(COMPANY, (full) => {
    companyN += 1;
    return take(full, `[당사자${PARTY[companyN - 1] ?? companyN}]`);
  });
  text = text.replace(KO_COMPANY, (full) => {
    companyN += 1;
    return take(full, `[당사자${PARTY[companyN - 1] ?? companyN}]`);
  });
  text = text.replace(EMAIL, (full) => {
    emailN += 1;
    return take(full, `[이메일${emailN}]`);
  });
  text = text.replace(PHONE, (full) => {
    phoneN += 1;
    return take(full, `[전화${phoneN}]`);
  });
  text = text.replace(SIGNATURE, (_full, lead: string, label: string, name: string) => {
    nameN += 1;
    const token = take(name.trim(), `[이름${nameN}]`);
    return `${lead}${label}${token}`;
  });
  const restore = (value: string) => {
    let out = value;
    const ordered = [...pairs].sort((a, b) => b.token.length - a.token.length);
    for (const pair of ordered) out = out.split(pair.token).join(pair.value);
    return out;
  };
  return { text, restore };
}
