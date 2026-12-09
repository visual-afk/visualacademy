"use client";

import Link from "next/link";
import { useEffect } from "react";
import { PREPARING_MSG, ROUTES } from "@/data/site";

/*
 * 자사몰 준비중 안내 (12.09) — SITE_PREPARING(src/data/site.ts)이 true 일 때 쓰인다.
 * - PreparingCone   : 시안의 고깔 아이콘 (민트 테두리 흰 칸 안)
 * - PreparingNotice : /login·/signup·/mypage 를 주소로 직접 열었을 때 보이는 화면 (안내 + 메인으로)
 * - PreparingModal  : 결제하기를 눌렀을 때 로그인 창 대신 띄우는 안내
 */
export function PreparingCone({ size = 120 }: { size?: number }) {
  return (
    <div className="prep-ico" style={{ width: size, height: size }} aria-hidden>
      <svg width={Math.round(size * 0.633)} height={Math.round(size * 0.633)} viewBox="0 0 96 96" fill="none">
        <rect x="14" y="76" width="68" height="10" fill="#C9D0CF" />
        <path d="M48 10C45 10 43.5 11.5 42.8 14L24 76H72L53.2 14C52.5 11.5 51 10 48 10Z" fill="#6FDCC3" />
        <polygon points="36.7,34 59.3,34 62.3,44 33.7,44" fill="#FFFFFF" />
        <polygon points="30.7,54 65.3,54 68.4,64 27.6,64" fill="#FFFFFF" />
      </svg>
    </div>
  );
}

export function PreparingNotice() {
  return (
    <main className="prep-page">
      <div className="prep-card">
        <PreparingCone />
        <h1>{PREPARING_MSG.title}</h1>
        <p>{PREPARING_MSG.desc}</p>
        <Link href={ROUTES.home} className="btn btn-mint prep-home">메인으로</Link>
      </div>
    </main>
  );
}

export function PreparingModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="prep-modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="prep-card" role="dialog" aria-modal="true" aria-label="자사몰 준비중 안내">
        <PreparingCone size={96} />
        <h2>{PREPARING_MSG.title}</h2>
        <p>{PREPARING_MSG.desc}</p>
        <div className="prep-btns">
          <button type="button" className="btn btn-ghost" onClick={onClose}>닫기</button>
          <Link href={ROUTES.home} className="btn btn-mint">메인으로</Link>
        </div>
      </div>
    </div>
  );
}
