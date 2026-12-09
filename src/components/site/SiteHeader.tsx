"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { COMPANY, ROUTES, SITE_PREPARING } from "@/data/site";
import { type MainContent } from "@/data/siteContent";
import { useLoginName } from "@/lib/loginState";
import { useMainContent } from "./SiteContent";

/* "guide"(수강 안내)는 11.12부터 메뉴에서 빠졌다 — 페이지(/guide)는 보관, 그 페이지에서 넘기는 active 값만 남겨 둔다 */
type NavKey = "classes" | "online" | "academy" | "guide";

/* 메뉴 이름·로고·상담 버튼 문구는 디자인 모드(메인 페이지 › 상단 메뉴)에서 편집 — 연결 주소는 순서대로 고정 */
const NAV_HREFS: { key: NavKey; href: string }[] = [
  { key: "classes", href: ROUTES.classes },
  { key: "online", href: ROUTES.classList("온라인") },
  { key: "academy", href: ROUTES.about() },
];
const navOf = (c: MainContent["nav"]) => NAV_HREFS.map((n, i) => ({ ...n, label: c.links[i]?.label ?? "" }));

export function SearchIcon({ size = 17, stroke = 2 }: { size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

export default function SiteHeader({
  active,
  hero = false,
  heroSelector = "#heroSection",
  right,
}: {
  active?: NavKey;
  /** 메인 페이지: 다크 히어로 위에서 시작해 스크롤하면 밝아지는 헤더 */
  hero?: boolean;
  heroSelector?: string;
  /** 우측 유틸 영역을 바꿀 때 (마이페이지: 로그아웃) */
  right?: React.ReactNode;
}) {
  const [scrolled, setScrolled] = useState(false);
  const loginName = useLoginName();
  const NAV_CONTENT = useMainContent().nav;
  const NAV = navOf(NAV_CONTENT);

  useEffect(() => {
    if (!hero) return;
    const heroEl = document.querySelector<HTMLElement>(heroSelector);
    const onScroll = () => {
      const threshold = (heroEl?.offsetHeight ?? 600) - 80;
      setScrolled(window.scrollY > threshold);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener("scroll", onScroll);
  }, [hero, heroSelector]);

  const onSearchClick = (e: React.MouseEvent) => {
    const input = document.getElementById("heroSearch");
    if (input) {
      e.preventDefault();
      input.focus();
      input.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  };

  return (
    <header className={`site-header${hero ? " is-hero" : ""}${scrolled ? " scrolled" : ""}`}>
      <div className="wrap nav">
        <Link href={ROUTES.home} className="logo">
          {/* 실제 아카데미 로고 (11.17) — 글자는 대체 텍스트로 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-img" src="/images/brand/logo.png" alt={NAV_CONTENT.logo} width={254} height={22} />
        </Link>
        <nav className="navlinks">
          {NAV.map((n) => (
            <Link key={n.key} href={n.href} className={active === n.key ? "on" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="navutil">
          {right ?? (
            <>
              <Link href="/#search" className="icon-btn" aria-label="검색" onClick={onSearchClick}>
                <SearchIcon />
              </Link>
              {/* 로그인 전: 로그인 / 로그인 후: 마이페이지 (서버 렌더는 항상 '로그인') */}
              {/* 자사몰 준비중(SITE_PREPARING)에는 로그인·마이페이지 버튼을 숨긴다 */}
              {SITE_PREPARING ? null : loginName ? (
                <Link href={ROUTES.mypage} className="btn btn-ghost nav-login">마이페이지</Link>
              ) : (
                <Link href={ROUTES.login()} className="btn btn-ghost nav-login">로그인</Link>
              )}
              {/* 상담 신청 → 카카오 채널 새 창 (12.08) */}
              <a href={COMPANY.kakaoUrl} target="_blank" rel="noopener noreferrer" className="btn btn-mint">
                {NAV_CONTENT.cta}
              </a>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
