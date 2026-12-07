"use client";

import { useMemo, useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { formatPhone } from "@/lib/format";
import { BUCKET_LABEL, bucketOf, dot, statusChip, won, type Bucket } from "@/lib/opsStatus";
import type { OpsOrder } from "@/lib/adminOps";

const SEG: ["all" | Bucket, string][] = [["all", "전체"], ["wait", BUCKET_LABEL.wait], ["done", BUCKET_LABEL.done], ["refund", BUCKET_LABEL.refund]];

const when = (o: OpsOrder) => (o.online ? `온라인 · 시청 ${o.months ?? 12}개월` : o.classDate ? dot(o.classDate) : "일정 미정");

export default function Applicants({ initial }: { initial: OpsOrder[] }) {
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [st, setSt] = useState<"all" | Bucket>("all");

  const classes = useMemo(() => {
    const m = new Map<number, string>();
    for (const o of initial) if (!m.has(o.classId)) m.set(o.classId, o.className);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "ko"));
  }, [initial]);

  const term = q.trim();
  const digits = term.replace(/\D/g, "");
  const list = initial.filter(
    (o) =>
      (st === "all" || bucketOf(o.status) === st) &&
      (!cls || String(o.classId) === cls) &&
      (!term || o.name.includes(term) || (digits.length > 0 && o.phone.replace(/\D/g, "").includes(digits))),
  );

  const exportCsv = () =>
    downloadCsv(
      "신청자목록",
      ["결제일", "이름", "연락처", "강의", "수업일", "결제금액", "결제수단", "상태", "주문번호", "이메일", "근무 매장"],
      list.map((o) => [o.paidAt ?? o.appliedAt, o.name, formatPhone(o.phone), o.className, when(o), o.amount, o.method, statusChip(o).label, o.orderNo, o.email, o.shop]),
    );

  return (
    <div className="wrap ops">
      <header className="ops-head">
        <p className="ops-eyebrow">수강 운영</p>
        <h1>신청자 목록</h1>
        <p className="ops-lead">수업을 신청한 사람을 강의별로 모아 보고, 엑셀(CSV)로 내보내요.</p>
      </header>

      <div className="toolbar">
        <div className="frow">
          <input className="inp q" placeholder="이름·연락처 검색" aria-label="검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="inp" aria-label="강의 선택" value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="">모든 강의</option>
            {classes.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <div className="seg">
            {SEG.map(([v, label]) => (
              <button key={v} type="button" className={st === v ? "on" : ""} onClick={() => setSt(v)}>{label}</button>
            ))}
          </div>
        </div>
        <button className="btn btn-ghost" type="button" onClick={exportCsv} disabled={list.length === 0}>엑셀(CSV)로 내보내기</button>
      </div>

      <div className="card">
        <div className="rows">
          {list.length === 0 ? (
            <div className="empty">
              <b>{initial.length ? "조건에 맞는 신청자가 없어요" : "아직 신청자가 없어요"}</b>
              {initial.length ? null : "수강 신청이 들어오면 여기에 쌓여요."}
            </div>
          ) : (
            list.map((o) => {
              const chip = statusChip(o);
              return (
                <div key={o.id} className="row r3">
                  <div>
                    <div className="nm">{o.name || "-"}</div>
                    <div className="sub">{formatPhone(o.phone)}{o.shop ? ` · ${o.shop}` : ""}</div>
                  </div>
                  <div>
                    <div className="nm">{o.className}</div>
                    <div className="sub">{when(o)}{o.option ? ` · ${o.option}` : ""}</div>
                  </div>
                  <div>
                    <div className="nm">{o.amount ? won(o.amount) : "무료"}</div>
                    <div className="sub">{o.method}</div>
                  </div>
                  <div><span className={`chip ${chip.tone}`}>{chip.label}</span></div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
