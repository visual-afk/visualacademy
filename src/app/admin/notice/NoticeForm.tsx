"use client";

import { useState } from "react";
import { useToast } from "@/components/common/useToast";
import { MUST_DEFAULT, MUST_LIMITS, mustRefundLines, validateMust, type MustSettings } from "@/lib/mustNotice";

/** 필수 안내 입력 — 저장하면 /api/admin/settings/must-notice */
export default function NoticeForm({ initial }: { initial: MustSettings }) {
  const { toast, showToast } = useToast(2400);
  const [v, setV] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const dirty = (Object.keys(v) as (keyof MustSettings)[]).some((k) => v[k] !== saved[k]);
  const set = (k: keyof MustSettings) => (e: React.ChangeEvent<HTMLTextAreaElement | HTMLInputElement>) => setV({ ...v, [k]: e.target.value });

  async function save() {
    const err = validateMust(v);
    if (err) return showToast(err);
    setBusy(true);
    try {
      const r = await fetch("/api/admin/settings/must-notice", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return showToast(j.error || "저장하지 못했어요");
      setV(j);
      setSaved(j);
      showToast("저장했어요. 모든 강의 상세에 바로 나와요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="am-card">
      <div className="am-field">
        <label htmlFor="mWay">오시는 길</label>
        <textarea className="am-inp" id="mWay" value={v.way} onChange={set("way")} maxLength={MUST_LIMITS.way} />
        <div className="am-src">본원 오프라인 강의에 이 주소가 나와요. 강의 장소가 본원이 아니면 강의에 적힌 장소 이름이 대신 나와요.</div>
      </div>
      <div className="am-field">
        <label htmlFor="mWayNote">오시는 길 아래 안내 <span className="am-tiny">비우면 나오지 않아요</span></label>
        <input className="am-inp" id="mWayNote" value={v.wayNote} onChange={set("wayNote")} maxLength={MUST_LIMITS.wayNote} placeholder={MUST_DEFAULT.wayNote} />
      </div>
      <div className="am-field">
        <label htmlFor="mPrep">공통 준비물 <span className="am-tiny">강의마다 다르면 강의 등록에서 따로 적어요</span></label>
        <textarea className="am-inp" id="mPrep" value={v.prep} onChange={set("prep")} maxLength={MUST_LIMITS.prep} placeholder="공통 준비물을 적어요" />
        <div className="am-src">강의 등록에서 준비물을 적은 강의는 그 준비물이 나오고, 비어 있는 강의에 이 공통 준비물이 나와요. 둘 다 비어 있으면 “개강 안내 문자로 안내” 같은 기본 문구가 나와요.</div>
      </div>
      <div className="am-field">
        <label htmlFor="mRefOff">환불 규정 요약 · 오프라인</label>
        <textarea className="am-inp" id="mRefOff" value={v.refundOffline} onChange={set("refundOffline")} maxLength={MUST_LIMITS.refundOffline} />
      </div>
      <div className="am-field">
        <label htmlFor="mRefOn">환불 규정 요약 · 온라인</label>
        <textarea className="am-inp" id="mRefOn" value={v.refundOnline} onChange={set("refundOnline")} maxLength={MUST_LIMITS.refundOnline} />
        <div className="am-hint">강의 상세 ‘꼭 확인해 주세요’에 나오는 한 줄 요약이에요. 실제 환불 금액은 아래 기준으로 계산해요.</div>
        <div className="am-src" style={{ whiteSpace: "pre-line" }}>{mustRefundLines("offline").join("\n")}</div>
      </div>
      <button type="button" className="btn btn-mint" disabled={!dirty || busy} onClick={save}>{busy ? "저장 중…" : "저장"}</button>
      {toast}
    </div>
  );
}
