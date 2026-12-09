import { NextResponse } from "next/server";
import { getPrisma, isDbConfigured } from "@/lib/prisma";

const dbNotConfigured = () =>
  NextResponse.json({ error: "Database not configured (DATABASE_URL missing)" }, { status: 503 });

export async function GET() {
  if (!isDbConfigured()) return dbNotConfigured();
  const users = await getPrisma().user.findMany({ orderBy: { createdAt: "desc" } });
  return NextResponse.json(users);
}

export async function POST(request: Request) {
  if (!isDbConfigured()) return dbNotConfigured();
  const body = (await request.json()) as { email?: string; name?: string };
  if (!body.email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }
  const user = await getPrisma().user.create({ data: { email: body.email, name: body.name } });
  return NextResponse.json(user, { status: 201 });
}
