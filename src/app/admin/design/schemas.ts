/* 디자인 모드 — 영역별 입력 폼 스키마 (프로토타입 11.12 SEC_* 기준, 키는 src/data/siteContent.ts DEF_* 와 1:1) */
import { ROUTES } from "@/data/site";
import type { ContentPageKey } from "@/data/siteContent";

export type Field =
  | { note: string }
  | { sub: string }
  | { k: string; l: string; t: "text" | "textarea"; hint?: string }
  | { k: string; l: string; t: "select"; o: [string, string][]; hint?: string }
  | { k: string; l: string; t: "image"; rec: [number, number, string]; hint?: string }
  | { k: string; l: string; t: "list"; item: string; fixed?: boolean; max?: number; num?: boolean; f: Field[]; hint?: string };

export interface SectionSchema {
  name: string;
  sub: string;
  fields: Field[];
}

const PH = "**굵게**처럼 별표 두 개로 감싸면 굵은 글씨가 돼요";
const DASH = ROUTES.adminClasses;

const SEC_MAIN: Record<string, SectionSchema> = {
  nav: { name: "상단 메뉴", sub: "로고 · 메뉴 3개 · 상담 버튼 (모든 페이지 공통)", fields: [
    { k: "logo", l: "로고 텍스트", t: "text" },
    { k: "links", l: "메뉴", t: "list", item: "메뉴", fixed: true, f: [{ k: "label", l: "메뉴 이름", t: "text" }] },
    { k: "cta", l: "상담 버튼 문구", t: "text" }] },
  hero: { name: "첫 화면 (검색)", sub: "제목 · 검색창 · 추천 검색어 · 배지", fields: [
    { k: "eyebrow", l: "작은 제목 (위)", t: "text" },
    { k: "title", l: "큰 제목", t: "textarea" },
    { k: "placeholder", l: "검색창 안내 문구", t: "text" },
    { k: "suggest", l: "추천 검색어", t: "list", item: "검색어", max: 5, f: [{ k: "t", l: "검색어", t: "text" }] },
    { k: "badges", l: "떠 있는 배지", t: "list", item: "배지", max: 2, f: [{ k: "t", l: "문구", t: "text" }] },
    { note: "검색 결과·동의어·추천 질문 등 검색 데이터는 별도 '검색 관리' 메뉴에서 다룰 예정이에요." }] },
  roadmap: { name: "성장 로드맵", sub: "4단계 · hover 이미지 · 연결 강의", fields: [
    { k: "title", l: "섹션 제목", t: "text" }, { k: "desc", l: "섹션 설명", t: "text" },
    { k: "tabs", l: "경력 탭", t: "list", item: "탭", fixed: true, f: [{ k: "t", l: "탭 이름", t: "text" }] },
    { k: "steps", l: "단계 (Step 01 → 04, 그래프 위 위치 순)", t: "list", item: "Step", fixed: true, num: true, f: [
      { k: "name", l: "단계 이름", t: "text" }, { k: "desc", l: "대상 설명", t: "textarea", hint: "줄바꿈 가능" },
      { k: "img", l: "마우스 올릴 때 보이는 사진", t: "image", rec: [420, 630, "2:3 세로"] },
      { sub: "선택 시 아래에 나오는 연결 강의 카드" },
      { k: "cls", l: "강의명", t: "text" }, { k: "meta", l: "요일 · 기간 · 조건", t: "text" }, { k: "chips", l: "함께 보여줄 강의", t: "text", hint: "쉼표로 구분" }] }] },
  recruit: { name: "이번 기수 모집중", sub: "제목 · 노출 규칙 (카드는 클래스 관리에서 자동)", fields: [
    { k: "title", l: "섹션 제목", t: "text" }, { k: "desc", l: "섹션 설명", t: "text" },
    { k: "count", l: "보여줄 클래스 수", t: "select", o: [["3", "3개"], ["6", "6개"]] },
    { k: "rule", l: "노출 우선순위", t: "select", o: [["imminent", "마감 임박 순"], ["start", "개강일 빠른 순"], ["manual", "클래스 관리에서 지정한 순서"]] },
    { note: `카드 안의 일정·정원·수강료는 <a href="${DASH}">클래스 관리</a>에서 입력한 값이 자동으로 들어와요. 여기서는 노출 방식만 정해요.` }] },
  programs: { name: "프로그램 3갈래", sub: "카드 3개 · 클래스 목록 연결", fields: [
    { k: "title", l: "섹션 제목", t: "text" }, { k: "desc", l: "섹션 설명", t: "text" },
    { k: "cards", l: "카드", t: "list", item: "카드", fixed: true, f: [{ k: "title", l: "제목", t: "text" }, { k: "desc", l: "설명", t: "textarea" },
      { k: "chips", l: "작은 태그", t: "text", hint: "쉼표로 구분 (예: 레벨 1~4, 10주 과정)" },
      { k: "link", l: "\"전체 보기\"가 열 분류", t: "select", o: [["정석", "디자이너의 정석"], ["특강", "단독 특강"], ["경영", "경영 · 컨설팅"], ["", "전체 클래스"]] }] },
    { note: "카드 번호(01·02·03)는 순서대로 자동으로 붙어요. 작은 태그는 카드 오른쪽 위에 작게 보여요." }] },
  online: { name: "온라인 강의 배너", sub: "태그 · 문구 · 특징 · 버튼 · 가격", fields: [
    { k: "tag", l: "작은 태그", t: "text", hint: "비우면 숨김" }, { k: "title", l: "제목", t: "text" }, { k: "desc", l: "설명", t: "text" },
    { k: "feats", l: "특징 (체크 표시)", t: "text", hint: "쉼표로 구분" }, { k: "btn", l: "버튼 문구", t: "text" },
    { k: "priceName", l: "버튼 아래 상품 이름", t: "text" }, { k: "price", l: "버튼 아래 가격", t: "text", hint: "비우면 가격 줄을 숨김" }] },
  instructors: { name: "강사 소개", sub: "분류 탭 · 강사 카드 (사진 · 이력 · 소개)", fields: [
    { k: "title", l: "섹션 제목", t: "text" }, { k: "desc", l: "섹션 설명", t: "text" },
    { k: "cats", l: "분류 탭", t: "text", hint: "쉼표로 구분 — '전체' 탭은 자동으로 맨 앞에 붙어요" },
    { k: "levelOrder", l: "'레벨교육' 탭 안 순서", t: "text", hint: "강사 이름을 쉼표로 — 나머지 탭은 아래 목록 순서" },
    { k: "list", l: "강사 (목록 순서 = '전체' 탭 순서)", t: "list", item: "강사", max: 16, f: [
      { k: "img", l: "사진", t: "image", rec: [480, 600, "4:5 세로"] }, { k: "name", l: "이름", t: "text" }, { k: "role", l: "직함", t: "text" },
      { k: "insta", l: "인스타그램 아이디 (선택)", t: "text" },
      { k: "cats", l: "분류", t: "text", hint: "위 분류 탭 이름을 쉼표로 (여러 개 가능)" },
      { k: "tags", l: "전문 분야 태그", t: "text", hint: "쉼표로 구분" },
      { k: "career", l: "이력", t: "textarea", hint: "한 줄에 하나씩 · **글자**는 굵게" },
      { k: "career2Title", l: "추가 이력 제목 (선택)", t: "text" }, { k: "career2", l: "추가 이력", t: "textarea", hint: "한 줄에 하나씩" },
      { k: "intro", l: "소개 / 인사말", t: "textarea", hint: "**글자**는 형광펜 강조" },
      { k: "link", l: "프로필 페이지 주소 (선택)", t: "text", hint: "입력하면 카드 전체가 링크가 돼요" }] },
    { note: "'레벨교육' 분류는 카드에 '레벨 전문 강사'로 표시돼요. 이력과 소개가 모두 비어 있으면 '준비하고 있어요' 안내가 나와요." }] },
  reviews: { name: "수강생 후기", sub: "후기 문구 · 과정 · 작성자", fields: [
    { k: "title", l: "섹션 제목", t: "text" }, { k: "desc", l: "섹션 설명", t: "text" },
    { k: "list", l: "후기", t: "list", item: "후기", max: 6, f: [{ k: "q", l: "후기 내용", t: "textarea" }, { k: "course", l: "과정 표시", t: "text" },
      { k: "a", l: "작성자", t: "text", hint: "첫 글자가 동그라미 안에 들어가요" }, { k: "sub", l: "작성자 아래 설명", t: "text" }] }] },
  salon: { name: "비주얼살롱 배너", sub: "태그 · 문구 · 지역 · 버튼", fields: [
    { k: "tag", l: "작은 태그", t: "text", hint: "비우면 숨김" }, { k: "title", l: "제목", t: "text" }, { k: "desc", l: "설명", t: "text" },
    { k: "regions", l: "지역 표시", t: "text", hint: "쉼표로 구분" }, { k: "btn", l: "버튼 문구", t: "text" }] },
  footer: { name: "푸터", sub: "소개 · 링크 모음 · 사업자 정보 · 환불 규정 창", fields: [
    { k: "desc", l: "한 줄 소개", t: "text" },
    { k: "cols", l: "링크 모음", t: "list", item: "묶음", fixed: true, f: [{ k: "h", l: "묶음 제목", t: "text" }, { k: "links", l: "링크 이름들", t: "text", hint: "쉼표로 구분" }] },
    { k: "biz", l: "사업자 정보", t: "list", item: "항목", max: 10, f: [{ k: "k", l: "항목 이름", t: "text" }, { k: "v", l: "내용", t: "text", hint: "비우면 이 항목은 숨겨져요" }] },
    { k: "copy", l: "저작권 문구", t: "text" },
    { sub: "아래는 푸터의 \"환불 규정\"을 눌렀을 때 뜨는 안내 창이에요. 모든 페이지에 똑같이 적용돼요." },
    { k: "rfTitle", l: "환불 규정 창 제목", t: "text" },
    { k: "rfTh", l: "표 머리글", t: "list", item: "칸", fixed: true, f: [{ k: "t", l: "머리글", t: "text" }] },
    { k: "rfCats", l: "과정별 환불 기준", t: "list", item: "과정", max: 8, f: [{ k: "name", l: "과정 이름", t: "text" }, { k: "sub", l: "작은 설명 (선택)", t: "text" },
      { k: "rows", l: "기준 · 비율", t: "list", item: "기준", max: 8, f: [{ k: "c", l: "환불 기준", t: "text" }, { k: "r", l: "환불 비율", t: "text" }] }] },
    { k: "rfNoteTitle", l: "안내 박스 제목", t: "text" }, { k: "rfNote", l: "안내 박스 내용", t: "textarea", hint: "줄바꿈 가능" }] },
};

const SEC_LIST: Record<string, SectionSchema> = {
  pagehead: { name: "페이지 제목 · 검색창", sub: "제목 · 설명 · 검색창 문구", fields: [
    { k: "title", l: "페이지 제목", t: "text" }, { k: "desc", l: "설명", t: "textarea" },
    { k: "placeholder", l: "검색창 안내 문구", t: "text" }, { k: "btn", l: "검색 버튼 문구", t: "text" }] },
  roadmap: { name: "성장 로드맵", sub: "4단계 · 단계별 연결 강의 카드", fields: [
    { k: "title", l: "섹션 제목", t: "text" }, { k: "desc", l: "섹션 설명", t: "textarea" },
    { k: "tabs", l: "경력 탭", t: "list", item: "탭", fixed: true, f: [{ k: "t", l: "탭 이름", t: "text" }] },
    { k: "steps", l: "단계 (Step 01 → 04)", t: "list", item: "Step", fixed: true, f: [
      { k: "label", l: "단계 이름 (작은 글씨)", t: "text" }, { k: "name", l: "레벨 이름 (큰 글씨)", t: "text" },
      { k: "chips", l: "함께 보여줄 강의", t: "text", hint: "쉼표로 구분" },
      { sub: "선택 시 아래에 나오는 카드" },
      { k: "card", l: "카드 제목", t: "text" }, { k: "meta", l: "요일 · 기간 · 조건", t: "text" }] },
    { note: "각 단계 옆의 <b>모집중·마감임박·개설 예정</b> 상태 배지는 클래스 관리의 정원·개강일로 자동 계산돼요." }] },
  filters: { name: "상태 탭 · 필터", sub: "탭 이름 · 필터 항목 이름 · 보기 전환", fields: [
    { k: "status", l: "상태 탭", t: "list", item: "탭", fixed: true, f: [{ k: "t", l: "탭 이름", t: "text" }] },
    { k: "selects", l: "필터 기본 항목 (6개)", t: "list", item: "필터", fixed: true, f: [{ k: "t", l: "표시 문구", t: "text" }] },
    { k: "cats", l: "분류 이름", t: "list", item: "분류", fixed: true, f: [{ k: "t", l: "분류 이름", t: "text" }] },
    { k: "reset", l: "필터 초기화 문구", t: "text" },
    { k: "viewA", l: "보기 전환 ① 문구", t: "text" }, { k: "viewB", l: "보기 전환 ② 문구", t: "text" }] },
  curriculum: { name: "디자이너의 정석 영역", sub: "제목 · 설명 · 소개 링크", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "desc", l: "설명", t: "textarea" }, { k: "link", l: "오른쪽 링크 문구", t: "text" },
    { note: `레벨 1~4 카드의 일정·수강료는 <a href="${DASH}">클래스 관리</a>에서 가져와요.` }] },
  rows: { name: "분류별 목록 제목", sub: "단독 특강 · 세미나 · 경영 · 온라인", fields: [
    { k: "list", l: "목록 제목", t: "list", item: "목록", fixed: true, f: [{ k: "t", l: "제목", t: "text" }] },
    { note: `각 목록에 들어가는 클래스 카드는 <a href="${DASH}">클래스 관리</a>의 분류 설정을 따라요.` }] },
  empty: { name: "검색 결과 없음 안내", sub: "조건에 맞는 클래스가 없을 때 보이는 문구", fields: [
    { k: "big", l: "큰 문구", t: "text" }, { k: "desc", l: "설명", t: "textarea" }, { k: "btn", l: "버튼 문구", t: "text" }] },
};

const SEC_DET: Record<string, SectionSchema> = {
  crumb: { name: "상단 경로", sub: "맨 위 \"클래스 / 분류 / 제목\" 경로", fields: [{ k: "root", l: "첫 번째 경로 이름", t: "text" }] },
  tabs: { name: "탭 이름", sub: "상세정보 · 구매평 · 강의 문의 · 환불 규정 안내", fields: [
    { k: "info", l: "탭 ①", t: "text" }, { k: "reviews", l: "탭 ②", t: "text", hint: "뒤에 후기 개수가 자동으로 붙어요" }, { k: "qna", l: "탭 ③", t: "text", hint: "뒤에 질문 개수가 자동으로 붙어요" }, { k: "refund", l: "탭 ④", t: "text" }] },
  info: { name: "상세정보 탭", sub: "상세 이미지 · 이런 분께 · 강사 · 준비물 제목", fields: [
    { k: "ph", l: "상세 이미지가 아직 없을 때 보이는 문구", t: "text" },
    { k: "need", l: "\"이런 분께\" 제목", t: "text" }, { k: "instructor", l: "강사 소개 제목", t: "text" },
    { note: `제목 아래의 내용(체크리스트·커리큘럼·강사·준비물)은 클래스마다 달라서 <a href="${ROUTES.adminNewClass}">클래스 등록</a>에서 입력해요.` }] },
  reviews: { name: "구매평 탭", sub: "제목 · 후기가 없을 때 문구", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "empty", l: "후기가 없을 때 문구", t: "text" }] },
  qna: { name: "강의 문의 탭", sub: "제목 · 질문이 없을 때 문구와 버튼", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "empty", l: "질문이 없을 때 문구", t: "text" }, { k: "emptyBtn", l: "그때 보이는 버튼 문구", t: "text" }] },
  refund: { name: "환불 규정 안내 탭", sub: "제목", fields: [
    { k: "title", l: "제목", t: "text" },
    { note: "표 내용은 푸터의 \"환불 규정\" 창과 같아요. 메인 페이지 › 푸터에서 고치면 함께 바뀌어요." }] },
  buy: { name: "구매 박스 (오른쪽)", sub: "신청·문의 버튼 · 후기 인용 라벨", fields: [
    { k: "apply", l: "신청 버튼 (오프라인·정규 클래스)", t: "text" }, { k: "applyOnline", l: "신청 버튼 (온라인 강의)", t: "text" },
    { k: "ask", l: "문의 버튼", t: "text" }, { k: "quote", l: "후기 인용 라벨", t: "text" },
    { note: "가격·정원·잔여석·일정은 클래스 관리 값이 자동으로 들어와요. 모바일 하단 고정 바의 신청 버튼도 위 문구를 그대로 따라요." }] },
};

const SEC_ABOUT: Record<string, SectionSchema> = {
  pagehead: { name: "페이지 제목", sub: "제목 · 설명", fields: [{ k: "title", l: "페이지 제목", t: "text" }, { k: "desc", l: "설명", t: "textarea" }] },
  tabs: { name: "탭 이름 (5개)", sub: "아카데미 소개 · 강사 소개 · 갤러리 · 오시는 길 · 제휴 문의", fields: [
    { k: "list", l: "탭", t: "list", item: "탭", fixed: true, f: [{ k: "t", l: "탭 이름", t: "text" }] },
    { note: "푸터의 \"강사 소개 · 오시는 길\" 링크가 이 탭들로 바로 연결돼요." }] },
  intro: { name: "인사말", sub: "[아카데미 소개 탭] 환영 문구", fields: [
    { k: "kicker", l: "작은 영문 문구", t: "text" }, { k: "title", l: "큰 제목", t: "textarea", hint: "줄바꿈 가능" }, { k: "lead", l: "굵은 인사 한 줄", t: "text" },
    { k: "paras", l: "본문", t: "list", item: "문단", max: 6, f: [{ k: "p", l: "내용", t: "textarea", hint: PH }] }] },
  introPhoto: { name: "대표 사진", sub: "[아카데미 소개 탭] 큰 사진 · 캡션", fields: [
    { k: "img", l: "사진", t: "image", rec: [1280, 800, "16:10 가로"] }, { k: "caption", l: "사진 위 캡션", t: "text" }] },
  diff: { name: "무엇이 다른가요?", sub: "[아카데미 소개 탭] 3가지 강점", fields: [
    { k: "q", l: "질문 제목", t: "text" },
    { k: "list", l: "강점 3개", t: "list", item: "강점", fixed: true, f: [{ k: "img", l: "사진", t: "image", rec: [640, 800, "4:5 세로"] }, { k: "b", l: "굵은 제목", t: "text" }, { k: "d", l: "설명", t: "text" }] }] },
  price: { name: "합리적인 수강료", sub: "[아카데미 소개 탭] 질문 · 답변 · 사진", fields: [
    { k: "q", l: "질문", t: "text" }, { k: "title", l: "답변 제목", t: "textarea", hint: "줄바꿈 가능" }, { k: "text", l: "설명", t: "textarea", hint: PH },
    { k: "img", l: "사진", t: "image", rec: [800, 600, "4:3 가로"] }] },
  facility: { name: "시설 안내", sub: "[아카데미 소개 탭] 시설 6곳", fields: [
    { k: "title", l: "섹션 제목", t: "text" },
    { k: "list", l: "시설", t: "list", item: "시설", max: 12, f: [{ k: "img", l: "사진", t: "image", rec: [600, 600, "1:1 정사각"] }, { k: "b", l: "이름", t: "text" }, { k: "d", l: "설명", t: "textarea", hint: "줄바꿈 가능" }] }] },
  ifbs: { name: "국제미용과학협회", sub: "[아카데미 소개 탭] 협회 로고 · 소개 · 사진", fields: [
    { k: "logo", l: "협회 로고", t: "image", rec: [600, 126, "가로형 로고 (투명 PNG)"], hint: "로고가 있으면 작은 제목·큰 제목 대신 로고가 보여요" },
    { k: "tag", l: "작은 제목", t: "text" }, { k: "title", l: "큰 제목", t: "textarea", hint: "줄바꿈 가능" },
    { k: "img", l: "사진", t: "image", rec: [800, 600, "4:3 가로"] },
    { k: "paras", l: "본문", t: "list", item: "문단", max: 6, f: [{ k: "p", l: "내용", t: "textarea", hint: PH }] }] },
  welcome: { name: "Welcome to IFBS", sub: "[아카데미 소개 탭] 글로벌 비전 · 사진", fields: [
    { k: "tag", l: "작은 제목", t: "text" }, { k: "title", l: "큰 제목", t: "text" },
    { k: "img", l: "사진", t: "image", rec: [800, 600, "4:3 가로"] },
    { k: "paras", l: "본문", t: "list", item: "문단", max: 6, f: [{ k: "p", l: "내용", t: "textarea", hint: PH }] }] },
  stats: { name: "숫자로 보는 아카데미", sub: "[아카데미 소개 탭] 수치 4개 · 지점 이름", fields: [
    { k: "title", l: "제목", t: "text" },
    { k: "list", l: "수치", t: "list", item: "수치", fixed: true, f: [{ k: "n", l: "숫자", t: "text" }, { k: "l", l: "이름", t: "text" }] },
    { k: "salon", l: "지점 소개 제목", t: "text" }, { k: "region", l: "지역 표시", t: "text", hint: "예: 서울·부산" },
    { k: "branches", l: "지점 이름들", t: "text", hint: "쉼표로 구분" }] },
  quote: { name: "맺음말", sub: "[아카데미 소개 탭] 배경 사진 위 인용 문구", fields: [
    { k: "paras", l: "문구", t: "list", item: "문단", max: 4, f: [{ k: "p", l: "내용", t: "textarea", hint: PH }] }] },
  inst: { name: "강사 소개 탭", sub: "제목 · 강사 카드는 메인 페이지와 같은 데이터", fields: [
    { k: "title", l: "섹션 제목", t: "text" },
    { note: `필터 탭과 강사 카드(사진·이력·소개)는 <a href="#" data-goto="main:instructors">메인 페이지 → 강사 소개</a>와 같은 데이터를 써요. 거기서 고치면 여기도 똑같이 바뀌어요.` }] },
  gallery: { name: "갤러리 탭", sub: "사진 6장 · 캡션", fields: [
    { k: "title", l: "섹션 제목", t: "text" },
    { k: "list", l: "사진", t: "list", item: "사진", max: 12, f: [{ k: "img", l: "사진", t: "image", rec: [640, 800, "4:5 세로"] }, { k: "c", l: "사진 위 캡션", t: "text" }] }] },
  way: { name: "오시는 길 탭", sub: "장소 · 주소 · 전화 · 운영 시간", fields: [
    { k: "title", l: "장소 이름", t: "text" },
    { k: "mapImg", l: "약도 이미지 (선택)", t: "image", rec: [1200, 640, "15:8 가로"], hint: "비우면 안내 문구 자리표시" },
    { k: "mapNote", l: "약도가 없을 때 안내 문구", t: "text" },
    { k: "addr", l: "주소", t: "text", hint: PH }, { k: "tel", l: "전화", t: "text" }, { k: "hours", l: "운영 시간", t: "text", hint: "고정 시간이 없으면 '전화로 확인' 안내 문구" }] },
  partner: { name: "제휴 문의 탭", sub: "제목 · 안내 · 문의 유형 · 버튼", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "lead", l: "안내 문구", t: "textarea" },
    { k: "types", l: "문의 유형 선택지", t: "list", item: "유형", max: 8, f: [{ k: "t", l: "유형 이름", t: "text" }] }, { k: "btn", l: "버튼 문구", t: "text" }] },
};

const SEC_GREETING: Record<string, SectionSchema> = {
  head: { name: "제목 · 인사 · 사진", sub: "영문 제목 · 첫 인사 · 대표 사진", fields: [
    { k: "title", l: "큰 제목", t: "text" }, { k: "hello", l: "첫 인사", t: "textarea", hint: "줄바꿈 가능" },
    { k: "photo", l: "대표 사진", t: "image", rec: [680, 860, "4:5 세로"] }, { k: "photoAlt", l: "사진 설명 (대체 텍스트)", t: "text" },
    { note: "대표 사진은 '제목 · 인사' 영역을 숨겨도 왼쪽에 계속 보여요." }] },
  panel: { name: "직함·이력 박스", sub: "대표 직함과 이력", fields: [
    { k: "list", l: "이력", t: "list", item: "줄", max: 12, f: [{ k: "t", l: "내용", t: "text" }] }] },
  body: { name: "인사말 본문", sub: "소제목 · 문단", fields: [
    { k: "quote", l: "소제목", t: "text" },
    { k: "paras", l: "문단", t: "list", item: "문단", max: 10, f: [{ k: "p", l: "내용", t: "textarea", hint: "줄바꿈 가능" }] }] },
  sign: { name: "서명", sub: "직함 · 서명 이미지", fields: [
    { k: "label", l: "서명 위 직함", t: "text" }, { k: "img", l: "서명 이미지", t: "image", rec: [400, 160, "가로형 · 투명 배경(PNG) 권장"] },
    { k: "alt", l: "서명 설명 (대체 텍스트)", t: "text" }] },
};

const SEC_MY: Record<string, SectionSchema> = {
  pagehead: { name: "페이지 제목", sub: "제목 · 설명", fields: [{ k: "title", l: "페이지 제목", t: "text" }, { k: "desc", l: "설명", t: "textarea" }] },
  profile: { name: "내 프로필 카드", sub: "등급 뱃지 · 수정 버튼", fields: [
    { k: "badge", l: "회원 등급 뱃지", t: "text", hint: "예: 정회원" }, { k: "edit", l: "정보 수정 버튼 글자", t: "text" },
    { note: "이름·이메일·연락처는 로그인한 회원 정보가 자동으로 들어와요." }] },
  tabs: { name: "탭 이름 (5개)", sub: "수강 · 결제 · 온라인 수강 · 취소·환불 · 내 정보", fields: [
    { k: "list", l: "탭", t: "list", item: "탭", fixed: true, f: [{ k: "t", l: "탭 이름", t: "text" }] }] },
  apply: { name: "수강 내역 탭", sub: "제목", fields: [{ k: "title", l: "제목", t: "text" },
    { note: "신청한 클래스 카드(이름·일정·금액·상태)는 신청자 목록에서 자동으로 들어와요." }] },
  pay: { name: "결제 내역 탭", sub: "제목 · 표 머리글", fields: [{ k: "title", l: "제목", t: "text" },
    { k: "th", l: "표 머리글 (6칸)", t: "list", item: "칸", fixed: true, f: [{ k: "t", l: "머리글", t: "text" }] },
    { k: "receipt", l: "영수증 보기 링크 글자", t: "text" },
    { note: "결제 내용은 매출 관리에서 자동으로 들어와요." }] },
  online: { name: "온라인 수강 탭", sub: "제목 · 버튼 · 수강기한 문구", fields: [{ k: "title", l: "제목", t: "text" },
    { k: "btn1", l: "진행 중 강의 버튼", t: "text" }, { k: "btn2", l: "수강 완료 강의 버튼", t: "text" },
    { k: "exp1", l: "수강기한 앞 글자", t: "text" }, { k: "exp2", l: "수강기한 뒤 글자", t: "text", hint: "날짜 뒤에 붙는 말 (예: 까지)" }] },
  claim: { name: "취소·환불 탭", sub: "제목 · 안내 문구 · 신청 버튼", fields: [{ k: "title", l: "제목", t: "text" },
    { k: "lead", l: "안내 문구", t: "textarea" }, { k: "btn", l: "신청 버튼 글자", t: "text" },
    { note: "신청할 수 있는 수강 목록·사유 선택지·신청 상태는 회원 데이터로 자동으로 들어와요. 신청은 관리자가 승인해야 환불이 진행돼요." }] },
  info: { name: "내 정보 탭", sub: "입력칸 이름 · 안내 · 탈퇴 안내", fields: [{ k: "title", l: "제목", t: "text" },
    { k: "l1", l: "1번 입력칸 이름", t: "text" }, { k: "l2", l: "2번 입력칸 이름", t: "text" }, { k: "l3", l: "3번 입력칸 이름", t: "text" },
    { k: "note", l: "정보 변경 안내 문구", t: "textarea", hint: "내 정보 저장 기능이 생기기 전까지 보이는 안내" }, { k: "out", l: "탈퇴 링크 글자", t: "text" },
    { k: "outMsg", l: "탈퇴 확인 팝업 문구", t: "textarea" }] },
};

const SEC_PAY: Record<string, SectionSchema> = {
  flow: { name: "진행 단계 표시줄 (3단계)", sub: "상단에 보이는 ①②③ 이름", fields: [
    { k: "list", l: "단계 이름", t: "list", item: "단계", fixed: true, f: [{ k: "t", l: "이름", t: "text" }] },
    { note: "1단계(클래스 상세)는 클래스 상세 페이지 편집에서 고쳐요. 0원 클래스는 2단계 이름이 '무료 신청'으로 바뀌어요." }] },
  form: { name: "2단계 · 신청·결제 (한 화면)", sub: "입력칸 · 확인 사항 · 요약 박스", fields: [
    { k: "title", l: "신청자 정보 제목", t: "text" },
    { k: "labels", l: "입력칸 이름 (4개)", t: "list", item: "칸", fixed: true, f: [{ k: "t", l: "이름", t: "text" }] },
    { k: "checkTitle", l: "확인 사항 제목", t: "text" },
    { k: "checks", l: "동의 체크 문구 (모두 체크해야 결제 수단이 열려요)", t: "list", item: "문구", fixed: true, f: [{ k: "t", l: "문구", t: "text" }] },
    { k: "totalLabel", l: "금액 라벨", t: "text" }, { k: "btn", l: "결제 수단 여는 버튼 글자", t: "text" }, { k: "freeBtn", l: "0원 클래스 버튼 글자", t: "text" },
    { note: "클래스 이름·일정·금액은 선택한 클래스 정보가 자동으로 들어와요. 첫 번째 체크(선수 과정)는 선수 과정이 있는 클래스에서만 보여요. 가격 옵션이 하나뿐이면 자동으로 골라지고, 여러 개인 클래스만 요약 박스에 고르는 칸이 보여요." }] },
  method: { name: "2단계 · 결제 수단 패널", sub: "수단 이름 · 결제 버튼 · 결제 대기 문구", fields: [
    { k: "title", l: "패널 제목", t: "text" },
    { k: "list", l: "결제 수단 (4개)", t: "list", item: "수단", fixed: true, f: [{ k: "t", l: "수단 이름", t: "text" }, { k: "s", l: "작은 설명", t: "text" }] },
    { k: "btnSuffix", l: "결제 버튼 뒤 글자", t: "text", hint: "앞에 금액이 붙어요 (예: 500,000원 결제하기)" },
    { k: "wait", l: "결제 확인 중 제목", t: "text" }, { k: "waitSub", l: "결제 확인 중 설명", t: "text" },
    { note: "실제 결제 수단 칸은 토스페이먼츠 결제위젯이 그려요. 여기 목록은 미리보기용이에요." }] },
  fail: { name: "결제 실패 화면", sub: "제목 · 안내 · 버튼", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "desc", l: "설명", t: "text", hint: "실제 실패 사유(한도 초과 등)가 자동으로 들어가요" },
    { k: "box", l: "안내 박스", t: "textarea" }, { k: "btn1", l: "첫 번째 버튼", t: "text" }, { k: "btn2", l: "두 번째 버튼", t: "text" }, { k: "note", l: "하단 문의 안내", t: "text" }] },
  done: { name: "3단계 · 신청 완료", sub: "완료 제목 · 안내 목록 · 버튼", fields: [
    { k: "ok", l: "결제 완료 제목", t: "text" }, { k: "pending", l: "입금 대기 제목 (가상계좌)", t: "text" }, { k: "pendingBox", l: "입금 대기 박스 문구", t: "text" },
    { k: "guideTitle", l: "안내 박스 제목", t: "text" },
    { k: "offline", l: "오프라인 클래스 안내", t: "textarea", hint: "한 줄에 하나" },
    { k: "online", l: "온라인 강의 안내", t: "textarea", hint: "한 줄에 하나" },
    { k: "btnMy", l: "마이페이지 버튼", t: "text" }, { k: "btnWatch", l: "온라인 바로 수강 버튼", t: "text" }, { k: "btnList", l: "목록으로 버튼", t: "text" },
    { note: "주문번호·가상계좌·입금기한은 결제 시스템에서 자동으로 들어와요." }] },
};

const SEC_LOGIN: Record<string, SectionSchema> = {
  start: { name: "로그인 첫 화면", sub: "제목 · 카카오 버튼 · 안내 문구", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "lead", l: "설명", t: "text" }, { k: "btn", l: "카카오 버튼 글자", t: "text" },
    { k: "notes", l: "혜택 안내 (3줄)", t: "list", item: "안내", fixed: true, f: [{ k: "t", l: "문구", t: "text" }] },
    { k: "small", l: "하단 작은 안내", t: "text" },
    { note: "카카오 로그인 동의 화면(이름·휴대폰·이메일 요청)은 카카오가 보여주는 화면이라 여기서 고칠 수 없어요." }] },
  profile: { name: "처음 오는 회원 · 정보 확인", sub: "제목 · 안내 · 약관 동의 문구", fields: [
    { k: "title", l: "제목", t: "text" }, { k: "lead", l: "설명", t: "text" },
    { k: "nameNote", l: "이름 칸 아래 안내", t: "text" }, { k: "phoneNote", l: "휴대폰 칸 아래 안내", t: "text" }, { k: "shop", l: "근무 매장 칸 이름", t: "text", hint: "(선택) 표시는 자동으로 붙어요" },
    { k: "agree", l: "약관 동의 문구 (필수 3개 · 선택 1개)", t: "list", item: "문구", fixed: true, f: [{ k: "t", l: "문구", t: "text" }] },
    { k: "btn", l: "가입 버튼 글자", t: "text" },
    { note: "이름·휴대폰 번호는 카카오에서 받아 자동으로 채워져요. 약관 전문 연결과 필수/선택 구분은 개발 단계에서 정해요." }] },
  done: { name: "완료 화면", sub: "가입 완료 · 다시 로그인 · 버튼", fields: [
    { k: "newTitle", l: "가입 완료 제목", t: "text", hint: "{이름} 자리에 회원 이름이 들어가요" }, { k: "newDesc", l: "가입 완료 설명", t: "text" },
    { k: "oldTitle", l: "다시 로그인 제목", t: "text", hint: "{이름} 자리에 회원 이름이 들어가요" }, { k: "oldDesc", l: "다시 로그인 설명", t: "text" },
    { k: "btn1", l: "첫 번째 버튼", t: "text" }, { k: "btn2", l: "두 번째 버튼", t: "text" }] },
};

/** 편집기에 보이는 페이지 — 수강 안내(guide)는 11.12부터 편집기에서 빠졌다 (데이터 DEF_GUIDE·페이지 /guide 는 보관) */
export type EditorPageKey = Exclude<ContentPageKey, "guide">;

export interface PageMeta {
  name: string;
  h1: string;
  sub: string;
  url: string;
  pv: string;
  sec: Record<string, SectionSchema>;
  first: string;
  /** 상단 메뉴·푸터 공통 안내 표시 */
  common?: boolean;
  /** 구성 고정 (순서 변경·숨기기 없음) */
  fixed?: boolean;
  /** 글 입력칸별 'Aa 글자 스타일' 지원 */
  tstyle?: boolean;
}

const HOW = "화면에서 고칠 곳을 클릭하면 오른쪽에 편집 창이 열려요.";

/** 순서 = 편집기 상단 페이지 칩 순서 (프로토타입 11.12) */
export const PAGES: Record<EditorPageKey, PageMeta> = {
  main: { name: "메인 페이지", h1: "페이지 관리 — 메인 페이지", sub: `메인 페이지에 보이는 모든 영역을 여기서 고쳐요. ${HOW}`, url: "visualacademy — 메인", pv: "메인 페이지 화면", sec: SEC_MAIN, first: "hero" },
  list: { name: "클래스 목록", h1: "페이지 관리 — 클래스 목록", sub: `클래스 목록 페이지의 문구와 구성을 고쳐요. 카드 속 일정·정원·수강료는 클래스 관리에서 입력한 값이 자동으로 들어와요. ${HOW}`, url: "visualacademy — 클래스", pv: "클래스 목록 화면", sec: SEC_LIST, first: "pagehead", common: true },
  detail: { name: "클래스 상세", h1: "페이지 관리 — 클래스 상세", sub: `모든 클래스 상세 페이지에 공통으로 쓰는 문구예요. 클래스마다 다른 내용(일정·가격·소개·이미지)은 클래스 등록에서 입력해요. ${HOW}`, url: "visualacademy — 클래스 상세 (예시: 퍼스널 컬러)", pv: "클래스 상세 화면 (예시)", sec: SEC_DET, first: "tabs", common: true, fixed: true },
  about: { name: "아카데미 소개", h1: "페이지 관리 — 아카데미 소개", sub: "아카데미 소개 페이지의 모든 글과 사진을 고쳐요. 5개 탭(소개·강사·갤러리·오시는 길·제휴 문의)의 내용이 모두 들어 있어요. 글 입력칸 오른쪽 'Aa 글자 스타일'로 크기·자간·줄 간격·굵기·정렬도 바꿀 수 있어요.", url: "visualacademy — 아카데미 소개", pv: "아카데미 소개 화면", sec: SEC_ABOUT, first: "intro", common: true, fixed: true, tstyle: true },
  greeting: { name: "대표 인사", h1: "페이지 관리 — 대표 인사", sub: "이유경 대표원장 프로필을 누르면 열리는 대표 인사 페이지예요. 사진·직함·인사말·서명을 고쳐요.", url: "visualacademy — 대표 인사", pv: "대표 인사 화면", sec: SEC_GREETING, first: "head", common: true, fixed: true },
  my: { name: "마이페이지", h1: "페이지 관리 — 마이페이지", sub: "회원이 로그인하면 보는 마이페이지의 문구를 고쳐요. 신청·결제·수강 내용 자체는 회원 데이터가 자동으로 들어와요.", url: "visualacademy — 마이페이지 (예시 회원)", pv: "마이페이지 화면 (예시)", sec: SEC_MY, first: "pagehead", common: true, fixed: true },
  pay: { name: "신청 · 결제", h1: "페이지 관리 — 신청 · 결제", sub: "클래스 신청부터 결제 완료까지 이어지는 화면들의 문구를 고쳐요. 클래스 정보·금액·주문번호는 자동으로 들어와요.", url: "visualacademy — 신청 · 결제 (예시)", pv: "신청 · 결제 화면 (예시)", sec: SEC_PAY, first: "form", fixed: true },
  login: { name: "로그인 · 가입", h1: "페이지 관리 — 로그인 · 가입", sub: "카카오톡으로 로그인하는 화면의 문구를 고쳐요. 일반 회원가입은 없고, 처음 오는 회원은 약관 동의만 하면 가입이 끝나요.", url: "visualacademy — 로그인 (카카오)", pv: "로그인 · 가입 화면 (예시)", sec: SEC_LOGIN, first: "start", common: true, fixed: true },
};

export const EDITOR_KEYS = Object.keys(PAGES) as EditorPageKey[];
