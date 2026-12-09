import { connection } from "next/server";
import { adminConfigured } from "@/lib/admin";
import { llmConfig } from "@/lib/config";
import { json } from "@/lib/http";
import { pingGemini } from "@/lib/review/llm";

export const maxDuration = 60;

export async function GET(request: Request) {
  await connection();
  const config = llmConfig();
  const ping = new URL(request.url).searchParams.get("ping") === "1";
  const body: { ok: true; provider: string; model: string; keyPresent: boolean; adminPasswordSet: boolean; geminiStatus?: number } = {
    ok: true,
    provider: config.provider,
    model: config.model,
    keyPresent: Boolean(config.key),
    adminPasswordSet: adminConfigured(),
  };
  if (ping) body.geminiStatus = config.live ? await pingGemini(8000) : 0;
  return json(body);
}
