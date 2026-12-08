"use client";

import Link from "next/link";
import { useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import { formatPhone } from "@/lib/format";
import { BUCKET_LABEL, bucketOf, dayDiff, dot, statusChip, won, type Bucket } from "@/lib/opsStatus";
import type { OpsOrder } from "@/lib/adminOps";

type T = "offline" | "online";
type S = "all" | Bucket;

type Run = (o: OpsOrder, body: Record<string, unknown>, done: string) => Promise<Record<string, unknown> | null>;

/** 가운데 칸 — 입금 대기 / 오프라인 강의일 / 온라인 시청 기간 */
function Mid({ o, today }: { o: OpsOrder; today: string }) {
  if (o.status === "입금대기") {
    return (
      <div>
        <div className="nm">입금 대기</div>
        <div className="sub">{o.vbankDue ? `입금 기한 ${dot(o.vbankDue)}` : "입금 기한 정보 없음"}</div>
      </div>
    );
  }
  if (!o.online) {
    if (!o.classDate) return <div><div className="nm">일정 미정</div></div>;
    const dd = dayDiff(o.classDate, today);
    return (
      <div>
        <div className="nm">{dot(o.classDate)}</div>
        <div className="sub">{dd > 0 ? `${dd}일 남음` : dd === 0 ? "오늘 강의" : `${-dd}일 지남`}</div>
      </div>
    );
  }
  let sub = "수강권 정보 없음";
  if (o.hasEnrollment && !o.expiresAt) sub = "기간 제한 없음";
  else if (o.expiresAt) {
    const left = dayDiff(o.expiresAt, today);
    sub = left >= 0 ? `D-${left} · ${dot(o.expiresAt)}까지` : "시청 기간 끝 · 자동 차단";
  }
  return (
    <div>
      <div className="nm">시청 {o.months ?? 12}개월</div>
      <div className="sub">{sub}</div>
    </div>
  );
}

/** 오른쪽 칸 — 담당자가 눌러야 하는 것 */
function Act({ o, today, run, busy, onEdit }: { o: OpsOrder; today: string; run: Run; busy: boolean; onEdit: () => void }) {
  const b = bucketOf(o.status);
  const [sure, setSure] = useState(false); // 입금 전 취소는 한 번 더 확인
  const check = (key: "sheet_done" | "notice_sent", label: string) => {
    const v = o.ops[key];
    return (
      <label className={`chip${v ? " mint" : ""}`} title={v ? `${v.at} · ${v.by}` : undefined}>
        <input type="checkbox" checked={!!v} disabled={busy}
          onChange={(e) => run(o, { action: "check", key, on: e.target.checked }, e.target.checked ? `${label} 체크했어요` : `${label} 체크를 풀었어요`)} />
        {label}
      </label>
    );
  };
  let main: React.ReactNode;
  if (o.status === "입금대기") {
    main = (
      <>
        <button className="btn btn-mint sm" type="button" disabled={busy} onClick={() => run(o, { action: "deposit", op: "check" }, "")}>입금 확인</button>
        <button className={`btn btn-danger sm${sure ? " sure" : ""}`} type="button" disabled={busy}
          onClick={() => (sure ? run(o, { action: "deposit", op: "cancel" }, "입금 전 신청을 취소했어요") : setSure(true))}>
          {sure ? "정말 취소" : "취소"}
        </button>
      </>
    );
  } else if (o.status === "취소신청") {
    main = <Link className="btn btn-ghost sm" href="/admin/claims">취소 요청 확인</Link>;
  } else if (b === "refund") {
    main = <span className="chip">{o.payStatus === "환불완료" || o.payStatus === "부분환불" ? "환불 처리됨" : "신청 취소됨"}</span>;
  } else if (!o.online) {
    if (b === "wait") {
      const canDone = o.classDate != null && dayDiff(o.classDate, today) <= 0;
      main = (
        <>
          {check("sheet_done", "입금시트")}
          {check("notice_sent", "안내 발송")}
          <button className="btn btn-mint sm" type="button" disabled={busy || !canDone} onClick={() => run(o, { action: "complete" }, "수강완료로 바꿨어요")}>수강완료</button>
          <Link className="btn btn-danger sm" href={ROUTES.adminPaymentFocus(o.orderNo, { refund: true })}>환불</Link>
          {!canDone && <span className="why full">수강완료는 강의 당일부터 눌러요</span>}
        </>
      );
    } else {
      main = <span className="chip">정산 확정</span>;
    }
  } else if (b === "wait") {
    main = <button className="btn btn-mint sm" type="button" disabled={busy} onClick={() => run(o, { action: "complete" }, "신청완료로 바꿨어요 · 정산에 들어가요")}>신청완료</button>;
  } else {
    const on = !o.expiresAt || dayDiff(o.expiresAt, today) >= 0;
    main = <span className={`chip ${on ? "mint" : ""}`}>{on ? "시청 중" : "차단됨"}</span>;
  }
  return (
    <div className="act">
      {main}
      <div className="line">
        {o.excludeFromSettle && <span className="why">정산에서 뺀 건</span>}
        {o.editCount > 0 && <span className="why">수정 {o.editCount}회</span>}
        {b !== "refund" && <button className="btn btn-ghost sm" type="button" disabled={busy} onClick={onEdit}>주문 수정</button>}
        <button className="btn btn-ghost sm" type="button" disabled={busy}
          onClick={() => run(o, { action: "settle", exclude: !o.excludeFromSettle }, o.excludeFromSettle ? "정산에 다시 넣었어요" : "정산에서 뺐어요")}>
          {o.excludeFromSettle ? "정산에 다시 넣기" : "정산에서 빼기"}
        </button>
      </div>
    </div>
  );
}

type Edit = { name: string; phone: string; email: string; shop: string; option: string; reason: string };

export default function Orders({ initial, today, initialType = "offline", initialStat = "all" }: { initial: OpsOrder[]; today: string; initialType?: T; initialStat?: S }) {
  const [rows, setRows] = useState<OpsOrder[]>(initial);
  const [busy, setBusy] = useState<string | null>(null); // 처리 중인 주문 id
  const [ed, setEd] = useState<{ o: OpsOrder; v: Edit; err: string } | null>(null);
  const { toast, showToast } = useToast();
  const [type, setType] = useState<T>(initialType);
  const [stat, setStat] = useState<S>(initialStat);
  const patch = (id: string, change: Partial<OpsOrder>) => setRows((l) => l.map((x) => (x.id === id ? { ...x, ...change } : x)));

  /** 서버에 먼저 처리하고, 성공하면 그 줄만 바꾼다 */
  const run: Run = async (o, body, done) => {
    setBusy(o.id);
    try {
      const res = await fetch(`/api/admin/orders/${o.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast(data.error ?? "처리하지 못했어요");
        return null;
      }
      const stamp = (v: { at: string; by: string }) => ({ at: new Date(Date.parse(v.at) + 9 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " "), by: v.by });
      if (body.action === "check") patch(o.id, { ops: Object.fromEntries(Object.entries(data.ops as Record<string, { at: string; by: string }>).map(([k, v]) => [k, stamp(v)])) });
      else if (body.action === "settle") patch(o.id, { excludeFromSettle: data.exclude });
      else if (data.status) patch(o.id, { status: data.status, ...(data.status === "신청취소" ? { payStatus: "실패" } : {}) });
      if (body.action === "deposit" && body.op === "check") showToast(data.deposited ? "입금이 확인돼 수강확정으로 바꿨어요" : "아직 입금 전이에요 (토스 기준)");
      else if (done) showToast(done);
      return data;
    } finally {
      setBusy(null);
    }
  };

  const openEdit = (o: OpsOrder) =>
    setEd({ o, v: { name: o.name, phone: o.phone, email: o.email, shop: o.shop, option: o.option ?? "", reason: "" }, err: "" });
  const saveEdit = async () => {
    if (!ed) return;
    if (!ed.v.reason.trim()) return setEd({ ...ed, err: "수정 사유를 적어 주세요" });
    const { name, phone, email, shop, option, reason } = ed.v;
    const data = await run(ed.o, { action: "edit", applicant: { name, phone, email, shop }, option: option || null, reason }, "주문을 수정했어요");
    if (!data) return;
    const a = data.applicant as { name: string; phone: string; email?: string; shop?: string };
    patch(ed.o.id, { name: a.name, phone: a.phone, email: a.email ?? "", shop: a.shop ?? "", option: (data.option as string | null) ?? null, editCount: ed.o.editCount + 1 });
    setEd(null);
  };

  const ofType = rows.filter((o) => (type === "online") === o.online);
  const count = (k: S) => (k === "all" ? ofType.length : ofType.filter((o) => bucketOf(o.status) === k).length);
  const segs: S[] = type === "online" ? ["all", "wait", "done"] : ["all", "wait", "done", "refund"];
  const list = ofType.filter((o) => stat === "all" || bucketOf(o.status) === stat);

  return (
    <div className="wrap ops">
      <header className="ops-head">
        <p className="ops-eyebrow">수강 운영</p>
        <h1>수강 관리</h1>
        <p className="ops-lead">결제한 수강생을 한곳에서 보고, 담당자가 눌러야 하는 것만 버튼으로 보여줘요.</p>
      </header>

      <div className="toolbar">
        <div className="frow">
          <div className="seg">
            {(["offline", "online"] as const).map((t) => (
              <button key={t} type="button" className={type === t ? "on" : ""} onClick={() => { setType(t); setStat("all"); }}>
                {t === "offline" ? "오프라인" : "온라인"}
              </button>
            ))}
          </div>
          <div className="seg">
            {segs.map((k) => (
              <button key={k} type="button" className={stat === k ? "on" : ""} onClick={() => setStat(k)}>
                {k === "all" ? "전체" : BUCKET_LABEL[k]} {count(k)}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="note">
        <b>환불</b>은 결제 내역 · 환불 화면에서 해요. <b>입금 확인</b>은 토스에 입금 여부를 다시 물어 반영하고, 입금 전 <b>취소</b>는 가상계좌를 닫고 자리를 돌려줘요.
      </p>

      <div className="card orders">
        <div className="rows">
          {list.length === 0 ? (
            <div className="empty"><b>아직 수강생이 없어요</b>결제가 들어오면 여기에 쌓여요.</div>
          ) : (
            list.map((o) => {
              const chip = statusChip(o);
              return (
                <div key={o.id} className="row">
                  <div>
                    <div className="nm">{o.name || "-"}</div>
                    <div className="sub">{formatPhone(o.phone)} · {o.className}{o.option ? ` · ${o.option}` : ""}</div>
                  </div>
                  <Mid o={o} today={today} />
                  <div>
                    <div className="nm">{o.amount ? won(o.amount) : "무료"}</div>
                    <div className="sub">
                      <span className={`chip ${chip.tone}`}>{chip.label}</span>
                      {o.refunded > 0 && o.payStatus === "부분환불" ? ` · ${won(o.refunded)} 환불` : ""}
                    </div>
                  </div>
                  <Act o={o} today={today} run={run} busy={busy === o.id} onEdit={() => openEdit(o)} />
                </div>
              );
            })
          )}
        </div>
      </div>

      {ed && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="edT" onClick={() => setEd(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="edT">주문 수정</h3>
            <p className="m-sub">{ed.o.className} · {ed.o.orderNo}</p>
            {ed.err && <p className="pp-err" role="alert">{ed.err}</p>}
            <div className="ed-grid">
              {([["name", "이름"], ["phone", "휴대폰"], ["email", "이메일"], ["shop", "근무 매장"], ["option", "옵션"]] as const).map(([k, label]) => (
                <label key={k} className="field">
                  <span className="lbl">{label}</span>
                  <input className="inp" value={ed.v[k]} onChange={(e) => setEd({ ...ed, v: { ...ed.v, [k]: e.target.value } })} />
                </label>
              ))}
              <label className="field">
                <span className="lbl">수정 사유 <span className="tiny">필수 · 이력으로 남아요</span></span>
                <input className="inp" value={ed.v.reason} placeholder="예) 고객 요청으로 연락처 변경" onChange={(e) => setEd({ ...ed, v: { ...ed.v, reason: e.target.value }, err: "" })} />
              </label>
            </div>
            <p className="muted">결제 금액은 바꾸지 않아요. 금액 조정은 결제 내역 · 환불 화면에서 부분 환불로 해요.</p>
            <div className="modal-actions">
              <button className="btn btn-ghost" type="button" onClick={() => setEd(null)}>닫기</button>
              <button className="btn btn-mint" type="button" disabled={busy === ed.o.id} onClick={saveEdit}>저장</button>
            </div>
          </div>
        </div>
      )}
      {toast}

      {type === "offline" && (
        <div className="card">
          <h2>오프라인 담당자 체크</h2>
          <p className="muted">각 건의 <b>입금시트 정리</b> → <b>안내 발송</b>을 마치면 체크해 두세요. 강의 당일이 되면 수강완료 버튼이 켜져요.</p>
        </div>
      )}
    </div>
  );
}
