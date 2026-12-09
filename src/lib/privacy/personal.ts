const EMAIL = /[A-Za-z0-9._%+-]+@(?!example\.(?:com|org|net)\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/i;
const RRN = /\b\d{6}-[1-4]\d{6}\b/;
const PHONE = /(?:\+82[-\s.]?)?0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}|\b\d{3}[-.\s]\d{3,4}[-.\s]\d{4}\b/;

export function findPersonalInfo(text: string): "email" | "phone" | "rrn" | null {
  if (RRN.test(text)) return "rrn";
  if (EMAIL.test(text)) return "email";
  if (PHONE.test(text)) return "phone";
  return null;
}
