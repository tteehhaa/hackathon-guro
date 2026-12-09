# Hackathon Starter

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Prisma 7 (PostgreSQL)

## 시작하기

```bash
npm install            # postinstall에서 prisma generate 자동 실행
npm run db:local -- -d # 로컬 Postgres 실행 (prisma dev, Docker 불필요) → 출력된 URL 확인
cp .env.example .env   # 처음 한 번, DATABASE_URL을 위 URL로
npm run db:migrate     # 마이그레이션 적용
npm run db:seed        # 샘플 데이터
npm run dev            # http://localhost:3000
```

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` / `start` | 프로덕션 빌드 / 실행 |
| `npm run lint` / `typecheck` | ESLint / tsc |
| `npm run db:local` | 로컬 Postgres 서버 실행 (`-- -d` 백그라운드) |
| `npm run db:migrate` | 스키마 변경 → 마이그레이션 생성·적용 (`-- --name xxx`) |
| `npm run db:push` | 마이그레이션 없이 스키마 바로 반영 (빠른 프로토타이핑) |
| `npm run db:seed` | `prisma/seed.ts` 실행 |
| `npm run db:studio` | Prisma Studio (DB GUI) |
| `npm run db:reset` | DB 초기화 후 마이그레이션 + 시드 |

> Prisma 7은 `migrate dev` 후 클라이언트를 자동 생성하지 않습니다. 스키마를 바꾼 뒤 타입이 안 맞으면 `npx prisma generate`.

## 구조

```
prisma/
  schema.prisma      # 모델 정의 (User, Post 예시)
  migrations/        # 마이그레이션 SQL
  seed.ts            # 시드 데이터
prisma.config.ts     # Prisma 설정 (DATABASE_URL, seed 명령)
src/
  app/
    page.tsx         # 예시: Suspense 안에서 DB 조회 + Server Action
    api/users/       # 예시: REST API (GET, POST)
  lib/prisma.ts      # PrismaClient 싱글톤 (pg 어댑터)
  generated/prisma/  # 생성된 클라이언트 (gitignore)
```

## 참고

- **Cache Components가 켜져 있습니다** (`next.config.ts`). 페이지에서 DB를 읽는 컴포넌트는 `<Suspense>`로 감싸거나 `"use cache"`를 쓰세요. `src/app/page.tsx` 참고.

## Vercel 배포

**DB 없이도 배포됩니다.** `DATABASE_URL`이 없으면 마이그레이션을 건너뛰고, 홈 화면은 "Database not connected" 안내를, `/api/users`는 503을 반환합니다. DB를 붙일 때:


1. Vercel 프로젝트 → **Storage** → Postgres 추가 (Neon 또는 Prisma Postgres) → 프로젝트에 연결. `DATABASE_URL`이 자동으로 설정됩니다.
   - 다른 Postgres(Supabase 등)를 쓰면 **Settings → Environment Variables**에 `DATABASE_URL`을 직접 추가.
2. 재배포. Vercel은 `vercel-build` 스크립트(`prisma generate && prisma migrate deploy && next build`)를 실행하므로 마이그레이션이 배포 때마다 자동 적용됩니다.
3. 시드가 필요하면 로컬에서 한 번: `DATABASE_URL="<운영 URL>" npm run db:seed`

> SQLite 파일 DB는 Vercel에서 쓸 수 없습니다 (서버리스 파일시스템은 읽기 전용이고 매번 초기화됨).
