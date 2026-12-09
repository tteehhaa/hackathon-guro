import { readFileSync } from "node:fs";
import { join } from "node:path";
import { docHash } from "./review/fingerprint";
import type { SampleId } from "./types";

export function isSampleId(value: string | undefined): value is SampleId {
  return value === "fair" || value === "toxic" || value === "sales" || value === "msa";
}

export function readSample(id: SampleId): string {
  const root = join(process.cwd(), "data", "samples");
  if (id === "fair") return readFileSync(join(root, "nda-fair.md"), "utf8");
  if (id === "toxic") return readFileSync(join(root, "nda-toxic.md"), "utf8");
  if (id === "sales") return readFileSync(join(root, "not-nda-sales.md"), "utf8");
  return readFileSync(join(root, "msa-with-confidentiality.md"), "utf8");
}

export function isExactSample(id: string | undefined, text: string): id is SampleId {
  if (!isSampleId(id)) return false;
  return docHash(readSample(id)) === docHash(text);
}
