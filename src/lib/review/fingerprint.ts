import { createHash } from "node:crypto";
import { normalizeText } from "./normalize";
import { PROMPT_VERSION, type Role } from "../types";

export { normalizeText };

export function docHash(text: string): string {
  return createHash("sha256").update(normalizeText(text), "utf8").digest("hex").slice(0, 16);
}

export function reviewKey(hash: string, role: Role, promptVersion = PROMPT_VERSION, model = "mock"): string {
  return `${hash}:${role}:${promptVersion}:${model}`;
}
