import type { Color } from "../types";

export function levelFields(color: Color, suggestion: string, check = "") {
  const example = suggestion.replace(/\s+/g, " ").trim();
  const ask = check.replace(/\s+/g, " ").trim();
  const revision = !example || example === "No change suggested." ? "" : example;
  if (color === "red") return { suggestion: revision, check: "" };
  if (color === "yellow") return { suggestion: "", check: ask };
  return { suggestion: "", check: "" };
}
