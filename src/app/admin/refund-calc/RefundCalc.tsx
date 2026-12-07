"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/data/site";

/*
 * 오프라인 환불 비율 — 7일 전까지 100% · 6~4일 전 90% · 3~1일 전 50% · 강의 당일 0%.
 * src/lib/classes.ts refundPolicy · src/data/mypage.ts refundRate 와 같은 규칙.
 * TODO: 공용 환불 규칙 파일(src/lib/refundRule.ts)이 생기면 그 refundRate 로 바꾼다 (지금은 병합 충돌을 피하려고 여기 둠).
 */
function refundRate(daysBefore: number): number {
  return daysBefore >= 7 ? 100 : daysBefore >= 4 ? 90 : daysBefore >= 1 ? 50 : 0;
}

const RATES: { k: number; label: string; value: string }[] = [
  { k: 100, label: "7일 전까지", value: "100%" },
  { k: 90, label: "6일 전 ~ 4일 전", value: "90%" },
  { k: 50, label: "3일 전 ~ 1일 전", value: "50%" },
  { k: 0, label: "강의 당일", value: "환불 불가" },
];

const num = (s: string) => parseInt(s.replace(/[^0-9]/g, ""), 10) || 0;
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
/** 날짜 두 개(YYYY-MM-DD)의 차이(일) — 시간대 영향 없이 */
const diffDays = (a: string, b: string) => Math.round((Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10)) - Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10))) / 86400000);

export default function RefundCalc({ today }: { today: string }) {
  const [lecture, setLecture] = useState("");
  const [cancel, setCancel] = useState(today);
  const [paid, setPaid] = useState("");
  const [point, setPoint] = useState("");

  const d = lecture && cancel ? diffDays(lecture, cancel) : null;
  const rate = d != null && d >= 0 ? refundRate(d) : null;
  const P = num(paid);
  const pt = num(point);

  let result;
  if (d == null) {
    result = <div className="am-muted">강의일과 취소일을 고르면 계산돼요.</div>;
  } else if (d < 0) {
    result = (
      <>
        <div className="am-big no">불가</div>
        <div className="am-muted" style={{ marginTop: 8 }}>이미 지난 강의예요.</div>
      </>
    );
  } else {
    result = (
      <>
        {rate === 0 ? (
          <div className="am-big no">환불 불가</div>
        ) : (
          <>
            <div className="am-muted">환불 금액</div>
            <div className="am-big">{won(Math.round((P * rate!) / 100))}</div>
          </>
        )}
        <div style={{ marginTop: 14 }}>
          <div className="am-line"><span>강의일까지</span><b>{d === 0 ? "당일" : `${d}일 전`}</b></div>
          <div className="am-line"><span>환불 비율</span><b>{rate === 0 ? "환불 불가" : `${rate}%`}</b></div>
          <div className="am-line"><span>결제금액</span><b>{won(P)}</b></div>
          {pt > 0 && <div className="am-line"><span>포인트로 되돌려요</span><b>{won(pt)}</b></div>}
        </div>
      </>
    );
  }

  return (
    <div className="wrap am-page">
      <div className="page-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 수강 운영</p>
          <h1>환불 계산</h1>
          <p>강의일과 취소일만 넣으면 환불 비율과 금액이 바로 나와요.</p>
        </div>
      </div>

      <div className="am-grid-main">
        <div className="am-card">
          <div className="am-two">
            <div className="am-field">
              <label htmlFor="rfLecture">강의일</label>
              <input className="am-inp" type="date" id="rfLecture" value={lecture} onChange={(e) => setLecture(e.target.value)} />
            </div>
            <div className="am-field">
              <label htmlFor="rfCancel">취소일</label>
              <input className="am-inp" type="date" id="rfCancel" value={cancel} onChange={(e) => setCancel(e.target.value)} />
            </div>
          </div>
          <div className="am-field">
            <label htmlFor="rfPaid">실제 결제금액 (원)</label>
            <input className="am-inp" inputMode="numeric" id="rfPaid" placeholder="예: 200000" value={paid} onChange={(e) => setPaid(e.target.value)} />
            <div className="am-hint">포인트·할인을 뺀 금액을 넣어요.</div>
          </div>
          <div className="am-field">
            <label htmlFor="rfPoint">쓴 포인트 (원) <span className="am-tiny">선택</span></label>
            <input className="am-inp" inputMode="numeric" id="rfPoint" placeholder="0" value={point} onChange={(e) => setPoint(e.target.value)} />
            <div className="am-hint">환불 비율은 위 결제금액(포인트를 뺀 금액)에만 적용해요. 쓴 포인트는 전액 포인트로 되돌려요.</div>
          </div>
          <div className="am-result" aria-live="polite">{result}</div>
        </div>

        <div className="am-card">
          <h2>환불 규정</h2>
          <table className="am-rate">
            <tbody>
              {RATES.map((r) => (
                <tr key={r.k} className={rate === r.k ? "hit" : undefined}>
                  <td>{r.label}</td>
                  <td>{r.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="am-note">
            <b>온라인 강의</b>는 영상을 시청한 뒤에는 환불이 안 돼요. 강의일이 없어서 이 계산은 오프라인 강의에만 써요.
          </div>
        </div>
      </div>
    </div>
  );
}
