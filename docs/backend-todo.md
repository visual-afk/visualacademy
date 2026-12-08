# 백엔드 작업 목록

프론트엔드는 `src/lib/api.ts`를 통해서만 데이터를 읽습니다. 아래 API를 만들고 `api.ts`의 함수 본문을 fetch로 바꾸면 됩니다.
타입 정의는 `src/lib/types.ts`(`AcademyClass`, `ClassDetail`, `Payment` 등)를 기준으로 합니다. 경로는 제안안입니다.

## 데이터 모델 (요약)

- **Class**: slug, name, cat(정석/특강/세미나/경영/온라인), field, target, type(offline/seminar/waitlist/online/upcoming), day, time, place, date(개강일), capacity, applied, price(부가세 포함 최종가), taxType(taxable/exempt), cert, noob, step(로드맵 1~4), level(정석), weeks/months, summary, manualEnd
- **ClassContent**: checklist, lessons[], instructorId, prep, faqs[], thumbnail/banner/detailImage URL, preview(온라인 1강)
- **Instructor**, **Review**(클래스별 구매평)
- **Application**(신청): user, class, 신청자 정보(이름·휴대폰·이메일·근무 매장), 동의 항목, 상태(입금 대기/수강 확정/수강 완료/신청 취소)
- **Payment**: 주문번호, 결제수단, 금액, 과세 구분, 상태(결제완료/부분환불/환불완료/입금대기), refund{}, invoice{}
- **Enrollment**(온라인 수강권한): 진도, 만료일
- **WaitlistAlert**(개설 알림 신청), **Inquiry**(제휴 문의), **User**

모집 상태는 저장하지 않고 정원·신청 수·개강일로 계산합니다 (`src/lib/status.ts`의 `computeStatus` 규칙: 개강일 경과=종료, 정원 도달=마감, 잔여 2석 이하(정원 50명 초과는 10% 이하)=마감임박).

## 공개 API

| 메서드 | 경로 | 사용 화면 |
|---|---|---|
| GET | `/api/classes` | 메인, 클래스 목록 |
| GET | `/api/classes/:slug` | 클래스 상세, 신청·결제 |
| GET | `/api/search?q=` | 메인 내부 검색 (현재는 클라이언트 인덱스 `src/data/searchIndex.ts`) |
| POST | `/api/classes/:slug/waitlist` | 개설 알림 신청 |
| POST | `/api/inquiries` | 제휴·가맹 문의 |

## 회원 / 마이페이지 (인증 필요)

| 메서드 | 경로 | 비고 |
|---|---|---|
| GET | `/api/auth/kakao` → `/api/auth/kakao/callback` | 카카오 로그인(OAuth). 처음 오는 회원이면 가입 화면(정보 확인·약관 동의)으로, 기존 회원이면 바로 로그인. 이름·휴대폰 필수, 이메일 선택 |
| POST | `/api/auth/signup`, `/api/auth/logout` | 가입 완료(약관 동의 항목·근무 매장 저장) · 로그아웃. 프론트 교체 지점: `src/lib/auth.ts`(현재 localStorage) |
| GET/PATCH | `/api/me` | 내 정보 수정·비밀번호 변경 |
| DELETE | `/api/me` | 회원 탈퇴 (진행 중 수강 확인) |
| GET | `/api/me/applications` | 신청 내역 |
| POST | `/api/me/applications/:id/cancel` | 취소 신청 (환불 규정 적용) |
| GET | `/api/me/payments`, `/api/me/payments/:id/receipt` | 결제 내역·영수증(과세/면세) |
| GET | `/api/me/enrollments` | 온라인 수강권한·진도 |
| — | 마이페이지 12.04 시안 남은 것 | 내 정보 저장(PATCH `/api/me`) · 탈퇴(DELETE) 전까지 화면은 읽기 전용+카카오채널 안내. 취소 API가 온라인 강의 시청 여부·당일 여부를 서버에서 막지 않음(화면에서만 막음). 수강 후기 작성·적립금(글 1,000원 / 포토 1,500원) 저장·지급 API 없음 |

## 신청 · 결제

| 메서드 | 경로 | 비고 |
|---|---|---|
| POST | `/api/orders` | 신청서 + 동의 → 주문 생성, 주문번호 발급 (`VA-YYYYMMDD-NNNN`) |
| POST | `/api/orders/:id/confirm` | 토스페이먼츠 결제 승인 (카드/간편결제/계좌이체) |
| POST | `/api/payments/webhook` | 가상계좌 입금 확인 → 입금대기 → 수강 확정 |

결제 완료 시: 신청 수 증가, 알림톡 발송(오프라인: 개강 3일 전 준비물 안내 / 온라인: 즉시 수강·만료 30일 전 안내).

## 관리자 API

| 메서드 | 경로 | 화면 |
|---|---|---|
| GET | `/api/admin/classes` | 대시보드 카드 |
| POST / PUT | `/api/admin/classes`, `/api/admin/classes/:id` | 클래스 등록·편집 (임시저장 포함) |
| PATCH | `/api/admin/classes/:id` | 정원 조정, 개강일 변경, 강제 종료/취소 |
| POST | `/api/admin/uploads` | 썸네일·배너·상세 이미지 업로드 (상세 이미지는 원본 비율 유지) |
| GET | `/api/admin/stats/revenue`, `/api/admin/stats/daily` | 매출 히어로, 분류별 매출, 7일 결제 건수 |
| GET | `/api/admin/payments?status=&method=&period=&q=` | 결제 관리 |
| POST | `/api/admin/payments/:id/refund` | 전액/부분 환불 (PG 환불 API) |
| POST | `/api/admin/payments/:id/invoice` | 세금계산서 발행·재발행 |
| GET | `/api/admin/payments.csv` | CSV 내보내기 |
| GET | `/api/content/:page` | 고객용 페이지 게시본 (main/list/detail/about/guide/my/pay/login) — 없으면 `siteContent.ts` 기본값. 환불 규정 팝업은 main.footer.rf* |
| PUT | `/api/admin/content/:page` | 디자인 모드 게시 (변경 메모 포함) → 새 버전 생성 |
| GET | `/api/admin/content/:page/versions` | 버전 기록 · 특정 버전 내용 (복구는 초안으로 불러온 뒤 다시 게시) |
| — | 신청자 목록 · 배치 상담 · 개설 알림 | 관리자 화면 미구현 (프로토타입 없음) |

## 외부 연동

- PG: 토스페이먼츠 (결제창, 승인, 환불, 가상계좌 웹훅)
- 알림톡: 결제 완료·개강 안내·만료 안내·개설 알림
- 전자세금계산서 발행 서비스
- 지도 API (오시는 길)
- 이미지 스토리지 (S3 등)

## 프론트 교체 지점

- `src/lib/api.ts` — 모든 조회 함수
- `src/app/checkout/CheckoutFlow.tsx` — `pay()` 시뮬레이션 → PG 결제창
- `src/app/admin/classes/ClassForm.tsx` — `save()`, `loadFile()`(현재 브라우저 미리보기만)
- `src/app/admin/payments/Payments.tsx` — `confirmRefund()`, `confirmInvoice()`
- `src/app/admin/Dashboard.tsx` — 정원·개강일·종료 변경 (현재 화면 상태만)
- `src/app/about/PartnerForm.tsx`, `src/app/mypage/MyPageView.tsx` — 폼 제출
- `src/data/siteContent.ts` `getMainContent()` — 게시된 페이지 콘텐츠 조회 (현재 메인·상단 메뉴·푸터가 사용, 나머지 페이지 문구도 같은 방식으로 연결 예정)
- `src/app/admin/design/DesignMode.tsx` — `loadState()`/`persist()`(현재 localStorage) → 콘텐츠 API, 사진은 data URL 대신 업로드 API URL

## 관리자 문의함 (`/admin/inquiries`)

화면은 `getInquiries()`(`src/lib/api.ts`)로 `inquiries` 테이블을 읽고, 상태 변경·메모·알림 설정은 지금 화면 상태만 바뀝니다 (`src/app/admin/inquiries/Inquiries.tsx`의 `TODO(backend)`). CSV는 브라우저에서 현재 필터 결과로 만듭니다.

| 메서드 | 경로 | 비고 |
|---|---|---|
| PATCH | `/api/admin/inquiries/:id` | `{ status?: "new" \| "prog" \| "done", memo?: string }` — 신규 문의를 열면 자동으로 `prog` 로 보냄 |
| GET / PUT | `/api/admin/inquiries/notify-settings` | `{ email: boolean, emails: string(쉼표 구분), kakao: boolean, phone: string }` — 기본 받는 메일 khn@visualacademy.co.kr. 실제 발송(이메일·카카오 알림톡·구글챗)은 `POST /api/inquiries` 의 `notifyHq` 옆에서 이 설정을 읽어 연결 |

테이블에 없는 필드: `inquiries` 는 지금 `handled boolean` 뿐이라 처리 상태 3단계(`status text check in ('new','prog','done') default 'new'`)와 `memo text` 컬럼이 필요합니다 (임시로 `handled=true` → 완료, 그 외 → 신규로 읽음, `payload.status/memo` 가 있으면 우선). 처리 이력(확인·완료 시각, 담당자)을 남기려면 `status_changed_at`, `handled_by` 도 추가 권장. 알림 설정을 저장할 테이블(또는 설정 key-value)도 없음.

## 관리자 운영 화면 (12.07 — 수강 운영 · 회원 · 정산 · 사이트)

화면은 읽기 전용 조회(`src/lib/adminOps.ts`, `src/lib/adminMisc.ts`)로 먼저 세웠고, 아래가 없어서 해당 버튼·칸은 비활성(화면에 이유 표시)입니다. 메뉴: 열림 = 신청자 목록 · 환불·취소 처리 · 환불 계산 · 개설 알림 · 정산 · 고객 구매창 미리보기 / 준비 중 = 수강 관리 · 회원 관리 · 필수 안내.

**수강 관리 (`/admin/orders`, 준비 중)**
- 담당자 체크: `orders.ops jsonb` (`sheet_done`, `notice_sent` + 시각·담당자) 와 `PATCH /api/admin/orders/:id/ops`
- 상태 버튼: 수강완료 API (수강확정 → 수강완료, 강의 당일 이후만), 온라인 '신청완료' 단계 — DB에 해당 단계가 없어 상태값 또는 플래그 추가 필요
- 무통장(수동) 입금 확인·취소 API (가상계좌는 토스 웹훅으로 이미 자동)
- 주문 수정(날짜·인원·금액, 수정 사유·이력) API, 정산 제외 `orders.exclude_from_settle boolean`

**환불·취소 처리 (`/admin/claims`, 열림)**
- 반려: `cancel_request` 에 `state('pending'|'approved'|'rejected')`, `rejectReason`, `handledAt`, `handledBy` 저장 + 반려 API(주문을 수강확정으로 되돌림) + 고객 알림톡·마이페이지 표시
- 환불로 처리하면 `cancel_request.state='approved'` 기록 (지금은 '승인하고 환불'이 결제 내역 화면으로 이동)
- 결제 내역 화면이 `?q=<주문번호>` 를 읽어 검색칸을 채우면 바로 그 건이 열림 (프런트 한 줄 — 필요하면 프런트에서 처리)

**개설 알림 (`/admin/alerts`, 열림)**
- 강의 단위 개설 알림 일괄 발송 API (`notify.ts` 의 `waitlist-open`) + `waitlist_alerts.notified_at` 기록

**회원 관리 (`/admin/members`, 준비 중)**
- 포인트: `point_ledger`(profile_id, delta, reason, actor, order_id, created_at) + 잔액, `orders.point_used int`, 지급·차감 API(사유 필수, 잔액 초과 차감 금지), 환불 시 포인트 되돌림
- 이용 제한: `member_restrictions`(login/apply/write/watch, reason, until, 변경 기록) + 저장·해제 API + 서버 적용 4곳(로그인, 주문 생성, 후기·문의 작성, VOD 재생)
- 직접 그룹: `member_groups`, `member_group_members`, 권한(시청 가능한 온라인 class_id, 신청 가능한 class_id) + CRUD API + 그룹 전용 강의 신청·시청 서버 확인
- 관리자 메모: `profiles.admin_memo` + 저장 API

**정산 (`/admin/settle`, 열림)**
- 포인트가 생기면 '포인트 적용 후 실제 판매금액' 표시, 테스트 주문 제외 플래그(위 `exclude_from_settle`)

**필수 안내 (`/admin/notice`, 준비 중)**
- 오시는 길 · 공통 준비물 · 환불 규정 문구를 담을 설정 저장소(key/value) + 읽기·저장 API. 상세 화면 '꼭 확인해 주세요'(`ClassDetailView`), 알림톡, 구매창 미리보기가 모두 그걸 읽도록 교체

**공통**
- 목록 조회가 페이지 나누기 없이 전체를 읽음 — 데이터가 많아지면 서버 쪽 기간·상태 필터와 페이지 나누기 필요
## 관리자 12.08 — 팝업 · 프로모션 / 수업 날짜 여러 개 / 요약 소개 150자

**팝업 · 프로모션 (`/admin/popups`, 메뉴 열림 · 저장은 '준비 중' 안내)** — 화면·미리보기·입력 확인은 `src/app/admin/popups/Popups.tsx` 에 다 있고, 저장만 막혀 있음
- 테이블 `popups`: id, title(40자), starts_at timestamptz, ends_at timestamptz null(=계속), image_url, image_mobile_url null(=image_url), link_url, link_new_tab bool, show_pc/show_mobile bool(하나 이상 CHECK), page_kind('home'|'all'|'path'|'course'), page_path, class_id(FK), audience('all'|'member'), form('layer'|'banner'), pc_position('c'|'tl'|'tr'|'bl'|'br'), pc_width int(120~1200), show_footer bool, close_button('x'|'today'|'none'), priority smallint 1~99 null, enabled bool, created_at, updated_at
- 이미지 저장소(공개 버킷 `popups/`, 관리자만 업로드, 이미지 2MB 정도 제한, 삭제·교체 시 파일 정리)
- 관리자 API: 목록 · 등록 · 수정 · 삭제 · 노출 켜기/끄기 · 복제(꺼진 상태, 제목 + " (복사본)") — 서버에서도 화면과 같은 입력 확인
- 고객용 API: `GET /api/popups/current?path=&device=pc|mobile` — enabled · 기간 안(KST 입력, timestamptz 저장) · 기기 · 페이지(all / home='/' / path 일치 / course=그 강의 상세) · 대상(member 는 로그인 시만) · 정렬 priority 오름차순(null 뒤) → created_at 오름차순, 60초 정도 캐시
- 고객 화면 표시 컴포넌트(레이아웃): 팝업(PC 위치·너비, 모바일은 가운데) / 상단 배너, 이미지 클릭 시 링크(새 창 옵션), "오늘 하루 보지 않기"는 팝업별 키를 다음 KST 자정까지 기억(쿠키 또는 localStorage), × 동작은 설정대로, 여러 개면 우선순위 순서
- 연결되면 `Popups.tsx` 의 '준비 중' 창·목록 안내를 실제 저장·불러오기로 교체 (`page.tsx` 에서 initial 목록 전달)

**강의 등록 — 수업 날짜 여러 개** (`ClassForm.tsx` 화면 완료, 지금은 첫 번째 날짜만 `classes.date` 에 저장되고 화면에 안내 문구 표시)
- `classes.sessions jsonb` = `[{date:'YYYY-MM-DD', capacity:int|null}]`, `classes.date_mode text check in ('pick','all') default 'pick'`; `classes.date` 는 계속 sessions[0].date (모집중·마감 배지·D-day 기준)
- `ClassInput`·`validateClassInput`(날짜 형식·정원 ≥ 1·최대 개수)·`classColumns`·`api.ts` 매핑에 sessions·dateMode 추가
- 'pick'(날짜 하나 골라 수강): 날짜별 정원·신청 인원, 신청·결제 화면의 날짜 선택과 날짜별 마감
- 'all'(여러 회차): 고객 화면 일정 문구 `sessionDatesLabel()`(`src/lib/format.ts`, "총 2회 · 12.9(수) · 12.23(수)") 로 목록·상세·결제에 표시; 요일이 여러 개면 `days` 배열 또는 첫 날짜 요일만 유지 결정

**요약 소개 150자** — 화면·서버 입력 확인(`classInput.ts` SUMMARY_MAX) 모두 150 으로 변경 완료, DB 는 `summary text` 라 변경 없음

## 강의 문의 (12.08) — 어떤 강의에서, 무슨 주제로 들어왔는지

고객 화면(강의 상세 → "강의 문의" 탭)에 문의 남기는 칸이 생겼지만 저장할 곳이 없어, [문의 등록]을 누르면 "강의 문의 저장은 준비 중이에요. 지금은 카카오채널로 문의해 주세요." 안내만 뜹니다 (입력 내용은 그대로). 관리자 문의함은 들어온 곳·강의·주제 표시와 모아 보기·CSV 열만 먼저 반영돼 있고, 지금 실제 행은 모두 제휴·가맹 문의라 강의·주제 칸은 비어 있습니다.

- 저장: 새 테이블 `class_inquiries` 또는 `inquiries` 확장(`source text check in ('class','kakao','biz') default 'biz'` + 아래 컬럼, 제휴 폼은 그대로 biz). 필요한 값: `class_id`(FK classes), `topic text check in ('수업 내용','일정·장소','결제·환불','준비물','기타')`, `name`, `body`, `is_private bool default false`, `status`('new'|'prog'|'done'), `reply text`, `replied_at timestamptz`, `profile_id`(로그인 회원이면, 선택), `created_at`. 관리자 목록에 강의 이름이 바로 나오도록 조회 시 classes.name 조인(또는 저장 시 이름 복사)
- 고객 등록 API: `POST /api/classes/:slug/asks { topic, name, body, isPrivate }` — topic 5개 중 하나 필수, 이름·내용 길이 제한, 도배 막기(IP·회원별 분당/일일 횟수 제한, 같은 내용 반복 거절, 필요하면 허니팟 필드). 등록되면 기존 새 문의 알림(이메일·알림톡) 설정으로 담당자에게 알림
- 고객 조회 API: `GET /api/classes/:slug/asks` — 공개 문의 + 로그인한 본인의 비공개 문의만 내용·답변 공개. 남의 비공개 문의는 "비공개 문의입니다"로만, 이름은 김○○처럼 가려서 내려줌 (서버에서 가림, 원문 이름·내용은 응답에 넣지 않기)
- 관리자 API: 목록(`source`·강의·주제·상태 필터, 강의 이름 검색) · 답변 등록/수정(`reply`, `replied_at`, 상태 done) · 상태·메모 변경은 기존 `PATCH /api/admin/inquiries/:id` 와 같은 모양
- 프론트 교체 지점: `src/app/classes/[slug]/ClassDetailView.tsx` 의 `AskForm` submit(지금 '준비 중' 안내 → POST 후 목록 새로고침, 그 아래 문의·답변 목록 표시) / `src/lib/api.ts` `getInquiries()` 매핑(지금 `payload.source·class_name·class_id·topic·is_private` 를 읽고 없으면 biz — 새 컬럼·조인으로 교체) / `src/app/admin/inquiries/Inquiries.tsx` 답변 입력칸 추가

## 홈페이지 12.08 — 디자인 모드 섹션 스위치 · 카드 한 줄 글 · 네이버 지도

deploy/dev 에서는 디자인 모드 "게시하기"(page_contents, PR #88)로 저장돼 고객 화면에 바로 반영돼요. 12.08 전에 게시된 메인·클래스 목록 내용에는 12.08 결정 사항(아래 기본값)이 한 번 얹혀요 (`src/lib/pageContent.ts` upgrade1208).

- **섹션 스위치 "이 페이지에 보이기"** — 페이지마다 따로 저장.
  - 메인: `visible.roadmap`(기본 켜짐) · `visible.programs`(기본 꺼짐) — `DEF_MAIN.visible`
  - 클래스 목록: `visible.roadmap`(기본 꺼짐) — `DEF_LIST.visible`
  - 온라인 강의(`/classes?cat=온라인`): `onlineRoad`(기본 꺼짐) — `DEF_LIST.onlineRoad`
  - 저장: 메인 = `page_contents` main 게시본, 클래스 목록·온라인 강의 = list 게시본 (`/classes` 가 게시본을 읽음). 추가 작업 없음.
  - 꺼진 영역은 고객 페이지에서 `hidden` 으로 그려져요(자리 없음). STEP 라벨(`data-dm-step`)은 그 페이지 로드맵 스위치를 따라가요. 강의 등록의 "단계"는 스위치와 상관없이 그대로 저장.
- **메인 VISUAL CLASS 카드 한 줄 글 (30자)** — 강의마다 1개. 요약 소개(150자, 상세페이지용)와 별개.
  - 지금: 메인 콘텐츠 `recruit.lines` = `{ [강의 id]: 글 }` (디자인 모드에서 카드를 눌러 입력).
  - 저장: 메인 게시본 JSON 안 (`recruit.lines`). 추가 작업 없음. 나중에 강의 쪽으로 옮기려면 `classes.card_line text`(30자) 컬럼.
- **오시는 길 네이버 지도** — 키 발급 전에는 키 없이 되는 지도(구글 퍼가기) + "네이버 지도에서 길찾기" 버튼(새 창)으로 대신해요.
  - 필요한 것: 네이버 클라우드 플랫폼 → Maps → Application 등록(Dynamic Map · Geocoding 사용), 서비스 URL 에 사이트 주소 등록 → 받은 Client ID 를 Vercel 환경변수 `NEXT_PUBLIC_NAVER_MAP_CLIENT_ID` 로 넣고 다시 배포. 그러면 같은 칸에 지도가 그려져요.
