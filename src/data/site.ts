/*
 * ★ 자사몰 준비중 스위치 (12.09) — 고객 로그인·회원가입·마이페이지·결제를 잠시 막는다.
 *   true  : 헤더 로그인/마이페이지 버튼 숨김, /login·/signup·/mypage 는 준비중 안내, 카카오 로그인 콜백 차단, 결제하기 → 준비중 안내
 *   false : 원래대로 (로그인 버튼과 로그인·가입·결제 절차가 다시 열린다)
 *   관리자 로그인(/admin/login)과 관리자 화면은 이 값과 상관없이 항상 그대로 동작한다.
 */
export const SITE_PREPARING = true;
export const PREPARING_MSG = {
  title: "현재 자사몰 준비중입니다.",
  desc: "이용이 어려운 점 양해 부탁드립니다.",
  thanks: "감사합니다.",
};

/* 사이트 공통 정보 (푸터·오시는 길·검색 결과 없음 안내 등에서 사용) */
export const COMPANY = {
  name: "(주)비주얼뷰티",
  ceo: "이유경",
  bizNo: "652-81-03393",
  address: "서울 강남구 언주로 622 (논현동, 구암빌딩) 1층",
  phone: "010-2755-7452",
  kakao: "_bipxhn",
  /** 카카오 채널 (상담 신청 버튼 · 오시는 길 연락처) */
  kakaoUrl: "https://pf.kakao.com/_bipxhn",
  email: "visual7452@gmail.com",
  hours: "평일 10:00 ~ 19:00 (주말·공휴일 휴무)",
};

export const ROUTES = {
  home: "/",
  classes: "/classes",
  classList: (cat: string) => `/classes?cat=${encodeURIComponent(cat)}`,
  classDetail: (slug: string) => `/classes/${slug}`,
  checkout: (slug: string) => `/checkout?cls=${slug}`,
  about: (tab?: string) => (tab ? `/about?tab=${tab}` : "/about"),
  /** 대표 인사 (11.12) — 아카데미 소개·푸터에서 연결 */
  greeting: "/about/greeting",
  guide: (tab?: string) => (tab ? `/guide?tab=${tab}` : "/guide"),
  mypage: "/mypage",
  /** 카카오 로그인 · 가입. next = 로그인 후 돌아갈 주소 */
  login: (next?: string) => (next ? `/login?next=${encodeURIComponent(next)}` : "/login"),
  /** 회원가입 — 카카오 연결 → 정보·약관 → 완료 */
  signup: (next?: string) => (next ? `/signup?next=${encodeURIComponent(next)}` : "/signup"),
  privacy: "/privacy",
  terms: "/terms",
  admin: "/admin",
  /** 강의 목록 = 예전 관리자 첫 화면(클래스 관리: 매출 현황 + 강의 목록) */
  adminClasses: "/admin/classes",
  adminPayments: "/admin/payments",
  /** 결제 내역에서 주문 하나를 바로 열기 — refund: 환불 창까지 열기, amount: 규정 환불 금액 미리 채우기 */
  adminPaymentFocus: (orderNo: string, opts: { refund?: boolean; amount?: number | null } = {}) =>
    `/admin/payments?q=${encodeURIComponent(orderNo)}${opts.refund ? "&refund=1" : ""}${opts.amount ? `&amt=${opts.amount}` : ""}`,
  /** 수강 관리 — type: offline|online, stat: wait|done|refund 로 처음 보일 목록을 고른다 */
  adminOrders: "/admin/orders",
  adminMembers: "/admin/members",
  adminNotice: "/admin/notice",
  adminApplicants: "/admin/applicants",
  adminClaims: "/admin/claims",
  adminAlerts: "/admin/alerts",
  adminRefundCalc: "/admin/refund-calc",
  adminSettle: "/admin/settle",
  adminBuyPreview: "/admin/buy-preview",
  adminPopups: "/admin/popups",
  /** 문의함 (11.12) — 제휴·가맹·교육·기업 문의 */
  adminInquiries: "/admin/inquiries",
  adminNewClass: "/admin/classes/new",
  adminEditClass: (id: number) => `/admin/classes/${id}/edit`,
  adminClassContent: (id: number) => `/admin/classes/${id}/content`,
  adminDesign: "/admin/design",
};
