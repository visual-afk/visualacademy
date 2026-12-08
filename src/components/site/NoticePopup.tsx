"use client";

import { useEffect, useState } from "react";

/*
 * 메인 화면 공지 팝업 — 관리자 '팝업 · 프로모션' 저장 기능(백엔드)이 연결되기 전까지 코드로 띄우는 임시 팝업.
 * - 게시 기간이 지나면 자동으로 안 뜬다 (한국 시간 기준)
 * - × 를 누르면 이 브라우저에서 24시간 동안 다시 안 뜬다
 * 새 팝업으로 바꿀 때는 NOTICE 의 id 를 바꿔야 예전에 닫은 사람에게도 다시 뜬다.
 */
const NOTICE = {
  id: "homepage-move-2612",
  img: "/images/popup/homepage-move.png",
  width: 800,
  height: 1147,
  alt: "비주얼 아카데미 홈페이지 이전 안내. 비주얼아카데미 교육 홈페이지가 새롭게 이전되었습니다. 기존 트리필드 제품 판매 홈페이지와 비주얼아카데미 교육 홈페이지를 분리하여 운영하며, 앞으로 비주얼아카데미의 모든 교육 과정은 본 자사몰에서 신청하실 수 있습니다. 기존 홈페이지에서 교육을 신청하신 분들께는 기존 수강 내역 및 새로운 수강 방법에 대한 안내를 별도로 전달드릴 예정입니다. 기존 신청자분들께서는 별도 안내를 기다려 주시기 바랍니다. 보다 편리한 교육 환경과 양질의 교육 콘텐츠를 제공할 수 있도록 노력하겠습니다. 감사합니다.",
  /** 이 시각까지 게시 (한국 시간 2026-12-31 23:59:59) */
  until: Date.parse("2026-12-31T23:59:59+09:00"),
};
const HIDE_MS = 24 * 60 * 60 * 1000;
const key = `va-popup-hide:${NOTICE.id}`;

export default function NoticePopup() {
  const [open, setOpen] = useState(false);

  /* 브라우저에서만 판단 (기간·숨김 기록) — 서버 화면에는 그리지 않아 깜빡임 없이 뜬다 */
  useEffect(() => {
    if (Date.now() > NOTICE.until) return;
    let hiddenUntil = 0;
    try {
      hiddenUntil = Number(localStorage.getItem(key)) || 0;
    } catch {
      /* 저장공간을 못 쓰는 브라우저면 그냥 띄운다 */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Date.now() >= hiddenUntil) setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close() {
    try {
      localStorage.setItem(key, String(Date.now() + HIDE_MS));
    } catch {
      /* 저장을 못 해도 지금은 닫는다 */
    }
    setOpen(false);
  }

  if (!open) return null;
  return (
    <div className="notice-pop" role="dialog" aria-modal="true" aria-label="홈페이지 이전 안내">
      <div className="np-box">
        <button type="button" className="np-x" onClick={close} aria-label="닫기 (24시간 동안 보지 않기)">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={NOTICE.img} width={NOTICE.width} height={NOTICE.height} alt={NOTICE.alt} />
      </div>
    </div>
  );
}
