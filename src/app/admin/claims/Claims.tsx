"use client";

import Link from "next/link";
import { useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import { dot, won } from "@/lib/opsStatus";
import type { Claim, ClaimState } from "@/lib/adminOps";

type F = "wait" | "done" | "all";
const inSeg = (c: Claim, f: F) => f === "all" || (f === "wait" ? c.state === "wait" : c.state !== "wait");

function what(c: Claim) {
  if (!c.online) return c.classDate ? `수업일 ${dot(c.classDate)}` : "수업일 미정";
  return c.watchStarted ? "온라인 · 영상 시청함" : "온라인 · 시청 전";
}

function StateChip({ s, status }: { s: ClaimState; status: string }) {
  if (s === "wait") return <span className="chip amber">확인 대기</span>;
  if (s === "done") return <span className="chip mint">승인됨</span>;
  if (s === "rejected") return <span className="chip red">반려됨</span>;
  return <span className="chip">지금 상태: {status}</span>;
}

export default function Claims({ initial }: { initial: Claim[] }) {
  const [items, setItems] = useState<Claim[]>(initial);
  const [f, setF] = useState<F>("wait");
  const [rej, setRej] = useState<{ id: string; reason: string } | null>(null); // 반려 사유 입력 중인 건
  const [busy, setBusy] = useState(false);
  const { toast, showToast } = useToast();
  const wait = items.filter((c) => c.state === "wait").length;
  const done = items.filter((c) => c.state === "done").length;
  const rejected = items.filter((c) => c.state === "rejected").length;
  const list = items.filter((c) => inSeg(c, f));
  const SEG: [F, string, number][] = [["wait", "확인 대기", wait], ["done", "처리 완료", items.length - wait], ["all", "전체", items.length]];

  /** 반려 — 주문을 수강확정으로 되돌리고 사유를 고객 마이페이지에 보여준다 */
  const reject = async () => {
    if (!rej) return;
    if (!rej.reason.trim()) return showToast("반려 사유를 적어 주세요");
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/orders/${rej.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "reject", reason: rej.reason }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(data.error ?? "반려하지 못했어요");
      setItems((l) => l.map((c) => (c.id === rej.id && c.cancelRequest
        ? { ...c, state: "rejected", status: "수강확정", cancelRequest: { ...c.cancelRequest, state: "rejected", rejectReason: rej.reason.trim(), handledAt: null } }
        : c)));
      setRej(null);
      showToast("반려했어요 · 고객 마이페이지에 사유가 보여요");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wrap ops">
      <header className="ops-head">
        <p className="ops-eyebrow">수강 운영</p>
        <h1>환불·취소 처리</h1>
        <p className="ops-lead">고객이 마이페이지에서 신청한 취소·환불을 확인하고, 승인하거나 반려해요. 승인하기 전에는 아무것도 바뀌지 않아요.</p>
      </header>

      <div className="mini">
        <div className="m"><b>{wait}</b><span>확인 대기</span></div>
        <div className="m"><b>{done}</b><span>승인 완료</span></div>
        <div className="m"><b>{rejected}</b><span>반려</span></div>
      </div>
      <div className="filters">
        <div className="frow">
          <span className="lb">상태</span>
          <div className="seg">
            {SEG.map(([v, label, n]) => (
              <button key={v} type="button" className={f === v ? "on" : ""} onClick={() => setF(v)}>{label} {n}</button>
            ))}
          </div>
        </div>
      </div>
      {wait > 0 && (
        <p className="note">
          <b>승인하고 환불</b>을 누르면 결제 내역 · 환불 화면으로 가요. 거기서 환불하면 이 목록에서 승인됨으로 바뀌어요. <b>반려</b>는 사유를 적으면 수강확정으로 되돌리고, 고객 마이페이지에 반려 사유가 보여요.
        </p>
      )}

      <div className="card">
        <div className="rows">
          {list.length === 0 ? (
            <div className="empty">
              <b>{items.length ? "이 상태의 신청이 없어요" : "들어온 취소·환불 신청이 없어요"}</b>
              {items.length ? null : "고객이 마이페이지에서 신청하면 여기에 쌓여요."}
            </div>
          ) : (
            list.map((c) => (
              <div key={c.id} className="row r2">
                <div>
                  <div className="nm">{c.name || "-"}</div>
                  <div className="sub">{c.className} · 환불 신청 · {c.orderNo}</div>
                </div>
                <div>
                  <div className="nm">{c.amount ? won(c.amount) : "무료"}</div>
                  <div className="sub">{what(c)}</div>
                </div>
                <div>
                  <div className="nm">{c.cancelRequest?.requestedAt ? dot(c.cancelRequest.requestedAt.slice(0, 10)) : "-"}</div>
                  <div className="sub">신청한 날</div>
                </div>
                <div><StateChip s={c.state} status={c.status} /></div>
                <div className="act">
                  <div className="sub">
                    사유: {c.cancelRequest?.reason || "(적지 않음)"}
                    {c.state === "wait" && (
                      <>
                        <br />
                        규정 기준: <b>{c.rule.text}{c.rule.amount ? ` · ${won(c.rule.amount)}` : ""}</b>
                      </>
                    )}
                  </div>
                  {c.state === "wait" ? (
                    <div className="btns">
                      <Link className="btn btn-mint sm" href={ROUTES.adminPaymentFocus(c.orderNo, { refund: true, amount: c.rule.amount })}>승인하고 환불</Link>
                      <button className="btn btn-ghost sm" type="button" onClick={() => setRej(rej?.id === c.id ? null : { id: c.id, reason: "" })}>반려</button>
                    </div>
                  ) : c.state === "rejected" ? (
                    <span className="sub">반려 사유: {c.cancelRequest?.rejectReason || "-"}{c.cancelRequest?.handledAt ? ` · ${dot(c.cancelRequest.handledAt.slice(0, 10))}` : ""}{c.cancelRequest?.handledBy ? ` · ${c.cancelRequest.handledBy}` : ""}</span>
                  ) : c.state === "done" ? (
                    <span className="sub">{c.refunded ? `${won(c.refunded)} 환불` : "취소 처리"}{c.refundedAt ? ` · ${dot(c.refundedAt.slice(0, 10))}` : ""}</span>
                  ) : (
                    <span className="sub">취소 요청 뒤 상태가 바뀐 건이에요 (반려 기록 저장 전에 처리된 건)</span>
                  )}
                  {rej?.id === c.id && c.state === "wait" && (
                    <div className="claim-rej">
                      <input className="inp" autoFocus placeholder="반려 사유 (고객 마이페이지에 보여요)" value={rej.reason} maxLength={200}
                        onChange={(e) => setRej({ id: c.id, reason: e.target.value })} onKeyDown={(e) => e.key === "Enter" && reject()} />
                      <div className="btns">
                        <button className="btn btn-danger sm" type="button" disabled={busy} onClick={reject}>반려하기</button>
                        <button className="btn btn-ghost sm" type="button" onClick={() => setRej(null)}>닫기</button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      {toast}
    </div>
  );
}
