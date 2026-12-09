import type { Metadata } from "next";
import "./globals.css";
import "@/styles/site.css";
import "@/styles/site-legacy-about.css";
import "@/styles/roadmap.css";
import "@/styles/admin.css";
import "@/styles/pages/home.css";
import "@/styles/pages/classes.css";
import "@/styles/pages/class-detail.css";
import "@/styles/pages/about.css";
import "@/styles/pages/greeting.css";
import "@/styles/pages/guide.css";
import "@/styles/pages/mypage.css";
import "@/styles/pages/course.css";
import "@/styles/pages/checkout.css";
import "@/styles/pages/admin-dashboard.css";
import "@/styles/pages/admin-class-form.css";
import "@/styles/pages/admin-payments.css";
import "@/styles/pages/admin-videos.css";
import "@/styles/pages/admin-students.css";
import "@/styles/pages/admin-inquiries.css";
import "@/styles/pages/admin-design.css";
import "@/styles/pages/auth.css";
import "@/styles/pages/login.css";
import "@/styles/pages/legal.css";
import "@/styles/refund.css";
import "@/styles/popups.css";
import "@/styles/preparing.css";
import RefundPopup from "@/components/site/RefundPopup";
import { SiteContentProvider } from "@/components/site/SiteContent";
import SitePopups from "@/components/site/SitePopups";
import type { LoginContent, MainContent } from "@/data/siteContent";
import { getPublishedContent } from "@/lib/pageContentServer";

export const metadata: Metadata = {
  title: {
    default: "비주얼아카데미",
    template: "%s — 비주얼아카데미",
  },
  description: "모발과학을 기반으로 한 헤어 전문가 교육 기관, 비주얼아카데미",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  /* 디자인 모드 게시본 — 상단 메뉴·푸터·환불 팝업(메인)과 로그인·가입(로그인). 게시할 때까지 캐시 */
  const [main, login] = await Promise.all([getPublishedContent<MainContent>("main"), getPublishedContent<LoginContent>("login")]);
  return (
    <html lang="ko">
      <head>
        {/* Pretendard (가변 · 동적 서브셋) */}
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        <SiteContentProvider value={{ main, login }}>
          <SitePopups />
          {children}
          <RefundPopup />
        </SiteContentProvider>
      </body>
    </html>
  );
}
