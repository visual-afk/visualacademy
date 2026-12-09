"use client";

import { useEffect, useState } from "react";
import { PREPARING_MSG } from "@/data/site";
import { PreparingCone } from "./Preparing";

/*
 * 메인 팝업 — 자사몰 준비중 안내 (12.09 시안 "자사몰 준비중 팝업 시안.html" 을 코드로).
 * - 게시 기간: 지금 ~ 2026-12-13(일) 23:59:59 한국 시간. 지나면 자동으로 안 뜬다
 * - 닫기: 지금만 닫는다 (이 탭을 닫고 다시 들어오면 또 뜬다)
 * - 다시 보지 않기: 이 브라우저에서는 다시 안 뜬다
 * 새 팝업으로 바꿀 때는 POPUP.id 를 바꿔야 예전에 닫은 사람에게도 다시 뜬다.
 * 예전 '홈페이지 이전 안내'(NoticePopup.tsx · /images/popup/homepage-move.png)는 지우지 않고 꺼 두었다.
 */
export const SHOP_POPUP = {
  id: "shop-preparing-261213",
  until: Date.parse("2026-12-13T23:59:59+09:00"),
};
const NEVER = `va-popup-never:${SHOP_POPUP.id}`;
const CLOSED = `va-popup-closed:${SHOP_POPUP.id}`;

export default function ShopPreparingPopup() {
  const [open, setOpen] = useState(false);

  /* 브라우저에서만 판단 (기간·숨김 기록) */
  useEffect(() => {
    if (Date.now() > SHOP_POPUP.until) return;
    try {
      if (localStorage.getItem(NEVER) === "1" || sessionStorage.getItem(CLOSED) === "1") return;
    } catch {
      /* 저장공간을 못 쓰는 브라우저면 그냥 띄운다 */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function close(never: boolean) {
    try {
      if (never) localStorage.setItem(NEVER, "1");
      else sessionStorage.setItem(CLOSED, "1");
    } catch {
      /* 저장을 못 해도 지금은 닫는다 */
    }
    setOpen(false);
  }

  if (!open) return null;
  return (
    <div className="shop-pop" onClick={(e) => e.target === e.currentTarget && close(false)}>
      <div className="shp-dlg" role="dialog" aria-modal="true" aria-label="자사몰 준비중 안내">
        <div className="shp-frame">
          <div className="shp-in">
            <PreparingCone />
            <h2>{PREPARING_MSG.title}</h2>
            <p>
              {PREPARING_MSG.desc}
              <br />
              {PREPARING_MSG.thanks}
            </p>
          </div>
          <div className="shp-btns">
            <button type="button" className="shp-never" onClick={() => close(true)}>다시 보지 않기</button>
            <button type="button" className="shp-close" onClick={() => close(false)}>닫기</button>
          </div>
        </div>
      </div>
    </div>
  );
}
