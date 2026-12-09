"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { CSSProperties } from "react";
import type { LivePopup } from "@/lib/popups";

/*
 * 관리자 '팝업 · 프로모션'에서 등록한 팝업·상단 배너를 고객 화면에 띄운다 (루트 레이아웃, 관리자 화면 제외).
 * - 어떤 팝업을 띄울지는 서버(/api/popups/current)가 기간·기기·페이지·대상으로 고른다
 * - "오늘 하루 보지 않기"는 팝업별로 다음 한국 시간 자정까지, ×·닫기는 이 탭을 닫을 때까지 기억
 * - 팝업이 여러 개면 우선순위 순서로 하나씩 (닫으면 다음 것), 배너는 위에 차례로 쌓는다
 */
/* 잠시 꺼 둔 관리자 팝업 (DB 행은 지우지 않음) — 1: '홈페이지 이전 안내'(homepage-move.png), 12.09 자사몰 준비중 팝업으로 교체.
   다시 띄우려면 여기서 번호를 빼거나, 관리자 '팝업 · 프로모션'에서 관리한다. */
const PAUSED_POPUPS = new Set<number>([1]);
const HIDE = (id: number) => `va-popup-hide:${id}`;
const CLOSED = (id: number) => `va-popup-closed:${id}`;
const KST = 9 * 3600 * 1000;
const DAY = 86400000;
const nextKstMidnight = () => Math.floor((Date.now() + KST) / DAY) * DAY + DAY - KST;

function hidden(id: number): boolean {
  try {
    return Number(localStorage.getItem(HIDE(id)) || 0) > Date.now() || sessionStorage.getItem(CLOSED(id)) === "1";
  } catch {
    return false; // 저장공간을 못 쓰는 브라우저면 그냥 띄운다
  }
}

export default function SitePopups() {
  const path = usePathname() || "/";
  const [items, setItems] = useState<LivePopup[]>([]);
  const [mobile, setMobile] = useState(false);
  const skip = path.startsWith("/admin");

  useEffect(() => {
    if (skip) return;
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    let alive = true;
    fetch(`/api/popups/current?path=${encodeURIComponent(path)}&device=${isMobile ? "mobile" : "pc"}`)
      .then((r) => (r.ok ? r.json() : { popups: [] }))
      .then((d: { popups?: LivePopup[] }) => {
        if (!alive) return;
        setMobile(isMobile);
        setItems((d.popups ?? []).filter((p) => !PAUSED_POPUPS.has(p.id) && !hidden(p.id)));
      })
      .catch(() => alive && setItems([]));
    return () => {
      alive = false;
    };
  }, [path, skip]);

  const layer = items.find((p) => p.form === "layer");
  useEffect(() => {
    if (!layer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && layer.close !== "none") dismiss(layer, false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function dismiss(p: LivePopup, today: boolean) {
    try {
      if (today) localStorage.setItem(HIDE(p.id), String(nextKstMidnight()));
      else sessionStorage.setItem(CLOSED(p.id), "1");
    } catch {
      /* 저장을 못 해도 지금은 닫는다 */
    }
    setItems((l) => l.filter((x) => x.id !== p.id));
  }

  if (skip || !items.length) return null;
  const banners = items.filter((p) => p.form === "banner");

  const pic = (p: LivePopup) => {
    // eslint-disable-next-line @next/next/no-img-element
    const img = <img src={p.image} alt="" />;
    if (!p.link) return img;
    return (
      <a href={p.link} target={p.newTab ? "_blank" : undefined} rel={p.newTab ? "noopener noreferrer" : undefined} onClick={() => !p.newTab && dismiss(p, false)}>
        {img}
      </a>
    );
  };
  const x = (p: LivePopup) =>
    p.close === "none" ? null : (
      <button type="button" className="sp-x" onClick={() => dismiss(p, p.close === "today")} aria-label={p.close === "today" ? "오늘 하루 보지 않기" : "닫기"}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    );

  let boxStyle: CSSProperties = {};
  if (layer && !mobile) {
    const edge = 24;
    boxStyle = { width: `min(${layer.width}px, calc(100vw - ${edge * 2}px))` };
    if (layer.pos !== "c") {
      boxStyle = {
        ...boxStyle,
        position: "fixed",
        ...(layer.pos[1] === "l" ? { left: edge } : { right: edge }),
        ...(layer.pos[0] === "t" ? { top: edge } : { bottom: edge }),
      };
    }
  }

  return (
    <>
      {banners.map((p) => (
        <div key={p.id} className="sp-banner" role="region" aria-label="안내 배너">
          {pic(p)}
          {x(p)}
        </div>
      ))}
      {layer && (
        <div className="sp-layer" role="dialog" aria-modal="true" aria-label="안내 팝업">
          <div className="sp-box" style={boxStyle}>
            <div className="sp-img">
              {pic(layer)}
              {x(layer)}
            </div>
            {layer.footer && (
              <div className="sp-foot">
                <button type="button" onClick={() => dismiss(layer, true)}>오늘 하루 보지 않기</button>
                <button type="button" onClick={() => dismiss(layer, false)}>닫기</button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
