# 2000플랜 AI 자동채점 시스템

> **2026-12-08 visualacademy 저장소로 옮겨옴** (원래 `~/Desktop/2000planworksheet`).
> - 채점 서버 배포는 그대로 따로 한다: `cd worksheet-grader/workers && npm install && npm run deploy` (오토사장반은 `autoceo/workers`). Next.js 빌드·Vercel 배포와는 무관 (tsconfig·eslint 에서 제외).
> - 비밀값은 `workers/.dev.vars`·`workers/.cf-token` 에 두고 커밋하지 않는다 (각 `.gitignore`). 운영 값은 Cloudflare 시크릿에 있다.
> - 위젯(`frontend/`, `autoceo/frontend/`)을 고치면 저장소 루트에서 `node scripts/sync-worksheet-widgets.mjs` → `public/worksheets/` 갱신.

수강생이 아임웹 코드위젯에서 워크시트를 제출하면 → Cloudflare Workers가 받아 → Supabase에 저장하고 → Claude API로 **풀버전 채점**(이천 벤치마크 비교·7유형 진단·문항별 첨삭·유경 피드백·추천 강의·이번 주 미션)한 뒤 → Resend로 결과 이메일을 보내는 시스템.

> 제품 디자인 기준: `2000plan-result-email-final.html` (첨부 이메일)
> 마스터 플랜: `~/.claude/plans/foamy-sprouting-bumblebee.md`

## 📂 폴더 구조

```
2000planworksheet/
├── docs/                       # 📋 PRD + 탭별 할일 (00~05) ← 여기부터 읽으세요
├── templates/                  # ✍️ 유경팀 콘텐츠 입력 템플릿 (구글시트용 CSV 6개)
├── supabase/schema.sql         # 🗄️ 8개 표 생성 SQL
├── seeds/seed_part1_sample.sql # 🌱 파트1-1강 풀버전 테스트 시드
├── workers/                    # 🛠️ Cloudflare Workers 백엔드 (TypeScript + Hono)
│   └── src/
│       ├── index.ts            # Hono 앱 / CORS / 라우팅
│       ├── routes/{verify,submit}.ts
│       └── lib/{types,supabase,claude,email,resend}.ts
└── frontend/widget.html        # 📱 아임웹 코드위젯 (PART/LECTURE만 수정)
```

## 🚀 시작하기 (역할 분담)

| 트랙 | 담당 | 보는 문서 |
|------|------|-----------|
| 기술 세팅 | 클로드 | `docs/01-기술개발.md` |
| 가입·키·운영 | 성연 | `docs/03-운영세팅.md` |
| 콘텐츠 입력 | 유경팀 | `docs/02-콘텐츠.md` + `templates/` |

**순서:** ① 성연이 `docs/05-결정대기.md` 4건 답 + 키 4종 발급 → ② 유경팀이 `templates/` 채움 → ③ 클로드가 파트1 1강 끝까지 동작.

## 🗄️ Supabase (8표)

`supabase/schema.sql` 실행 → 핵심 4표(`users`·`groups`·`worksheets`·`submissions`) + 참조 4표(`benchmarks`·`types`·`personas`·`lectures`). 테스트는 `seeds/seed_part1_sample.sql`.

## 🛠️ Workers 배포

```bash
cd workers
npm install
npx wrangler secret put SUPABASE_URL        # 이하 5개 키
npx wrangler secret put SUPABASE_SERVICE_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put FROM_EMAIL
npm run dev      # 로컬 테스트
npm run deploy   # 배포
```

로컬은 `.dev.vars`(`.dev.vars.example` 복사)에 키를 넣으면 됨.

## 🔌 엔드포인트

- `POST /verify {email, part, lecture}` → 결제자·만료·횟수 체크 + 문항 내려주기
- `POST /submit {email, part, lecture, answers}` → pending 저장 → 즉시 "접수완료" → `waitUntil`로 참조데이터 수집 → Claude 풀버전 채점(캐싱 1블록) → DB 저장 → 이메일 발송(+단체 원장 사본)

## 💡 핵심 설계

- **캐싱:** system_prompt+대본+벤치마크+7유형+인물+카탈로그를 `cache_control` 한 블록으로 → 90% 할인. 답변만 매번 새로.
- **구조화 출력:** `tool_use`로 8섹션 JSON 강제 → 파싱 실패 없음.
- **모델 레버:** `CLAUDE_MODEL` 한 줄로 Opus↔Sonnet 교체 (`docs/01` 판단 기준 참고).
