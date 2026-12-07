/* 사이트 공통 정보 (푸터·오시는 길·검색 결과 없음 안내 등에서 사용) */
export const COMPANY = {
  name: "(주)비주얼뷰티",
  ceo: "이유경",
  bizNo: "652-81-03393",
  address: "서울 강남구 언주로 622 (논현동, 구암빌딩) 1층",
  phone: "010-2755-7452",
  kakao: "_bipxhn",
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
  adminPayments: "/admin/payments",
  adminApplicants: "/admin/applicants",
  adminClaims: "/admin/claims",
  adminAlerts: "/admin/alerts",
  adminRefundCalc: "/admin/refund-calc",
  adminSettle: "/admin/settle",
  adminBuyPreview: "/admin/buy-preview",
  /** 문의함 (11.12) — 제휴·가맹·교육·기업 문의 */
  adminInquiries: "/admin/inquiries",
  adminNewClass: "/admin/classes/new",
  adminEditClass: (id: number) => `/admin/classes/${id}/edit`,
  adminClassContent: (id: number) => `/admin/classes/${id}/content`,
  adminDesign: "/admin/design",
};
