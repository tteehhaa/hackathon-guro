import { sha256Hex } from "../sha256";
import { PROMPT_VERSION, RULES_VERSION, type Purpose, type Role } from "../types";
import { normalizeText } from "./normalize";

export function resultCacheKey(text: string, role: Role, purpose: Purpose, clauseOnly = false): string {
  return sha256Hex([normalizeText(text), role, purpose, PROMPT_VERSION, RULES_VERSION, clauseOnly ? "clause" : "full"].join("\n"));
}
