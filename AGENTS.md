<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules (NDA Brief)

- 실제 계약서·개인정보를 넣지 않는다. 샘플·테스트·문서는 가상 문서만 쓴다.
- 원문·업로드 파일을 저장하지 않는다(no-store). 서버 저장소·DB·로그에 본문과 파일명을 남기지 않는다.
- 사용자 정보는 동의한 이메일(선택)과 사용 횟수·결과 숫자만 저장한다(`Visitor`, `UsageEvent`). 관리자 화면 `/admin`은 `ADMIN_PASSWORD`로 보호한다.
- 키는 환경 변수로만 읽는다(서버 코드에서만, `NEXT_PUBLIC_` 금지). 코드·문서·로그에 붙여 넣지 않고 `.env`를 열지 않는다.
- 새 npm 패키지는 물어보지 않고 추가하지 않는다. Gemini는 SDK 없이 `fetch`로 호출한다.
- UI에 이모지를 쓰지 않는다(신호등은 색 + 글자 + 모양).
- 두 라벨을 항상 보여 준다: "법률 자문이 아닌 검토 보조", "AI 초안 — 사람 확인 전".
- 화면은 3개 이하, 쓰기 동작은 1개("사람 확인함")다.
- 공개 문구(UI·README·문서)에 '출신', '무역 사기' 단어를 쓰지 않는다.
- 내부 검토 기준 문서(플레이북)는 비공개이며 저장소에 넣지 않는다. 규칙과 프롬프트는 일반 NDA 원칙으로 새로 쓴다.
- 설계는 `docs/`를 따른다: `docs/service-plan.md`, `docs/backend-design.md`, `docs/prd.md`, 요구 요약은 `spec.md`.
