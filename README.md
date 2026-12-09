# Hackathon Starter

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Prisma 7 (SQLite)

## 시작하기

```bash
npm install            # postinstall에서 prisma generate 자동 실행
cp .env.example .env   # 처음 한 번
npm run db:migrate     # 마이그레이션 적용 + dev.db 생성
npm run db:seed        # 샘플 데이터
npm run dev            # http://localhost:3000
```

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` / `start` | 프로덕션 빌드 / 실행 |
| `npm run lint` / `typecheck` | ESLint / tsc |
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
  lib/prisma.ts      # PrismaClient 싱글톤 (SQLite 어댑터)
  generated/prisma/  # 생성된 클라이언트 (gitignore)
```

## 참고

- **Cache Components가 켜져 있습니다** (`next.config.ts`). 페이지에서 DB를 읽는 컴포넌트는 `<Suspense>`로 감싸거나 `"use cache"`를 쓰세요. `src/app/page.tsx` 참고.
- **Postgres로 전환**: `schema.prisma`의 provider를 `postgresql`로, `@prisma/adapter-pg` 설치 후 `src/lib/prisma.ts`의 어댑터를 `PrismaPg`로 교체, `DATABASE_URL` 변경, 마이그레이션 폴더 삭제 후 `db:migrate`.
