"use client";

import { useState } from "react";
import { formatPhone } from "@/lib/format";
import type { MyInfo } from "./MyPageView";

/** 마이페이지 '내 정보' — 이름·휴대폰·근무 매장·마케팅 수신 저장 (live=false 면 목업이라 저장 안 함) */
export default function InfoForm({ me, onSaved, onWithdraw }: { me: MyInfo; onSaved: (m: MyInfo, msg: string) => void; onWithdraw: () => void }) {
  const init = { name: me.name, phone: me.phone, shop: me.shop ?? "", marketing: !!me.marketing };
  const [v, setV] = useState(init);
  const [base, setBase] = useState(init);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const dirty = v.name !== base.name || v.phone !== base.phone || v.shop !== base.shop || v.marketing !== base.marketing;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!me.live) return onSaved(me, "로그인하면 내 정보를 바꿀 수 있어요");
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/me", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setErr(j.error || "저장하지 못했어요");
      const next = { name: j.name, phone: j.phone, shop: j.shop, marketing: j.marketing };
      setV(next);
      setBase(next);
      onSaved({ ...me, ...next, initial: next.name.slice(0, 1) }, "내 정보를 저장했어요");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="info-form" onSubmit={save}>
      <div className="field"><label htmlFor="my-name">이름</label><input id="my-name" type="text" value={v.name} maxLength={20} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
      <div className="field">
        <label htmlFor="my-email">이메일</label><input id="my-email" type="text" value={me.email} readOnly disabled />
        <p className="field-hint">카카오 계정 이메일이에요.</p>
      </div>
      <div className="field">
        <label htmlFor="my-phone">휴대폰 번호</label>
        <input id="my-phone" type="tel" inputMode="numeric" value={v.phone} maxLength={13} onChange={(e) => setV({ ...v, phone: formatPhone(e.target.value) })} />
        <p className="field-hint">수업 시간·준비물 안내가 이 번호로 가요.</p>
      </div>
      <div className="field"><label htmlFor="my-shop">근무 매장 (선택)</label><input id="my-shop" type="text" value={v.shop} maxLength={40} placeholder="예: 비주얼살롱 성수점" onChange={(e) => setV({ ...v, shop: e.target.value })} /></div>
      <label className="info-check">
        <input type="checkbox" checked={v.marketing} onChange={(e) => setV({ ...v, marketing: e.target.checked })} />
        새 강의·할인 소식 받기 (선택)
      </label>
      {err && <p className="form-err">{err}</p>}
      <button type="submit" className="btn btn-mint" disabled={!dirty || busy}>{busy ? "저장 중…" : "저장"}</button>
      <div className="divider-line" />
      <button type="button" className="danger-link" onClick={onWithdraw}>회원 탈퇴</button>
    </form>
  );
}
