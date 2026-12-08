import Link from "next/link";
import { ROUTES } from "@/data/site";
import { getNavBadges } from "@/lib/adminBadges";
import { getAdmin } from "@/lib/auth";
import AdminSideNav from "./AdminSideNav";

/**
 * 관리자 공통 머리 — 왼쪽 메뉴(AdminSideNav, 12.04 시안) + 상단바(계정·사이트 보기·로그아웃).
 * 메뉴는 주소를 보고 스스로 켜져요. `active` 는 예전 호출부 호환용으로 남겨 둔 값이에요.
 * 넓은 화면: 왼쪽 메뉴 고정 + 본문이 오른쪽으로 비켜요(admin.css `.admin-ui:has(> .side-nav)`).
 * 좁은 화면(900px 이하): 메뉴가 상단바 아래 가로 스크롤 줄로 바뀌어요.
 */
export default async function AdminTopbar({ active }: { active?: "dashboard" | "payments" | "inquiries" }) {
  const [admin, badges] = await Promise.all([getAdmin(), getNavBadges()]);
  const name = admin?.name ?? "관리자";
  return (
    <>
      <div className="topbar" data-section={active}>
        <div className="wrap topbar-inner">
          <Link href={ROUTES.admin} className="logo"><span className="dot" />비주얼아카데미 관리자</Link>
          <div className="who">
            <div className="avatar">{name.slice(0, 2)}</div><span className="who-name">{name}님</span>
            <Link className="site-link view-site" href={ROUTES.home}>사이트 보기 ↗</Link>
            <form action="/auth/logout?next=/admin/login" method="post">
              <button type="submit" className="site-link logout-btn">로그아웃</button>
            </form>
          </div>
        </div>
      </div>
      <AdminSideNav badges={badges} />
    </>
  );
}
