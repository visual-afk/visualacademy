"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ROUTES } from "@/data/site";
import type { NavBadges } from "@/lib/adminBadges";

/**
 * 관리자 왼쪽 메뉴 (12.04 시안) — 홈 / 수강 운영 / 회원 / 강의 / 매출 / 소통 / 사이트.
 * href 가 없는 메뉴는 아직 화면이 없어서 '준비 중'으로 흐리게만 보여요 (눌러도 이동하지 않음).
 * badges: 처리할 게 남은 건수 — 메뉴 오른쪽 빨간 숫자 (AdminTopbar 가 서버에서 세서 넘김).
 */
type Item = { label: string; href?: string; match?: (path: string) => boolean; badge?: keyof NavBadges };
type Group = { title?: string; items: Item[] };

const GROUPS: Group[] = [
  { items: [{ label: "홈", href: ROUTES.admin, match: (p) => p === ROUTES.admin }] },
  {
    title: "수강 운영",
    items: [
      { label: "수강 관리", href: ROUTES.adminOrders, match: (p) => p.startsWith(ROUTES.adminOrders), badge: "orders" },
      { label: "신청자 목록", href: ROUTES.adminApplicants, match: (p) => p.startsWith(ROUTES.adminApplicants) },
      { label: "환불·취소 처리", href: ROUTES.adminClaims, match: (p) => p.startsWith(ROUTES.adminClaims), badge: "claims" },
      { label: "환불 계산", href: ROUTES.adminRefundCalc, match: (p) => p.startsWith(ROUTES.adminRefundCalc) },
      { label: "개설 알림", href: ROUTES.adminAlerts, match: (p) => p.startsWith(ROUTES.adminAlerts) },
    ],
  },
  { title: "회원", items: [{ label: "회원 관리", href: ROUTES.adminMembers, match: (p) => p.startsWith(ROUTES.adminMembers) }] },
  /* 강의 목록 = 클래스 관리 화면(/admin/classes) — 강의 등록·수정·신청자·수강생 화면에서도 켜져 있어요 */
  { title: "강의", items: [{ label: "강의 목록", href: ROUTES.adminClasses, match: (p) => p.startsWith(ROUTES.adminClasses) }] },
  {
    title: "매출",
    items: [
      { label: "매출 현황", href: `${ROUTES.adminClasses}#sales` },
      { label: "결제 내역 · 환불", href: ROUTES.adminPayments, match: (p) => p.startsWith(ROUTES.adminPayments) },
      { label: "정산", href: ROUTES.adminSettle, match: (p) => p.startsWith(ROUTES.adminSettle) },
    ],
  },
  { title: "소통", items: [{ label: "문의·구매평", href: ROUTES.adminInquiries, match: (p) => p.startsWith(ROUTES.adminInquiries), badge: "inquiries" }] },
  { title: "사이트", items: [{ label: "필수 안내", href: ROUTES.adminNotice, match: (p) => p.startsWith(ROUTES.adminNotice) }, { label: "고객 구매창 미리보기", href: ROUTES.adminBuyPreview, match: (p) => p.startsWith(ROUTES.adminBuyPreview) }, { label: "팝업 · 프로모션", href: ROUTES.adminPopups, match: (p) => p.startsWith(ROUTES.adminPopups) }] },
];

export default function AdminSideNav({ badges }: { badges?: NavBadges }) {
  const path = usePathname() ?? "";
  return (
    <aside className="side-nav" aria-label="관리자 메뉴">
      <Link href={ROUTES.admin} className="sn-brand"><span className="dot" />비주얼아카데미 관리자</Link>
      {GROUPS.map((g, gi) => (
        <div key={g.title ?? gi} className={`sn-group${g.title ? "" : " sn-home"}`}>
          {g.title && <p className="sn-grp">{g.title}</p>}
          {g.items.map((it) =>
            it.href ? (
              <Link key={it.label} href={it.href} className={`sn-item${it.match?.(path) ? " on" : ""}`} aria-current={it.match?.(path) ? "page" : undefined}>
                {it.label}
                {it.badge && !!badges?.[it.badge] && <b className="sn-badge" aria-label={`처리할 것 ${badges[it.badge]}건`}>{badges[it.badge] > 99 ? "99+" : badges[it.badge]}</b>}
              </Link>
            ) : (
              <span key={it.label} className="sn-item soon" aria-disabled="true" title="준비 중이에요">
                {it.label}<em>준비 중</em>
              </span>
            ),
          )}
        </div>
      ))}
      <Link className="sn-item sn-dm" href={ROUTES.adminDesign}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 19l7-7 3 3-7 7z" />
          <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18z" />
          <circle cx="11" cy="11" r="2" />
        </svg>
        <span>디자인 모드<small>화면을 보며 문구·사진 수정</small></span>
      </Link>
    </aside>
  );
}
