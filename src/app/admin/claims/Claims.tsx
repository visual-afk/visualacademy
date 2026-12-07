"use client";

import Link from "next/link";
import { useState } from "react";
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
  return <span className="chip">지금 상태: {status}</span>;
}

export default function Claims({ initial }: { initial: Claim[] }) {
  const [f, setF] = useState<F>("wait");
  const wait = initial.filter((c) => c.state === "wait").length;
  const done = initial.filter((c) => c.state === "done").length;
  const list = initial.filter((c) => inSeg(c, f));
  const SEG: [F, string, number][] = [["wait", "확인 대기", wait], ["done", "처리 완료", initial.length - wait], ["all", "전체", initial.length]];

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
        <div className="m"><b>–</b><span>반려 · 백엔드 연결 후 집계돼요</span></div>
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
          <b>승인하고 환불</b>을 누르면 결제 내역 · 환불 화면으로 가요. 거기서 주문번호로 찾아 환불하면 이 목록에서 승인됨으로 바뀌어요. <b>반려</b>는 반려 기록과 고객 안내가 필요해서 백엔드 연결 후 사용할 수 있어요.
        </p>
      )}

      <div className="card">
        <div className="rows">
          {list.length === 0 ? (
            <div className="empty">
              <b>{initial.length ? "이 상태의 신청이 없어요" : "들어온 취소·환불 신청이 없어요"}</b>
              {initial.length ? null : "고객이 마이페이지에서 신청하면 여기에 쌓여요."}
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
                      <button className="btn btn-ghost sm" type="button" disabled>반려</button>
                      <span className="why">반려는 백엔드 연결 후 사용할 수 있어요</span>
                    </div>
                  ) : c.state === "done" ? (
                    <span className="sub">{c.refunded ? `${won(c.refunded)} 환불` : "취소 처리"}{c.refundedAt ? ` · ${dot(c.refundedAt.slice(0, 10))}` : ""}</span>
                  ) : (
                    <span className="sub">취소 요청 뒤 상태가 바뀐 건이에요 (반려 기록은 아직 저장되지 않아요)</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
