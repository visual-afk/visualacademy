/*
 * 고객용 페이지 콘텐츠 기본값 — 관리자 '디자인 모드(페이지 관리)'에서 편집하는 문구·사진·영역 순서/노출의 원본.
 * 현재 메인 페이지·상단 메뉴·푸터는 이 값을 그대로 읽어 렌더한다.
 * 백엔드 연동 시: GET /api/content/:page 가 '게시된' 콘텐츠를 돌려주고, 없으면 이 기본값을 쓴다.
 */

export type ContentPageKey = "main" | "list" | "detail" | "about" | "greeting" | "guide" | "my" | "pay" | "login";

/** 페이지 콘텐츠: 영역 순서·노출 여부 + 영역별 자유 형식 데이터 (스키마는 admin/design/schemas.ts) */
export interface PageContent {
  order: string[];
  visible: Record<string, boolean>;
  [section: string]: unknown;
}

export const ROADMAP_IMAGES = ["/images/roadmap/step1.jpg", "/images/roadmap/step2.jpg", "/images/roadmap/step3.jpg", "/images/roadmap/step4.jpg"];

export const DEF_MAIN = {
  /* 12.08: 온라인 배너를 프로그램 자리로 올리고, 프로그램은 꺼 둔다 (디자인 모드 "이 페이지에 보이기") */
  order: ["nav", "hero", "roadmap", "recruit", "online", "programs", "instructors", "reviews", "salon", "footer"],
  visible: { nav: true, hero: true, roadmap: true, recruit: true, programs: false, online: true, instructors: true, reviews: false, salon: true, footer: true },
  nav: { logo: "비주얼아카데미", links: [{ label: "클래스" }, { label: "온라인 강의" }, { label: "아카데미 소개" }], cta: "상담 신청" },
  hero: {
    eyebrow: "비주얼아카데미", title: "어떤 수업을 찾으세요? 고민을 적으면 바로 찾아드려요.", placeholder: "예) 복구매직 어떻게 배우나요?",
    badges: [{ t: "내 단계에 맞춰 배우는 레벨 1~4" }, { t: "7개 지점 비주얼살롱의 현직 강사진" }],
  },
  roadmap: {
    title: "나에게 맞는 성장 로드맵", desc: "경력을 고르면 추천 단계를 알려드려요. 단계를 누르면 들을 수 있는 수업이 나와요.",
    tabs: [{ t: "1년 미만" }, { t: "1~3년" }, { t: "3년 이상" }],
    steps: [
      { name: "초보 디자이너", desc: "아직 손이 서툴고 기본기부터\n제대로 다지고 싶은 분", img: ROADMAP_IMAGES[0], cls: "1레벨 교육 : 헤어디자이너의 첫 스텝!", meta: "4회차 · 10회차 중 선택", chips: "" },
      { name: "중급 디자이너", desc: "기본은 되지만 어려운 모발과\n시술 앞에서 자신이 없는 분", img: ROADMAP_IMAGES[1], cls: "2레벨 교육 : 디자이너다운 감각을 키워요", meta: "4회차 · 10회차 중 선택", chips: "" },
      { name: "고급 디자이너", desc: "어떤 손님이 와도 흔들림 없는 실력으로\n지명 고객을 늘리고 싶은 분", img: ROADMAP_IMAGES[2], cls: "3레벨 교육 : 스타일 마스터", meta: "4회차 · 10회차 중 선택", chips: "" },
      { name: "오토 사장", desc: "내 매장을 열었거나, 시술에서 벗어나\n운영으로 성장하고 싶은 분", img: ROADMAP_IMAGES[3], cls: "4레벨 교육 : 프로페셔널 디자이너로 도약하는 마지막 관문", meta: "4회차 · 10회차 중 선택", chips: "미용 경영의 신, 이천플랜" },
    ],
  },
  /* 12.08: 제목 VISUAL CLASS · 설명 없음. 카드 한 줄 글은 강의마다 (lines: 강의 id → 글, 30자) */
  recruit: { title: "VISUAL CLASS", desc: "", count: "3", rule: "imminent", lines: {} as Record<string, string> },
  programs: {
    title: "프로그램", desc: "배우고 싶은 방향에 맞춰 골라 보세요.",
    cards: [
      { title: "디자이너의 정석", desc: "기본기부터 차근차근, 레벨 1에서 4까지 이어서 배워요.", chips: "레벨 1~4", link: "정석" },
      { title: "단독 특강", desc: "필요한 기술만 골라서 집중해 배워요.", chips: "골라 듣기", link: "특강" },
      { title: "경영 · 컨설팅", desc: "매장 운영과 매출이 고민인 원장님을 위한 수업이에요.", chips: "", link: "경영" },
    ],
  },
  online: {
    tag: "ONLINE", title: "시간이 안 맞아도, 온라인으로", desc: "이천플랜과 미용 경영의 신을 원하는 시간에, 어디서든 들을 수 있어요.",
    feats: "", btn: "온라인 강의 보기", priceName: "이천플랜", price: "1,800,000원",
  },
  /*
   * 강사 슬라이더 — 목록 순서 = '전체' 탭 순서. cats(쉼표)가 분류 탭, '레벨교육' 분류는 카드에 '레벨 전문 강사'로 표시.
   * career·career2·intro는 줄바꿈으로 구분, **글자**는 굵게(소개는 형광펜). link가 있으면 카드 전체가 프로필로 연결.
   */
  instructors: {
    title: "강사 소개", desc: "현장에서 일하는 원장과 디자이너가 직접 가르쳐요.",
    cats: "레벨교육, 어프로치·연화, 모발과학, 온라인 클래스",
    levelOrder: "리현, 준모, 창민, 성실, 호승",
    list: [
      { name: "이유경", role: "대표원장", img: "/images/instructors/lee-yukyung.jpg", insta: "", cats: "온라인 클래스", tags: "미용 경영의 신, 월 2000플랜", career: "", career2Title: "", career2: "", intro: "", link: "/about/greeting" },
      { name: "순돌", role: "이사 · 원장", img: "/images/instructors/soondol.jpg", insta: "visual_soondol", cats: "모발과학", tags: "",
        career: "",
        career2Title: "",
        career2: "",
        intro: "", link: "" },
      { name: "지성", role: "원장", img: "/images/instructors/jiseong.jpg", insta: "", cats: "어프로치·연화", tags: "레이어드컷&리프컷, 하이퍼포머전략",
        career: "비주얼살롱 창립멤버\n**현)비주얼살롱 마곡나루점 원장**\n개인 순수 매출 6000만 원 이상\n복구 시술 7500건 진행\n비엠모리스 강의\n스타일마스터 강사\n미용 경력 17년 차",
        career2Title: "", career2: "",
        intro: "복구의신 지성원장 입니다 손상모가 점점 많아지는 시대에\n손상모 연화를 하지 못한다면 살아남을 수 없습니다.\n**쉽고 간단한 이론으로 연화의 정점에 이를 수 있게 도와드리겠습니다.**", link: "" },
      { name: "호승", role: "원장", img: "/images/instructors/hoseung.jpg", insta: "", cats: "레벨교육", tags: "퍼스널컬러",
        career: "**비주얼살롱 창시멤버**\n**현)비주얼살롱 성수점 4호점 원장**\n**현)비주얼살롱 본점 원장**\n(주)비주얼랩 인사 담당.\n비주얼 아카데미 2레벨 강사\n현)퍼스널컬러 강사\n현)컬러강사\nKBP 퍼스널컬러 연구소\n뷰티 퍼스널 컨설턴트 과정 수료\n퍼스널 컬러 전문가 과정 수료\n퍼스널 컬러 교육지도사 과정 수료\n국제미용과학협회 정회원\n퓨어모션 제품 기획",
        career2Title: "", career2: "",
        intro: "한 끗 차이로 이미지를 바꾸는 법!\n**개인에게 어울리는 컬러를 쉽게 알 수 있는 기초부터 알려드립니다!**", link: "" },
      { name: "리현", role: "실장", img: "/images/instructors/rihyun.jpg", insta: "", cats: "레벨교육", tags: "롱·중단발 레이어, 복구매직",
        career: "L'Oréal Professional 컬러 디플로마 수료\nSHISEIDO Professional 컬러 디플로마 수료\nBOFS Science Basic Cut 과정 수료\n경인여자대학교 iBelle 헤어과 졸업\nVISUAL SALON 마곡나루점 실장\nVISUAL ACADEMY 레벨 과정 강사",
        career2Title: "", career2: "",
        intro: "롱·중단발 레이어 디자인 전문으로,\n**형태와 무게, 움직임의 원리를 이해**하는 교육을 지향합니다.\n정해진 공식을 따라가기보다 **고객이 가진 장점을 디자인으로 풀어내고**\n**스스로 판단하고 응용**할 수 있는 디자이너로 성장하도록 돕겠습니다.", link: "" },
      { name: "창민", role: "원장", img: "/images/instructors/changmin.jpg", insta: "", cats: "레벨교육", tags: "블랑컷, 레이어드 컷",
        career: "VIDAL SASSON Academy ABC CUT 수료\nVIDAL SASSON Color 수료\nJUNO Academy diploma 수료\nBaleyage color 수료 (염색)\nJUNO 하이드로펌 수료 (펌)\nEXLOOP 증모술 수료\nAir painting 수료 (라인 or 달모보완)\nKAIJUNG Teaching 수료\nOho (전) 대표원장\nVISUALSALON 서초방배점 (현) 대표원장\nVISUALSALON 아카데미 강사재직중",
        career2Title: "", career2: "",
        intro: "안녕하세요!\n고객님의 일상에 특별한 변화를 더해드리는 김창민 원장입니다.\n**블랑컷, 레이어드 컷부터 전문적인 시술까지,**\n**손질은 편하면서도 가장 빛나는 스타일을 찾아드립니다.**\n지속적인 연구와 아카데미 강의 경험을 바탕으로,\n믿고 맡길 수 있는 최상의 헤어 디자인을 경험해 보세요.", link: "" },
      { name: "성실", role: "원장", img: "/images/instructors/seongsil.jpg", insta: "", cats: "레벨교육", tags: "시니어컷, 숏컷",
        career: "KPC 퍼스널컬러 전문가 과정 수료\nCS 고객관리전문가 1·2급 수료\nDAMO Scalp & Hair Loss Course 수료 (두피&탈모 전문 과정)\nBrand Shop Manager (13Years) (서비스·고객관리 전문가)\n권홍아카데미 압구정본점 강사\nVISUALSALON 사가정점 대표원장\nVISUAL Academy 레벨 과정 강사",
        career2Title: "", career2: "",
        intro: "시니어컷과 숏컷 전문으로,\n기술을 가르치는 강사가 아닌,\n생각하는 디자이너를 만드는 교육을 지향합니다.\n고객의 이미지와 **라이프스타일을 분석하고**\n**디자인으로 연결하는 실전 중심의 교육**을 진행합니다.", link: "" },
      { name: "준모", role: "디자이너", img: "/images/instructors/junmo.jpg", insta: "", cats: "레벨교육", tags: "약성곱슬매직, 숏컷",
        career: "",
        career2Title: "", career2: "",
        intro: "", link: "" },
    ],
  },
  reviews: {
    title: "수강생 후기", desc: "먼저 들어 본 수강생들의 이야기예요.",
    list: [
      { q: "모발과학 너무 좋은 교육입니다. 실무에 바로 적용할 수 있었어요.", a: "양스헤어", course: "디자이너의 정석", sub: "수강생 · 헤어 디자이너" },
      { q: "교육비가 부담이었는데 첫 주차부터 오히려 값지다고 느꼈습니다.", a: "손수인", course: "디자이너의 정석", sub: "수강생 · 헤어 디자이너" },
      { q: "궁금한 부분, 어려운 부분을 교육이 끝난 후에도 물어보면 답을 주셔서 좋았어요.", a: "수강생", course: "수강 후기", sub: "수강생 · 헤어 디자이너" },
    ],
  },
  salon: { tag: "VISUAL SALON", title: "비주얼살롱 7개 지점", desc: "서울과 부산에 있어요. 가까운 지점을 찾아보세요.", regions: "서울, 부산", btn: "지점 찾기" },
  footer: {
    desc: "모발과학을 기반으로 한 헤어 전문가 교육 기관",
    cols: [
      { h: "아카데미", links: "아카데미 소개, 대표 인사, 강사 소개, 오시는 길" },
      { h: "이용 안내", links: "환불 규정" },
      { h: "관련 사이트", links: "비주얼살롱 ↗, 트리필드 ↗" },
    ],
    /* 사업자 정보 (11.17 실제 정보 7개) — 내용이 빈 항목은 표시하지 않음 */
    biz: [
      { k: "상호", v: "(주)비주얼뷰티" }, { k: "대표", v: "이유경" }, { k: "이메일", v: "visual7452@gmail.com" }, { k: "연락처", v: "010-2755-7452" },
      { k: "사업자등록번호", v: "652-81-03393" }, { k: "통신판매업신고번호", v: "2025-서울강남-00136" },
      { k: "주소", v: "서울 강남구 언주로 622 (논현동, 구암빌딩) 스퀘어논현 1층" },
    ],
    copy: "Copyright ⓒ 2026 비주얼아카데미 미용학원. All rights reserved.",
    /* 푸터 '환불 규정'을 누르면 뜨는 안내 창 (모든 페이지 공통) */
    rfTitle: "환불 규정",
    rfTh: [{ t: "구분" }, { t: "환불 기준" }, { t: "환불 비율" }],
    rfCats: [
      { name: "정규 레벨 과정", sub: "(디자이너의 정석)", rows: [{ c: "개강 7일 전까지", r: "100% 환불" }, { c: "개강 6~4일 전", r: "90% 환불" }, { c: "개강 3~1일 전", r: "50% 환불" }, { c: "개강 당일부터", r: "환불 불가" }] },
      { name: "단독 특강 · 세미나", sub: "(1일 과정)", rows: [{ c: "개강 7일 전까지", r: "100% 환불" }, { c: "개강 6~4일 전", r: "90% 환불" }, { c: "개강 3~1일 전", r: "50% 환불" }, { c: "개강 당일부터", r: "환불 불가" }] },
      { name: "온라인 강의", sub: "", rows: [{ c: "시청 시작 전", r: "100% 환불" }, { c: "시청을 시작한 뒤", r: "환불 불가" }] },
    ],
    rfNoteTitle: "안내",
    rfNote: "위 환불 규정은 전자상거래 등에서의 소비자보호에 관한 법률 등 관련 법령에 따라 운영돼요. 천재지변, 강사·시설 사정 등 학원 귀책 사유로 인한 휴강·폐강 시에는 규정과 무관하게 전액 환불돼요.\n환불 신청은 마이페이지 또는 카카오채널을 통해 접수하며, 신청일로부터 영업일 기준 3~5일 이내 처리돼요.",
  },
};
export type MainContent = typeof DEF_MAIN;

export const DEF_LIST = {
  order: ["pagehead", "roadmap", "filters", "curriculum", "rows", "empty"],
  /* 12.08: 로드맵은 꺼 둔다 (단계 타이틀부터 다시 정의할 예정). 꺼지면 카드의 STEP 라벨도 같이 숨김 */
  visible: { pagehead: true, roadmap: false, filters: true, curriculum: true, rows: true, empty: true },
  /** 메뉴 "온라인 강의"(/classes?cat=온라인) 페이지의 "4단계 로드맵" 스위치 — 클래스 목록과 따로 */
  onlineRoad: false,
  pagehead: { title: "클래스", desc: "지금 열려 있는 클래스와 곧 시작하는 클래스를 한눈에 확인하세요.", placeholder: "클래스명으로 검색", btn: "검색" },
  roadmap: {
    title: "나에게 맞는 성장 로드맵", desc: "레벨·특강·온라인강의가 어느 단계에 속하는지 그래프에서 바로 확인하세요. 색이 짙을수록 상위 단계예요.",
    tabs: [{ t: "1년 미만" }, { t: "1~3년" }, { t: "3년 이상" }],
    steps: [
      { label: "초보", name: "레벨 1", chips: "", card: "STEP 1 · 초보 — 디자이너의 정석 레벨 1", meta: "월요일반 · 10주 · 강남 본원" },
      { label: "중급", name: "레벨 2", chips: "", card: "STEP 2 · 중급 — 디자이너의 정석 레벨 2", meta: "화요일반 · 10주 · 레벨1 수료 필요" },
      { label: "고급", name: "레벨 3", chips: "손상모 연화 노하우", card: "STEP 3 · 고급 — 디자이너의 정석 레벨 3", meta: "수요일반 · 10주 · 레벨2 수료 필요" },
      { label: "오토 사장", name: "레벨 4", chips: "창업·경영 컨설팅, 미용 경영의 신 (온라인), 월 2000플랜 (온라인)", card: "STEP 4 · 오토 사장 — 디자이너의 정석 레벨 4", meta: "목요일반 · 10주 · 레벨3 수료 필요" },
    ],
  },
  /* 12.08: "상태" 줄 → "클래스" 줄 4개 버튼, 필터 줄 삭제, 보기 ② "클래스 전체 보기" */
  filters: {
    label: "클래스",
    cats: [{ t: "디자이너 레벨 강의" }, { t: "원데이클래스" }, { t: "모발과학" }, { t: "온라인강의" }],
    viewA: "레벨별로 보기", viewB: "클래스 전체 보기",
  },
  curriculum: { title: "디자이너의 정석 — 레벨 1부터 4까지", desc: "레벨 순서대로 이어지는 정규 커리큘럼이에요. 지금 열려 있는 레벨부터 신청할 수 있어요.", link: "전체 커리큘럼 소개 보기 ›" },
  rows: { list: [{ t: "단독 특강" }, { t: "세미나" }, { t: "경영·컨설팅" }, { t: "온라인 강의" }] },
  empty: { big: "조건에 맞는 클래스를 찾지 못했어요", desc: "필터를 조정하시거나, 원하는 클래스를 상담으로 문의해보세요.", btn: "필터 초기화하고 전체 보기" },
};

export const DEF_DET = {
  order: ["crumb", "tabs", "info", "reviews", "qna", "refund", "buy"],
  visible: { crumb: true, tabs: true, info: true, reviews: true, qna: true, refund: true, buy: true },
  crumb: { root: "클래스" },
  tabs: { info: "상세정보", reviews: "구매평", qna: "강의 문의", refund: "환불 규정 안내" },
  info: { ph: "상세페이지 이미지 영역", need: "이런 분께 필요해요", instructor: "강사 소개", prep: "준비물 안내" },
  reviews: { title: "수강생 후기", empty: "아직 등록된 구매평이 없어요" },
  qna: { title: "강의 문의", empty: "아직 등록된 문의가 없어요", emptyBtn: "카카오채널로 문의하기" },
  refund: { title: "환불 규정 안내" },
  buy: { apply: "신청하기", applyOnline: "바로 수강 신청", ask: "강의 문의하기", quote: "수강생 후기" },
};

export const DEF_ABOUT = {
  order: ["pagehead", "tabs", "intro", "introPhoto", "diff", "price", "facility", "ifbs", "welcome", "stats", "quote", "inst", "gallery", "way", "partner"],
  visible: { pagehead: true, tabs: true, intro: true, introPhoto: true, diff: true, price: true, facility: true, ifbs: true, welcome: true, stats: true, quote: true, inst: true, gallery: true, way: true, partner: true },
  pagehead: { title: "아카데미 소개", desc: "모발 과학을 기반으로 헤어 전문가를 길러내는 비주얼아카데미를 소개합니다." },
  tabs: { list: [{ t: "아카데미 소개" }, { t: "강사 소개" }, { t: "갤러리" }, { t: "오시는 길" }, { t: "제휴 문의" }] },
  intro: {
    kicker: "WELCOME TO VISUAL ACADEMY", title: "예술과 사랑이 만나는 곳,\n비주얼아카데미입니다.", lead: "비주얼 아카데미에 오신 것을 진심으로 환영합니다.",
    paras: [
      { p: "우리는 단순히 기술을 가르치는 교육 기관을 넘어, 사랑으로 동행자를 섬기는 곳입니다. 미용이라는 아름다운 예술 안에서 여러분의 여정에 함께할 수 있음을 큰 영광으로 생각합니다." },
      { p: "비주얼 아카데미는 일회성 교육으로 끝나는 곳이 아닙니다. 우리는 여러분의 평생 동반자가 되어, 미용 인생의 모든 순간을 함께하며 성장하고자 합니다. 처음 미용을 시작하는 날부터, 그리고 나아가 위기와 도전 속에서 여러분이 도움과 힘을 필요로 할 때마다 든든한 존재가 되어드리고 싶습니다." },
    ],
  },
  introPhoto: { caption: "비주얼아카데미 강남 본원", img: "/images/about/desk.jpg" },
  diff: {
    q: "비주얼아카데미는 무엇이 다른가요?",
    list: [
      { img: "/images/about/studio-a.jpg", b: "현장에서 검증된 커리큘럼과 함께", d: "감이 아닌 데이터로 설명하는 시술 기준을 가르쳐요" },
      { img: "/images/about/ceo.jpg", b: "원장님들과 함께 고민해", d: "매출로 이어지는 실전 경영 노하우를 담아내는 설계" },
      { img: "/images/about/studio-b.jpg", b: "각 분야의 숙련된 강사진과", d: "다양한 케이스를 직접 실습하며 완성도를 확인" },
    ],
  },
  price: { q: "Q. 합리적인 수강료, 어떻게 가능한가요?", title: "비주얼살롱 7개 지점을 직접\n운영하기에 가능합니다.", text: "현장에서 검증하지 않은 커리큘럼은 만들지 않아요. 매장을 직접 운영하며 얻은 데이터와 노하우로 군더더기 없는 교육을 설계해, 합리적인 수강료를 유지할 수 있습니다.", img: "/images/about/lounge.jpg" },
  facility: {
    title: "시설 안내",
    list: [
      { img: "/images/about/studio-a.jpg", b: "프로페셔널 스튜디오 A", d: "넓고 트인 공간으로 최대 40명\n프로젝터, 전자칠판, 샴푸대, 시술 트레이, 이동식 거울, 바닥 콘센트 등 완비" },
      { img: "/images/about/studio-b.jpg", b: "프로페셔널 스튜디오 B", d: "그룹 수업, 집중 가능한 공간으로 최대 20명\n전자 칠판, 샴푸대, 시술 트레이, 이동식 거울, 바닥 콘센트 등 완비" },
      { img: "/images/about/lounge.jpg", b: "라운지 / 셀프바", d: "안락한 휴게 공간" }, { img: "/images/about/locker.jpg", b: "프라이빗 락커", d: "36개의 개인 보관함" },
      { img: "/images/about/meeting.jpg", b: "미팅룸 / CEO룸", d: "상담·회의 전용 공간" }, { img: "/images/about/desk.jpg", b: "데스크(인포메이션)", d: "수강생들에게 정보를 제공하는 공간. 교육 프로그램, 일정, 수업 내용 안내. 재료 구매." },
    ],
  },
  ifbs: {
    tag: "국제미용과학협회", title: "International Society of\nBeauty Sciences", logo: "/images/brand/ifbs.png", img: "/images/about/ifbs.jpg",
    paras: [
      { p: "IFBS 국제미용과학협회는 미용과학을 연구하고, 선진 미용문화를 선도하는 **국내 최고 수준의 종합 뷰티 과학 협회**입니다. 저희 협회는 최신 미용 과학 기술을 연구하며, 이를 바탕으로 미용 산업의 발전에 기여하고 있습니다." },
      { p: "또한, 과학적 근거에 기반한 미용 기술을 지속적으로 개발하여 **미용인들의 역량을 강화하고 있습니다.** 더불어, 미용 산업의 혁신을 목표로 권위 있는 학회 및 단체들과의 제휴와 교류를 통해 **대한민국 뷰티 산업에 새로운 패러다임을 제시합니다.**" },
      { p: "**IFBS**는 최신 미용 과학 기술과 트렌드를 연구하고, 이를 교육하며, 국내외 미용 전문가들과 협력하여 **한국 미용 산업의 글로벌 리더십을 확립하고자 합니다.**" },
    ],
  },
  welcome: {
    tag: "글로벌 뷰티 산업의 미래", title: "Welcome to IFBS", img: "/images/about/certificate.jpg",
    paras: [
      { p: "IFBS는 지속적이고 과학적인 연구개발을 통해 미래 지속성장형 뷰티 연구소의 기반을 구축하고 있습니다. 세계적인 모발 과학 기술 역량을 강화하며, 선진 미용인을 위한 투자를 확대하여 미래 경쟁력을 선도하는 데 주력하고 있습니다." },
      { p: "비주얼 뷰티 아카데미를 중심으로 국제미용과학협회 및 해외 파트너사 연구소와의 글로벌 네트워크를 확장하여, 세계적인 연구개발과 미용 산업 혁신을 이끌어 가고 있습니다. IFBS의 끊임없는 도전과 혁신은 글로벌 뷰티 산업의 미래를 이끌어 나갈 것입니다." },
    ],
  },
  stats: {
    /* 12.04 — 근거 없는 누적 수치(수강생·원장·연차) 대신 확인 가능한 숫자만 */
    title: "비주얼아카데미 한눈에 보기",
    list: [{ n: "7개", l: "비주얼살롱 지점" }, { n: "40명", l: "스튜디오 A 최대 인원" }, { n: "20명", l: "스튜디오 B 최대 인원" }, { n: "36개", l: "개인 락커" }],
    salon: "비주얼살롱 7개 지점과 함께합니다", region: "서울·부산",
    branches: "사가정1호점, 사가정2호점, 마곡나루점, 성수점, 강남신사점, 서면전포점, 서초방배점",
  },
  quote: {
    paras: [
      { p: "우리가 전하는 것은 단순한 기술이 아니라, 함께 걸어가는 여정입니다. 여러분이 걸어가는 길에 있어 **비주얼 뷰티**는 언제나 신뢰할 수 있는 동반자가 될 것을 약속드립니다. 여러분이 마주할 아름다움의 세계에서, **비주얼아카데미**는 변함없는 지원과 격려를 아끼지 않겠습니다." },
      { p: "**미용 인생의 매 순간, 우리는 여러분 곁에 있겠습니다.**\n여러분의 열정이 빛날 수 있도록, 함께 걸어가며 그 길을 더욱 아름답게 빚어내겠습니다." },
    ],
  },
  /** 강사 목록·분류 탭은 메인 페이지 강사 소개(DEF_MAIN.instructors)를 그대로 쓴다 — 여기서는 제목만 */
  inst: { title: "비주얼아카데미 강사진" },
  gallery: {
    title: "아카데미 공간 & 수업 현장",
    list: [{ img: "/images/about/studio-a.jpg", c: "프로페셔널 스튜디오 A" }, { img: "/images/about/studio-b.jpg", c: "프로페셔널 스튜디오 B" }, { img: "/images/about/lounge.jpg", c: "라운지 & 셀프바" }, { img: "/images/about/locker.jpg", c: "프라이빗 락커" }, { img: "/images/about/ceo.jpg", c: "미팅룸 / CEO룸" }, { img: "/images/about/certificate.jpg", c: "IFBS 협회 인증 현장" }],
  },
  /* 12.08: 지도는 네이버 지도(키 발급 전에는 길찾기 버튼) · 연락처는 카카오채널 · 운영 시간 → 방문 상담 */
  way: { title: "비주얼아카데미 강남 본원", mapImg: "", mapNote: "네이버 지도에서 길찾기", addr: "**서울 강남구 언주로 622** (논현동, 구암빌딩) 1층 · 언덕 위, 1층", telLabel: "카카오채널", tel: "비주얼아카데미미용학원 (010-2755-7452)", hoursLabel: "방문 상담", hours: "카카오채널로 문의 주세요" },
  partner: {
    title: "제휴 · 가맹 문의", lead: "매장 제휴, 가맹 개설, 교육 협업 등 궁금하신 점을 남겨주시면 담당자가 확인 후 연락드려요.",
    types: [{ t: "가맹 개설 문의" }, { t: "교육 제휴 문의" }, { t: "기업 단체 교육 문의" }, { t: "기타" }], btn: "문의 남기기",
  },
};

export type AboutContent = typeof DEF_ABOUT;

/** 대표 인사 (11.12) — 헤더 → 경력 패널 → 본문 → 서명. 아카데미 소개·푸터에서 연결 */
export const DEF_GREETING = {
  order: ["head", "panel", "body", "sign"],
  visible: { head: true, panel: true, body: true, sign: true },
  head: { title: "A Message from Our CEO", hello: "반갑습니다.\n비주얼 아카데미 이유경 대표입니다.", photo: "/images/greeting/ceo.jpg", photoAlt: "비주얼아카데미 이유경 대표" },
  panel: {
    list: [
      { t: "㈜비주얼뷰티 대표이사" }, { t: "㈜비주얼랩 대표이사" }, { t: "비주얼 아카데미 대표원장" }, { t: "비주얼살롱 대표원장" },
      { t: "퓨어모션 코스메틱 브랜드 론칭" }, { t: "트리필드 프로페셔널 브랜드 론칭" }, { t: "최신 모발과학 도서 저자" },
    ],
  },
  body: {
    quote: "\"사랑(Agape)\"",
    paras: [
      { p: "우리는 사랑을 뷰티 디자인의 필수 요소로 여깁니다." },
      { p: "타인을 귀중히 여기고 배려하는 사랑의 마음은\n고객의 니즈를 깊이 반영하는 과정과 다르지 않습니다." },
      { p: "비주얼 뷰티 그룹의 사명은 편견 없이\n타인의 아름다움을 사랑하는 뷰티 아티스트,\n그리고 세상을 밝히는 경영인을 양성하는 것입니다." },
      { p: "우리는 \"사랑(Agape)\"의 경영 철학을 통해\n이타적인 동행자들이 모인 공간을 만들고,\n구성원과 고객 모두가 지속 가능한 행복을\n실현할 수 있도록 노력하고 있습니다." },
    ],
  },
  sign: { label: "비주얼 살롱 아카데미 대표", img: "/images/greeting/signature.png", alt: "이유경 서명" },
};
export type GreetingContent = typeof DEF_GREETING;

export const DEF_GUIDE = {
  order: ["pagehead", "tabs", "proc", "faq"],
  visible: { pagehead: true, tabs: true, proc: true, faq: true },
  pagehead: { title: "수강 안내", desc: "신청부터 수료까지 궁금한 점을 한 곳에서 확인하세요." },
  tabs: { list: [{ t: "수강 절차" }, { t: "자주 묻는 질문" }] },
  proc: {
    title: "신청부터 수료까지, 이렇게 진행돼요",
    steps: [
      { t: "클래스 둘러보기", d: "정규 레벨 과정, 단독 특강, 온라인 강의 중 원하는 클래스를 확인하세요. 클래스 상세 페이지에서 일정·장소·수강료를 바로 볼 수 있어요.", notes: "" },
      { t: "상담 신청 (선택)", d: "어떤 과정이 나에게 맞을지 모르겠다면, 상담 신청으로 먼저 안내받을 수 있어요.", notes: "" },
      { t: "신청서 작성", d: "이름, 연락처, 근무 매장(선택) 등 기본 정보를 입력하고 환불 규정 및 이용약관에 동의해요.", notes: "" },
      { t: "결제", d: "신용카드, 실시간 계좌이체, 무통장입금 중 원하는 방법으로 결제를 진행해요.", notes: "" },
      { t: "수강 확정 안내", d: "결제가 완료되면 신청 내역을 문자와 카카오 알림톡으로 안내드려요.", notes: "오프라인 | 개강 전 일정·준비물 안내를 다시 한 번 보내드려요\n온라인 | 결제 즉시 마이페이지에서 강의를 바로 시청할 수 있어요" },
      { t: "수강 시작", d: "오프라인은 개강일에 맞춰 본원으로 방문해주시고, 온라인은 원하는 시간에 자유롭게 학습을 시작하시면 돼요.", notes: "" },
      { t: "수료증 발급", d: "과정별 출석률(오프라인) 또는 수강 완료율(온라인) 기준을 충족하면 수료증이 발급돼요.", notes: "" },
    ],
  },
  faq: {
    groups: [
      { g: "신청 · 결제", items: [
        { q: "비전공자도 수강할 수 있나요?", a: "네, 클래스마다 \"비전공자 가능\" 여부가 표시돼 있어요. 입문 과정은 기초 이론부터 차근차근 안내해드려요." },
        { q: "결제 수단은 무엇이 있나요?", a: "신용카드, 실시간 계좌이체, 무통장입금을 지원해요. 무통장입금은 입금 확인 후 신청이 확정돼요." },
        { q: "세금계산서 발행이 가능한가요?", a: "사업자 회원은 결제 후 마이페이지에서 세금계산서를 신청할 수 있어요. 신청일 기준 익월 10일까지 발행돼요." },
      ] },
      { g: "수강 관련", items: [
        { q: "개인 사정으로 결석하면 어떻게 되나요?", a: "정규 과정은 다음 기수 동일 회차에 보강 참여가 가능해요. 단회차 특강은 보강이 제공되지 않아요." },
        { q: "온라인 강의는 몇 번이나 볼 수 있나요?", a: "수강 기간 내에는 횟수 제한 없이 반복해서 볼 수 있어요." },
        { q: "정원이 마감되면 신청할 수 없나요?", a: "정원이 마감된 클래스는 개설 대기 신청을 해두시면, 추가 기수가 열릴 때 가장 먼저 안내해드려요." },
      ] },
      { g: "환불 · 변경", items: [
        { q: "신청한 클래스를 취소하고 싶어요", a: "마이페이지 > 신청 내역에서 직접 취소 신청할 수 있어요. 환불 비율은 화면 맨 아래 '환불 규정'을 눌러 확인해주세요." },
        { q: "다른 기수로 일정을 변경할 수 있나요?", a: "개강 3일 전까지는 1회에 한해 다른 기수로 일정 변경이 가능해요. 카카오채널로 문의해주세요." },
      ] },
      { g: "수료증", items: [
        { q: "수료증은 모든 과정에서 발급되나요?", a: "정규 레벨 과정과 일부 온라인 강의는 수료증이 발급돼요. 단회차 특강은 참가확인증이 제공돼요. 클래스 상세 페이지의 \"수료증 발급\" 여부를 확인해주세요." },
      ] },
    ],
  },
};

export const DEF_MY = {
  order: ["pagehead", "profile", "tabs", "apply", "pay", "online", "claim", "info"],
  visible: { pagehead: true, profile: true, tabs: true, apply: true, pay: true, online: true, claim: true, info: true },
  pagehead: { title: "마이페이지", desc: "수강 내역, 결제 내역, 온라인 수강을 한눈에 확인하세요." },
  profile: { badge: "정회원", edit: "정보 수정" },
  tabs: { list: [{ t: "수강 내역" }, { t: "결제 내역" }, { t: "온라인 수강" }, { t: "취소·환불" }, { t: "내 정보" }] },
  apply: { title: "수강 내역" },
  pay: { title: "결제 내역", th: [{ t: "결제일" }, { t: "상품명" }, { t: "결제수단" }, { t: "상태" }, { t: "금액" }, { t: "영수증" }], receipt: "영수증" },
  online: { title: "온라인 수강", btn1: "이어보기", btn2: "다시보기", exp1: "", exp2: "까지 시청 가능" },
  claim: { title: "취소 · 환불 신청", lead: "취소하거나 환불받을 수강을 골라 신청해 주세요. 바로 취소되지 않고, 관리자 확인 후 승인해 드려요.", btn: "취소·환불 신청하기" },
  info: { title: "내 정보", l1: "이름", l2: "이메일", l3: "휴대폰 번호", note: "이름·휴대폰 번호는 아직 여기서 바꿀 수 없어요. 바뀐 정보가 있으면 카카오채널로 알려주세요.", out: "회원 탈퇴", outMsg: "탈퇴하면 수강 이력과 수강권한이 모두 삭제되며 복구할 수 없어요. 진행 중인 수강이 있으면 먼저 정리가 필요해요." },
};

export const DEF_PAY = {
  order: ["flow", "form", "method", "fail", "done"],
  visible: { flow: true, form: true, method: true, fail: true, done: true },
  /* 12.04 시안: 4단계 → 3단계 (신청 정보와 결제를 한 화면으로) */
  flow: { list: [{ t: "클래스 상세" }, { t: "신청·결제" }, { t: "완료" }] },
  form: {
    title: "신청자 정보", labels: [{ t: "이름" }, { t: "휴대폰 번호" }, { t: "이메일" }, { t: "근무 매장 (선택)" }],
    checkTitle: "확인 사항", checks: [{ t: "선수 과정 이수 여부를 확인했어요" }, { t: "환불 규정을 확인했어요" }, { t: "이용약관 및 개인정보 수집에 동의해요" }],
    totalLabel: "결제 금액", btn: "결제 수단 고르기", freeBtn: "무료 신청하기",
  },
  method: {
    title: "결제 수단",
    list: [{ t: "신용·체크카드", s: "국내 모든 카드사" }, { t: "간편결제", s: "카카오페이 · 네이버페이 · 토스페이" }, { t: "실시간 계좌이체", s: "모든 은행" }, { t: "가상계좌", s: "무통장 입금" }],
    btnSuffix: "결제하기", wait: "결제를 확인하고 있어요", waitSub: "잠시만 기다려주세요. 창을 닫지 마세요.",
  },
  fail: { title: "결제가 완료되지 않았어요", desc: "카드 한도 초과로 결제가 승인되지 않았어요.", box: "결제 금액은 청구되지 않았어요. 다시 시도하시거나 다른 결제 수단을 이용해주세요.", btn1: "다시 결제하기", btn2: "다른 수단으로 결제하기", note: "계속 문제가 있다면 카카오채널로 문의해주세요." },
  done: {
    ok: "신청이 완료됐어요", pending: "신청이 접수됐어요", pendingBox: "입금을 기다리고 있어요", guideTitle: "안내드려요",
    offline: "개강 3일 전 알림톡으로 준비물과 오시는 길을 다시 안내드려요\n오시는 길: 서울 강남구 언주로 622 (논현동, 구암빌딩) 1층\n준비물: 클래스 상세 페이지의 준비물 안내를 확인해주세요",
    online: "지금 바로 강의를 수강할 수 있어요\n어디서든 이어보기로 진도가 자동 저장돼요\n수강 기간 만료 30일 전 알림톡으로 미리 안내드려요",
    btnMy: "마이페이지에서 확인하기", btnWatch: "바로 수강하기", btnList: "클래스 목록으로 돌아가기",
  },
};

/* 로그인 · 가입 (카카오 연동 전용, 일반 회원가입 없음) */
export const DEF_LOGIN = {
  order: ["start", "profile", "done"],
  visible: { start: true, profile: true, done: true },
  start: {
    title: "카카오로 시작하세요", lead: "별도 가입 없이 카카오 계정으로 바로 로그인해요.", btn: "카카오로 3초 만에 시작하기",
    notes: [{ t: "비밀번호를 따로 만들거나 외울 필요가 없어요" }, { t: "클래스 신청 내역과 결제 내역, 온라인 수강을 한곳에서 볼 수 있어요" }, { t: "처음이라면 약관 동의만 하면 가입이 끝나요" }],
    small: "카카오 계정이 없으면 카카오 가입을 먼저 해야 해요.",
  },
  profile: {
    title: "처음 오셨네요", lead: "아래 정보를 확인하고 약관에 동의하면 가입이 끝나요.",
    nameNote: "카카오에서 가져왔어요", phoneNote: "카카오에서 가져왔어요 · 수강 안내 문자를 이 번호로 보내드려요", shop: "근무 매장",
    agree: [{ t: "이용약관에 동의해요" }, { t: "개인정보 수집·이용에 동의해요" }, { t: "만 14세 이상이에요" }, { t: "개강·혜택 소식을 문자·알림톡으로 받을게요" }],
    btn: "시작하기",
  },
  done: {
    newTitle: "환영해요, {이름} 님", newDesc: "이제 클래스를 신청하고 마이페이지에서 내역을 확인할 수 있어요.",
    oldTitle: "다시 오셨네요, {이름} 님", oldDesc: "마이페이지에서 신청 내역과 수강 현황을 확인해보세요.",
    btn1: "클래스 둘러보기", btn2: "마이페이지 보기",
  },
};
export type LoginContent = typeof DEF_LOGIN;

export const DEFAULT_CONTENT: Record<ContentPageKey, PageContent> = {
  main: DEF_MAIN, list: DEF_LIST, detail: DEF_DET, about: DEF_ABOUT, greeting: DEF_GREETING, guide: DEF_GUIDE, my: DEF_MY, pay: DEF_PAY, login: DEF_LOGIN,
};

/**
 * 디자인 모드 "이 페이지에 보이기" 스위치 (12.08) — 클래스 목록 · 온라인 강의 페이지의 "4단계 로드맵".
 * GET /api/content/list 자리 — 지금은 기본값 (게시 저장은 백엔드 준비 중, docs/backend-todo.md)
 */
export function getListSwitches() {
  return { list: { road: DEF_LIST.visible.roadmap }, online: { road: DEF_LIST.onlineRoad } };
}

/** GET /api/content/main 자리 — 지금은 기본값 */
export function getMainContent(): MainContent {
  return DEF_MAIN;
}

/** GET /api/content/login 자리 — 지금은 기본값 */
export function getLoginContent(): LoginContent {
  return DEF_LOGIN;
}

/** GET /api/content/about 자리 — 지금은 기본값 */
export function getAboutContent(): AboutContent {
  return DEF_ABOUT;
}

/** GET /api/content/greeting 자리 — 지금은 기본값 */
export function getGreetingContent(): GreetingContent {
  return DEF_GREETING;
}
