import { apiError, json } from "@/lib/http";
import { isSampleId, readSample } from "@/lib/samples";
import { DISCLAIMER } from "@/lib/types";

export function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!isSampleId(id)) return apiError(404, "not_found", "샘플을 찾을 수 없습니다.");
  return json({ id, text: readSample(id), disclaimer: DISCLAIMER });
}
