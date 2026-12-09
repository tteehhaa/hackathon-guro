import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin";
import { runAiTest } from "@/lib/review/ai-test";
import { isSampleId } from "@/lib/samples";
import { clientIp, rateLimit } from "@/lib/review/ratelimit";

export const maxDuration = 300;

/** Admin-only real AI verification on a fictional sample. Nothing is stored; the trace is returned as a download. */
export async function POST(request: Request) {
  if (!(await isAdmin())) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const limit = rateLimit(clientIp(request), "admin-ai-test", 6);
  if (!limit.ok) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const form = await request.formData().catch(() => null);
  const raw = String(form?.get("sample") ?? "toxic");
  const sample = isSampleId(raw) ? raw : "toxic";
  const report = await runAiTest(sample);
  const stamp = report.started_at.replace(/[:.]/g, "-");
  return new NextResponse(JSON.stringify(report, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="ai-test-${sample}-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
}
