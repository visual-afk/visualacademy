"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/data/site";
import type { SettleRow } from "@/lib/adminMisc";

type Period = "1w" | "1m" | "3m" | "6m" | "custom";
const PERIODS: { v: Period; label: string }[] = [
  { v: "1w", label: "1주" },
  { v: "1m", label: "1달" },
  { v: "3m", label: "3개월" },
  { v: "6m", label: "6개월" },
  { v: "custom", label: "날짜 직접" },
];

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const dot = (d: string) => d.replace(/-/g, ".");
const net = (r: SettleRow) => r.amount - r.refunded;

/** YYYY-MM-DD 날짜 계산 (UTC 기준이라 시간대 영향 없음) */
function shift(day: string, { days = 0, months = 0 }: { days?: number; months?: number }) {
  const d = new Date(`${day}T00:00:00Z`);
  if (months) d.setUTCMonth(d.getUTCMonth() + months);
  if (days) d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
/** 시안 getRange 와 같은 기간 — 오늘 포함 */
function rangeOf(p: Period, today: string, from: string, to: string): [string, string] {
  if (p === "custom") {
    let a = from, b = to;
    if (a && b && a > b) [a, b] = [b, a];
    return [a || "0000-00-00", b || "9999-12-31"];
  }
  if (p === "1w") return [shift(today, { days: -6 }), today];
  const m = p === "1m" ? 1 : p === "3m" ? 3 : 6;
  return [shift(shift(today, { months: -m }), { days: 1 }), today];
}

export default function Settle({ rows, today }: { rows: SettleRow[]; today: string }) {
  const [period, setPeriod] = useState<Period>("1m");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const pickPeriod = (p: Period) => {
    setPeriod(p);
    if (p === "custom" && !from) {
      setFrom(shift(today, { months: -1 }));
      setTo(today);
    }
  };

  const rg = rangeOf(period, today, from, to);
  const inRange = rows.filter((r) => r.paidAt >= rg[0] && r.paidAt <= rg[1]);
  const done = inRange.filter((r) => r.status === "수강완료");
  const hold = inRange.filter((r) => r.status === "수강확정");
  const gross = done.reduce((s, r) => s + net(r), 0);
  const holdSum = hold.reduce((s, r) => s + net(r), 0);

  const byClass = new Map<string, { n: number; sum: number }>();
  for (const r of done) {
    const x = byClass.get(r.className) ?? { n: 0, sum: 0 };
    x.n++;
    x.sum += net(r);
    byClass.set(r.className, x);
  }
  const rangeText = period === "custom" && (!from || !to) ? "날짜를 골라 주세요" : `${dot(rg[0])} ~ ${dot(rg[1])}`;

  return (
    <div className="wrap am-page">
      <div className="page-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 매출</p>
          <h1>정산</h1>
          <p>수강완료가 된 건만 정산에 들어가요. 총 판매 금액과 포인트 적용 후 실제 판매금액을 함께 봐요.</p>
        </div>
      </div>

      <div className="am-toolbar">
        <div className="am-period">
          <div className="seg" role="group" aria-label="기간">
            {PERIODS.map((p) => (
              <button key={p.v} type="button" className={period === p.v ? "on" : undefined} aria-pressed={period === p.v} onClick={() => pickPeriod(p.v)}>{p.label}</button>
            ))}
          </div>
          {period === "custom" && (
            <span className="am-dates">
              <input type="date" className="am-inp sm" aria-label="시작일" value={from} onChange={(e) => setFrom(e.target.value)} />
              ~
              <input type="date" className="am-inp sm" aria-label="종료일" value={to} onChange={(e) => setTo(e.target.value)} />
            </span>
          )}
        </div>
      </div>

      <div className="am-stats">
        <div className="am-card span2">
          <p className="lab">총 판매 금액</p>
          <div className="am-big">{won(gross)}</div>
          <span className="am-tiny">수강완료 {done.length}건 · 부분환불은 뺀 금액</span>
          <span className="am-tiny">{rangeText} · 결제일 기준</span>
          <div className="am-reason">포인트 적용 후 실제 판매금액은 포인트 기능이 생기면 함께 보여요. 지금은 포인트가 없어 총 판매 금액과 같아요.</div>
        </div>
        <div className="am-card">
          <p className="lab">정산 보류 (수강대기)</p>
          <div className="am-big">{won(holdSum)}</div>
          <span className="am-tiny">수강확정 {hold.length}건 · 환불 가능성 있음</span>
        </div>
      </div>

      <div className="am-card">
        {done.length === 0 ? (
          <div className="am-empty">
            <b>이 기간에 정산할 건이 없어요</b>
            기간을 늘리거나 날짜를 바꿔 보세요. 수강완료 처리한 건이 여기에 들어와요.
          </div>
        ) : (
          <>
            <h2>상품별</h2>
            <div className="am-rows">
              {[...byClass.entries()].sort((a, b) => b[1].sum - a[1].sum).map(([name, x]) => (
                <div key={name} className="am-row settle">
                  <div className="nm">{name}</div>
                  <div className="sub">{x.n}건</div>
                  <div className="num">{won(x.sum)}</div>
                  <div />
                </div>
              ))}
            </div>
            <h2 className="am-gap">건별 결제 내역</h2>
            <div className="am-rows">
              {done.map((r) => (
                <div key={r.orderNo} className="am-row settle">
                  <div>
                    <div className="nm">{r.name}</div>
                    <div className="sub">{r.className} · {dot(r.paidAt)}</div>
                  </div>
                  <div className="sub">{r.online ? "온라인" : "오프라인"} · {r.method}</div>
                  <div className="num">{won(net(r))}</div>
                  <div className="sub r">{r.refunded > 0 ? `결제 ${won(r.amount)} · 부분환불 −${won(r.refunded)}` : r.orderNo}</div>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="am-hint" style={{ marginTop: 12 }}>
          결제방법별·기간별 보기는 <Link className="am-link" href={ROUTES.adminPayments}>결제 내역 화면</Link>에서 같은 조건으로 볼 수 있어요.
        </div>
      </div>
    </div>
  );
}
