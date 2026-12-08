# 2000플랜 워크시트 위젯 — 디자인 / UX 가이드

> 기준 파일: `frontend/widget-part1.html` (PART 1 = 마스터 템플릿)
> 다른 파트·다른 창에서 작업할 때 이 문서를 먼저 읽고 동일하게 맞춘다.
> **최종 수정: 민트 테마 + 가독성 업글 + 비교카드/단계리스트 반영본**

---

## 0. 한 줄 요약
토스 라이트 스타일 + **민트 메인컬러**. 6개 파트 위젯(`widget-part1~6.html`)은 **PART 번호만 다르고 구조·디자인 100% 동일**. DOM id·함수명·클래스 네임스페이스(`.ws-`)는 **절대 변경 금지**(백엔드 연동 깨짐).

---

## 1. 색 토큰 (민트)

```css
--ws-blue:#0CA678;        /* 메인 (민트) — 토큰명은 'blue'지만 값은 민트 */
--ws-blue-hover:#0A8C63;  /* hover */
--ws-blue-soft:#E3FBF1;   /* 연한 민트 배경 (뱃지·완료아이콘·단계칩) */
--ws-ink:#191F28;         /* 제목·강조 텍스트 */
--ws-body:#3D4754;        /* 본문 */
--ws-sub:#6B7684;         /* 보조 (라벨 설명·힌트) */
--ws-hint:#98A2AF;        /* placeholder */
--ws-line:#CDD3D9;        /* 테두리·구분선 (잘 보이게 진하게) */
--ws-fill:#EEF1F4;        /* 면 */
--ws-fill-2:#F7F9FA;      /* 입력칸 배경 */
--ws-red:#F04452;         /* 필수표시·에러 */
```

- 이전 파란색(`#3182F6`)에서 민트로 전환. **남은 파란색 0개** 상태 유지.
- 회색·선이 안 보인다는 피드백 반영해 `--ws-sub/--ws-hint/--ws-line`을 한 단계씩 진하게 함.

---

## 2. ⛔ 절대 깨면 안 되는 규칙

### 2-1. CSS 변수는 `.ws-wrap`과 `.ws-overlay` **양쪽**에 정의
팝업(`.ws-overlay`)은 강의카드(`.ws-wrap`)의 **바깥 형제 요소**다. 변수를 `.ws-wrap`에만 두면 **팝업 안에서 `var(--ws-blue)`가 미정의 → 투명**으로 풀려서 "다음" 버튼이 흰 버튼+흰 글자로 사라진다. (실제로 났던 버그)
```css
.ws-wrap,.ws-overlay{ --ws-blue:#0CA678; ... }   /* ← 반드시 둘 다 */
```

### 2-2. 아임웹 테마 방어 — 색/배경/테두리 `!important` 블록 유지
아임웹 테마가 `button`/`input` 배경·색을 덮어쓰므로 핵심 색은 `!important`로 강제한다. (`.ws-btn-primary`, `.ws-inp`, `.ws-badge`, `.ws-num`, `.ws-close`, `.ws-popup`, `.ws-done-icon` 등 — 기준 파일의 `/* 아임웹 테마가 button/input ... 방지 */` 블록 그대로 유지)

### 2-3. 폰트 방어 블록 유지
Pretendard·굵기·사이즈를 `!important`로 강제하는 상단 블록 유지. **입력칸은 16px**(iOS 자동확대 방지). 폰트 방어는 `.ws-overlay`까지 포함.

### 2-4. 고정 식별자 (변경 금지)
- 클래스 네임스페이스: `.ws-*`
- 함수: `wsSelectLecture, wsCheckEmail, wsSubmit, wsGoStep, wsCount, wsClose`, 내부 `renderQuestions, wsCompareHtml, wsStepsHtml`
- DOM id: `wsLectureGrid, wsOverlay, wsPopup, wsStep0~2, wsBadge0/1, wsTitle0, wsEmail, wsErr0/1, wsQuestions, wsUserName, wsDoneEmail, wsRemain, wsCheckBtn, wsSubmitBtn`
- 위젯별 분기값: `var PART_ONLY = N;` (이 값만 파트별로 다름)

### 2-5. 백엔드 계약 (건드리지 말 것)
- `/catalog` → 준비된 강의만 활성, 나머지 "준비중" locked
- `/verify {email,part,lecture}` → 미등록이면 `REGISTER_URL`(https://visualacademy.co.kr/95) 안내, 등록이면 문항 렌더
- `/submit {email,part,lecture,answers}` → 접수 완료
- 강의당 최대 3회 재제출

---

## 3. 타이포 · 여백 (가독성 규칙)

- **3스텝**: 강의카드 → 팝업(이메일 → 문항 → 완료). 한 화면 핵심 액션 1개.
- 버튼: 풀폭, radius 14, 큰 터치영역. primary=민트, back=투명 텍스트.
- **문항 라벨(`#wsQuestions .ws-lbl`)**: 번호를 왼쪽 칩으로 **flex 분리**, 16.5px / 세미볼드(600) / line-height 1.62. 긴 질문도 안 눌리게.
- **문항 사이**: 30px 여백 + 연한 구분선(`--ws-fill`).
- 입력칸 textarea: min-height 150, line-height 1.8.
- 말투: 친근한 토스체("~했어요/~해요").

---

## 4. 컴포넌트 패턴 (문항 데이터로 자동 렌더)

문항(`/verify`가 내려주는 `questions[]`)에 아래 필드가 있으면 위젯이 자동으로 시각화한다. **없으면 일반 줄글 문항.** (하위 호환)

### 4-1. 비교 카드 — `compare`
A vs B처럼 **줄글로 비교하면 이해가 안 되는 내용**을 카드 2개 + VS로 분리. 대비되는 핵심 지표는 `hot:true`로 민트 강조.
```js
q.compare = [
  { head:"디자이너 A", stats:[
      {label:"경력",value:"3년"}, {label:"팔로워",value:"1,800"},
      {label:"월 예약",value:"8건",hot:true} ]},
  { head:"디자이너 B", stats:[
      {label:"경력",value:"3년"}, {label:"팔로워",value:"310"},
      {label:"월 예약",value:"31건",hot:true} ]}
]
```
→ 클래스 `.ws-compare / .ws-cmp-card / .ws-cmp-head / .ws-cmp-stats / .ws-cmp-vs`. 라벨 바로 아래, 입력칸 위에 렌더.

### 4-2. 단계 리스트 — `steps`
"몇 단계에서 막혔나요?"처럼 **보기를 보여줘야 답하는 문항**. 번호칩 + 텍스트 리스트.
```js
q.steps_title = "이천플랜 6단계";
q.steps = ["마인드셋","시그니처","이미지 세팅","마케팅","단골 생성","세일즈 단가 전략"];
```
→ 클래스 `.ws-steps / .ws-steps-cap / .ws-step / .ws-step-no`.

> **렌더 위치**: `renderQuestions()` 안 `var label = ...라벨... + wsCompareHtml(q) + wsStepsHtml(q);`

---

## 5. 네이밍

- 채점 AI 이름: **빨간펜 이유경AI** (예전 "유경 대표" 전부 교체)
- 노출 위치: 위젯 이메일 단계 안내문(민트 강조), 결과 이메일 본문·문항별 라벨, AI 시스템 프롬프트 페르소나.

---

## 6. 백엔드 데이터 계약 (구조화 문항)

- 문항은 DB `worksheets.questions` **JSONB 배열**에 저장. `compare`/`steps`/`steps_title`은 그 JSON 안에 그대로 넣는다(스키마 변경 불필요).
- `/verify`는 `key, q, type, unit, placeholder, min_len` + (있으면)`compare, steps, steps_title`을 내려준다. `key_point`(채점기준)는 **노출 안 함**.
- 타입: `workers/src/lib/types.ts`의 `Question`(+`CompareCard/CompareStat`).
- ⚠️ 평탄한 `templates/1_worksheets.csv`로는 `compare/steps`를 표현 못 한다 → **구조화 문항은 시드 JSON에서 직접 작성**.

---

## 7. 수정 후 체크리스트

1. JS 구문·DOM id 참조 깨짐 없는지
2. 백엔드 손댔으면 `cd workers && npx tsc --noEmit`
3. 6개 위젯 동기화: PART 1을 고치고 →
   ```bash
   for n in 2 3 4 5 6; do
     perl -pe "s/'PART 1'/'PART $n'/g; s/이 파일은 PART 1/이 파일은 PART $n/g; \
       s/>PART 1<\/div>/>PART $n<\/div>/g; s/PART_ONLY = 1/PART_ONLY = $n/g;" \
       widget-part1.html > widget-part$n.html
   done
   ```
   (PART 번호 6곳만 치환되고 디자인·구조는 동일하게 복제됨)
4. 로컬 미리보기로 눈 확인: `preview/preview-part1.html` (문항 단계 자동 표시, fetch 목킹)

---

## 8. 현재 상태 (2026-05-30 기준)

- 7개 위젯(part1~6 + widget.html) 민트 테마·방어·가독성·컴포넌트 전부 반영 완료.
- **PART 3 제목 수정**: 위젯 PARTS 배열의 PART 3 = `객단가 올리기`(placeholder) → **`이미지 세팅`**으로 7개 위젯 전부 교체.
- PART 1 1강 문항 확정(4문항): ①뭐가 차이일까요(비교카드) ②왜 차이가 날까요 ③몇 단계에서 멈췄나요(6단계 리스트) ④실행 다짐.
- **PART 3(이미지 세팅) 1·3·5·7강 문항 작성 완료**: 강당 4문항(compare 1 + steps 1 포함).
  - 3-1 고객은 만나기 전에 판단을 내린다(G/H 비교 + 6단계 깔때기)
  - 3-3 인테리어가 곧 가격이다(3만 vs 15만 비교 + 프로필 철칙 5)
  - 3-5 시그니처-인테리어 싱크로(J/K 비교 + 9개 접점)
  - 3-7 인테리어를 바꾸면(I 원장 전/후 비교 + 9개 접점, PART 3 종합)
  - CSV `templates/1_worksheets.csv`에 16행 기록(평탄), 구조화는 `seeds/seed_part3.sql` JSON에 작성.
  - ⚠️ 비교표 수치는 깨진 원본(mojibake)에서 복원 → 유경팀 확인 완료.
- **PART 3 2·4·6강(워크북 없는 사이 강의)**: "준비중" 잠금 대신 **간단한 실행 과제(3문항: 핵심 정리 → 내 매장 적용 → 내일 행동)**로 채움 → `seeds/seed_part3_gap.sql`.
  - compare/steps 없는 성찰형. 빨간펜 이유경AI + PART 3 전체 맥락 채점. 시드 넣으면 /catalog가 자동 활성화(클릭·작성·제출·채점 동작).
  - 유경팀이 2·4·6강 정식 콘텐츠를 주면 `on conflict` 업서트로 덮어쓰면 됨.
- **PART 4 제목 수정**: 위젯 PARTS 배열의 PART 4 = `신규 고객 유치`(placeholder) → **`마케팅 (신규 고객 유치)`**로 7개 위젯 전부 교체. (이천플랜 6단계 정식 4단계 = 마케팅)
- **PART 4(마케팅) 8강 전체 문항 작성 완료**: 강당 4문항(총 32문항).
  - 4-1 왜 기술이 좋아도 고객이 오지 않는가(J/K 12개월 비교 + 자석형 3무기)
  - 4-2 고객은 왜 새 디자이너를 무서워하는가(불안 TOP5 steps)
  - 4-3 리뷰=신뢰=예약(리뷰 수·키워드% number 2개 + 광고 vs 리뷰 비교 + F~A 등급)
  - 4-4 리뷰 받는 5가지 방법(5방법 steps)
  - 4-5 리뷰는 검색 엔진이다 키워드 전략(키워드 무/유 비교)
  - 4-6 SNS는 선택이 아니라 필수(M/N 비교 + 매출 단계 로드맵)
  - 4-7 시술 1건 → 콘텐츠 10개 재활용(7단계 steps)
  - 4-8 농도가 가격을 결정(P/Q 비교 + 피드·리뷰 농도 number 2개, PART 4 종합)
  - CSV에 32행 기록(평탄), 구조화는 `seeds/seed_part4.sql` JSON에 작성. number 문항용 benchmark 4개(review_count·keyword_review_pct·feed_density·review_density)도 seed에 보강.
  - ⚠️ 비교표 수치는 깨진 원본(mojibake)에서 복원한 값 → 유경팀 최종 확인 필요.
- **PART 5 제목 수정**: 위젯 PARTS 배열의 PART 5 = `시간 관리와 예약`(placeholder) → **`재방문 설계`**로 7개 위젯 전부 교체. (이천플랜 6단계 ⑤ = 재방문 설계 = 팬덤)
- **PART 5(재방문 설계/팬덤) 8강 전체 문항 작성**: 3블록(5-1 단골vs팬 / 5-2 육각형 / 5-3 J커브). 자료 독자 과제 5-1·5-2·5-3을 문항으로 반영.
  - 5-1 단골과 팬의 결정적 차이(단골 vs 팬 compare)
  - 5-2 팬 1명의 진짜 가치(연 194만/팬가치 5요소 steps + number)
  - 5-3 전환 포인트 ①기억 ②마음읽기(전환 3포인트 steps)
  - 5-4 전환 포인트 ③ 자랑할 만한 사람(줄글)
  - 5-5 육각형 6요소(기술·외형·언어·가치관·태도·공감 steps)
  - 5-6 60문항 OX 자가진단(육각형 점수 number + O원장 사례)
  - 5-7 신뢰 J커브(1~12개월 steps + 임계점 전/후 compare)
  - 5-8 "왜 아직 안 바뀌지?"(J커브 바닥·씨앗 비유, PART 5 종합)
  - CSV에 평탄 행 기록, 구조화는 `seeds/seed_part5.sql` JSON에 작성. number 문항용 benchmark 3개(fan_count·fan_value·hexagon_score)도 seed에 보강.
- **PART 6 제목 수정**: 위젯 PARTS 배열의 PART 6 = `월 2000 로드맵`(placeholder, 7강) → **`세일즈 & 객단가 전략`(6강)**으로 7개 위젯(part1~6 + widget.html) 전부 교체. (이천플랜 6단계 정식 ⑥ = 인앤아웃/세일즈)
- **PART 6(세일즈 & 객단가 전략) 6강 전체 문항 작성**: 강당 4문항(총 24문항).
  - 6-1 기능적 미용사 vs 프로(기능적↔프로 compare + 객단가 number `avg_ticket`)
  - 6-2 메뉴를 팔지 말라, 가치를 팔아라(메뉴 판매↔가치 판매 compare. 네이밍·멘트 전환)
  - 6-3 기술만 하면 6만, 경험을 팔면 60만(기술만↔감성+전문 compare + 첫마디 전환 steps)
  - 6-4 "원장님이 해주세요"라 말하게 하는 상담 기술(4단계 상담 steps + S디자이너 Before/After compare)
  - 6-5 ABC 코스 메뉴(ABC 코스 구조 steps + 추천은 의무·선택은 권리 steps)
  - 6-6 세일즈의 본질은 사람이다(8만↔50만 디자이너 compare + 세일즈 6계명 steps, PART 6 종합)
  - CSV에 24행 기록(평탄), 구조화(compare/steps)는 `seeds/seed_part6.sql` JSON에 작성. number 문항용 benchmark 1개(`avg_ticket` 평균 객단가)도 seed에 보강.
  - ✅ 비교표 수치(45만/4만, 6·10·15·30~60만, S 7만→18만·1,050만→2,700만, ABC 43/39/25만, 객단가 12만→30만 등) 유경팀 확인 완료(2026-05-31).
- 백엔드(types/verify) + DB 시드(setup_all.sql, seed_part1_lec1_2.sql, **seed_part3.sql**, **seed_part4.sql**, **seed_part5.sql**, **seed_part6.sql**) 반영 완료. **단, Supabase 재적용 + Worker 재배포는 아직(대기).**
