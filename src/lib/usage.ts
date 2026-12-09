import { getPrisma, isDbConfigured } from "@/lib/prisma";

/** Usage facts for one call. Never pass contract text or file names here. */
export type UsageFacts = {
  kind: "screen" | "review";
  sample: boolean;
  chars?: number;
  verdict?: string;
  structure?: string;
  role?: string;
  purpose?: string;
  mode?: string;
  red?: number;
  yellow?: number;
  green?: number;
};

const ID = /^[A-Za-z0-9_-]{16,64}$/;

/** The visitor id the browser sends, or null when it is missing or malformed. */
export function visitorIdOf(request: Request): string | null {
  const id = request.headers.get("x-visitor-id");
  return id && ID.test(id) ? id : null;
}

function userAgentOf(request: Request) {
  return request.headers.get("user-agent")?.slice(0, 200) ?? null;
}

/** Records one call. Never throws: usage tracking must not break a review. */
export async function recordUsage(request: Request, facts: UsageFacts) {
  const visitorId = visitorIdOf(request);
  if (!visitorId || !isDbConfigured()) return;
  try {
    const prisma = getPrisma();
    const now = new Date();
    await prisma.visitor.upsert({
      where: { id: visitorId },
      create: {
        id: visitorId,
        userAgent: userAgentOf(request),
        screenCount: facts.kind === "screen" ? 1 : 0,
        reviewCount: facts.kind === "review" ? 1 : 0,
      },
      update: {
        lastSeenAt: now,
        userAgent: userAgentOf(request),
        ...(facts.kind === "screen" ? { screenCount: { increment: 1 } } : { reviewCount: { increment: 1 } }),
      },
    });
    await prisma.usageEvent.create({ data: { visitorId, ...facts } });
  } catch {
    console.info(JSON.stringify({ t: Date.now(), route: "usage", ok: false }));
  }
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

export function validEmail(value: string) {
  return value.length <= 254 && EMAIL.test(value);
}

/** Saves an opt-in email for the visitor. Returns false when the DB is off. */
export async function saveVisitorEmail(request: Request, visitorId: string, email: string) {
  if (!isDbConfigured()) return false;
  const now = new Date();
  await getPrisma().visitor.upsert({
    where: { id: visitorId },
    create: { id: visitorId, email, emailConsentAt: now, userAgent: userAgentOf(request) },
    update: { email, emailConsentAt: now, lastSeenAt: now },
  });
  return true;
}
