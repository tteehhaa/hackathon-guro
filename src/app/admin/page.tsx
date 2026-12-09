import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { adminConfigured, isAdmin } from "@/lib/admin";
import { getPrisma, isDbConfigured } from "@/lib/prisma";

export const metadata: Metadata = {
  title: "관리자",
  robots: { index: false, follow: false },
};

const KST = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
const when = (date: Date) => KST.format(date);

function device(ua: string | null) {
  if (!ua) return "-";
  const os = /iPhone|iPad/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "기타";
  const browser = /Edg\//.test(ua) ? "Edge" : /KAKAOTALK/i.test(ua) ? "카카오톡" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : /Firefox\//.test(ua) ? "Firefox" : "기타";
  return `${os} · ${browser}`;
}

const VERDICT: Record<string, string> = { nda: "NDA", not_nda: "NDA 아님", ambiguous: "불분명" };
const ROLE: Record<string, string> = { receiving: "받는 쪽", disclosing: "주는 쪽", mutual: "쌍방" };
const PURPOSE: Record<string, string> = { sign: "서명 전", amend: "수정 요청", report: "내부 보고" };

function Login({ error }: { error?: string }) {
  return (
    <form method="post" action="/api/admin/login" className="mx-auto mt-24 max-w-sm rounded-[14px] border border-line bg-surface p-6">
      <h1 className="text-lg font-bold">NDA 브리프 관리자</h1>
      <label className="mt-4 block text-sm">
        비밀번호
        <input type="password" name="password" required autoComplete="current-password" className="mt-1 w-full rounded-[8px] border border-line px-3 py-2" />
      </label>
      {error === "wrong" ? <p className="mt-2 text-sm text-sig-red">비밀번호가 맞지 않습니다.</p> : null}
      {error === "wait" ? <p className="mt-2 text-sm text-sig-red">잠시 후 다시 시도해 주십시오.</p> : null}
      <button type="submit" className="mt-4 w-full rounded-[8px] bg-accent px-4 py-2 text-sm font-semibold text-white">들어가기</button>
    </form>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-[12px] border border-line bg-surface p-4">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-bold">{value.toLocaleString("ko-KR")}</p>
    </div>
  );
}

function dayAgo() {
  return new Date(Date.now() - 24 * 60 * 60 * 1000);
}

async function Dashboard() {
  await connection();
  const prisma = getPrisma();
  const since = dayAgo();
  const [visitors, withEmail, screens, reviews, today, people, events] = await Promise.all([
    prisma.visitor.count(),
    prisma.visitor.count({ where: { email: { not: null } } }),
    prisma.usageEvent.count({ where: { kind: "screen" } }),
    prisma.usageEvent.count({ where: { kind: "review" } }),
    prisma.usageEvent.count({ where: { createdAt: { gte: since } } }),
    prisma.visitor.findMany({ orderBy: { lastSeenAt: "desc" }, take: 200 }),
    prisma.usageEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  const cell = "border-b border-line px-3 py-2 text-left align-top";
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <Stat label="방문 브라우저" value={visitors} />
        <Stat label="이메일 남긴 사람" value={withEmail} />
        <Stat label="1차 판단" value={screens} />
        <Stat label="검토" value={reviews} />
        <Stat label="최근 24시간 사용" value={today} />
      </div>

      <h2 className="mt-8 text-base font-bold">사용자 ({people.length})</h2>
      <div className="mt-2 overflow-x-auto rounded-[12px] border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className={cell}>이메일</th>
              <th className={cell}>처음 방문</th>
              <th className={cell}>마지막 사용</th>
              <th className={cell}>1차 판단</th>
              <th className={cell}>검토</th>
              <th className={cell}>기기</th>
            </tr>
          </thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id}>
                <td className={cell}>{p.email ?? <span className="text-muted">익명 {p.id.slice(0, 6)}</span>}</td>
                <td className={cell}>{when(p.firstSeenAt)}</td>
                <td className={cell}>{when(p.lastSeenAt)}</td>
                <td className={cell}>{p.screenCount}</td>
                <td className={cell}>{p.reviewCount}</td>
                <td className={cell}>{device(p.userAgent)}</td>
              </tr>
            ))}
            {people.length === 0 ? (
              <tr>
                <td className={cell} colSpan={6}>아직 기록이 없습니다.</td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <h2 className="mt-8 text-base font-bold">최근 사용 기록 ({events.length})</h2>
      <div className="mt-2 overflow-x-auto rounded-[12px] border border-line bg-surface">
        <table className="w-full text-sm">
          <thead className="text-xs text-muted">
            <tr>
              <th className={cell}>시각</th>
              <th className={cell}>사용자</th>
              <th className={cell}>단계</th>
              <th className={cell}>문서</th>
              <th className={cell}>결과</th>
              <th className={cell}>설정</th>
              <th className={cell}>글자 수</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => {
              const person = people.find((p) => p.id === e.visitorId);
              return (
                <tr key={e.id}>
                  <td className={cell}>{when(e.createdAt)}</td>
                  <td className={cell}>{person?.email ?? <span className="text-muted">익명 {e.visitorId.slice(0, 6)}</span>}</td>
                  <td className={cell}>{e.kind === "screen" ? "1차 판단" : "검토"}</td>
                  <td className={cell}>{e.sample ? "샘플" : "직접 올림"}</td>
                  <td className={cell}>
                    {e.kind === "screen"
                      ? `${VERDICT[e.verdict ?? ""] ?? "-"}${e.structure && e.structure !== "unknown" ? ` · ${e.structure === "mutual" ? "Mutual" : "Unilateral"}` : ""}`
                      : `위험 ${e.red ?? 0} · 주의 ${e.yellow ?? 0} · 양호 ${e.green ?? 0}`}
                  </td>
                  <td className={cell}>{e.kind === "review" ? `${ROLE[e.role ?? ""] ?? "-"} · ${PURPOSE[e.purpose ?? ""] ?? "-"} · ${e.mode ?? "-"}` : "-"}</td>
                  <td className={cell}>{e.chars?.toLocaleString("ko-KR") ?? "-"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-xs text-muted">계약서 원문과 파일명은 저장하지 않습니다. 이메일은 사용자가 동의하고 직접 남긴 경우에만 보입니다.</p>
    </>
  );
}

async function AdminBody({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  await connection();
  if (!adminConfigured()) {
    return <p className="mx-auto mt-24 max-w-md text-center text-sm">관리자 비밀번호(ADMIN_PASSWORD)가 설정되지 않았습니다.</p>;
  }
  if (!(await isAdmin())) {
    const { e } = await searchParams;
    return <Login error={e} />;
  }
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">NDA 브리프 관리자</h1>
        <form method="post" action="/api/admin/logout">
          <button type="submit" className="text-sm underline">나가기</button>
        </form>
      </div>
      <section className="mt-6 rounded-[14px] border border-line bg-surface p-4" aria-label="AI 검증 테스트">
        <h2 className="text-sm font-semibold">AI 검증 테스트</h2>
        <p className="mt-1 text-xs text-muted">가상 샘플 NDA로 규칙 탐지 + AI 문맥 분석을 실제 호출합니다(받는 쪽·주는 쪽 각각). Gemini 입력, 원본 응답, 검증 결과, 최종 결과, 규칙 전용 결과를 JSON 파일로 내려받습니다. 저장하지 않습니다. 1~2분 걸릴 수 있습니다.</p>
        <form method="post" action="/api/admin/ai-test" className="mt-3 flex flex-wrap items-center gap-2">
          <select name="sample" defaultValue="toxic" className="rounded-[8px] border border-line px-2 py-1 text-sm" aria-label="샘플">
            <option value="toxic">불리한 조항이 많은 NDA (가상)</option>
            <option value="fair">균형 잡힌 NDA (가상)</option>
          </select>
          <button type="submit" className="rounded-[8px] bg-accent px-3 py-1.5 text-sm font-semibold text-white">AI 테스트 실행 · JSON 받기</button>
        </form>
      </section>
      <div className="mt-6">
        {isDbConfigured() ? <Dashboard /> : <p className="text-sm">데이터베이스가 연결되지 않았습니다.</p>}
      </div>
    </div>
  );
}

export default function AdminPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  return (
    <main className="min-h-screen bg-bg">
      <Suspense fallback={<p className="mt-24 text-center text-sm text-muted">불러오는 중</p>}>
        <AdminBody searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
