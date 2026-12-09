import type { Metadata } from "next";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader from "@/components/site/SiteHeader";
import { PreparingNotice } from "@/components/site/Preparing";

export const metadata: Metadata = { title: "자사몰 준비중", robots: { index: false } };

/*
 * 자사몰 준비중 안내 화면 — SITE_PREPARING 이 true 일 때 /login·/signup·/mypage(하위 주소 포함)로 들어오면
 * proxy.ts 가 주소는 그대로 두고 이 화면을 보여준다.
 */
export default function PreparingPage() {
  return (
    <div className="site pg-preparing">
      <SiteHeader />
      <PreparingNotice />
      <SiteFooter />
    </div>
  );
}
