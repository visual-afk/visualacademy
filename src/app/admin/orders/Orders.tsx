"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/data/site";
import { formatPhone } from "@/lib/format";
import { BUCKET_LABEL, bucketOf, dayDiff, dot, statusChip, won, type Bucket } from "@/lib/opsStatus";
import type { OpsOrder } from "@/lib/adminOps";

type T = "offline" | "online";
type S = "all" | Bucket;
const LATER = "백엔드 연결 후 사용할 수 있어요";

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

/** 오른쪽 칸 — 담당자가 눌러야 하는 것. DB 에 아직 없는 처리는 disabled */
function Act({ o, today }: { o: OpsOrder; today: string }) {
  const b = bucketOf(o.status);
  let main: React.ReactNode;
  if (o.status === "입금대기") {
    main = (
      <>
        <button className="btn btn-mint sm" type="button" disabled>입금 확인</button>
        <button className="btn btn-danger sm" type="button" disabled>취소</button>
      </>
    );
  } else if (o.status === "취소신청") {
    main = <Link className="btn btn-ghost sm" href="/admin/claims">취소 요청 확인</Link>;
  } else if (b === "refund") {
    main = <span className="chip">{o.payStatus === "환불완료" || o.payStatus === "부분환불" ? "환불 처리됨" : "신청 취소됨"}</span>;
  } else if (!o.online) {
    if (b === "wait") {
      const isToday = o.classDate != null && dayDiff(o.classDate, today) === 0;
      main = (
        <>
          <label className="chip off"><input type="checkbox" disabled />입금시트</label>
          <label className="chip off"><input type="checkbox" disabled />안내 발송</label>
          <button className="btn btn-mint sm" type="button" disabled>수강완료</button>
          <Link className="btn btn-danger sm" href={ROUTES.adminPaymentFocus(o.orderNo, { refund: true })}>환불</Link>
          {!isToday && <span className="why full">수강완료는 강의 당일에 눌러요</span>}
        </>
      );
    } else {
      main = <span className="chip">정산 확정</span>;
    }
  } else if (b === "wait") {
    main = <button className="btn btn-mint sm" type="button" disabled>신청완료</button>;
  } else {
    const on = !o.expiresAt || dayDiff(o.expiresAt, today) >= 0;
    main = <span className={`chip ${on ? "mint" : ""}`}>{on ? "시청 중" : "차단됨"}</span>;
  }
  return (
    <div className="act">
      {main}
      <div className="line">
        <span className="why">회색 버튼은 {LATER}</span>
        {b !== "refund" && <button className="btn btn-ghost sm" type="button" disabled>주문 수정</button>}
        <button className="btn btn-ghost sm" type="button" disabled>정산에서 빼기</button>
      </div>
    </div>
  );
}

export default function Orders({ initial, today }: { initial: OpsOrder[]; today: string }) {
  const [type, setType] = useState<T>("offline");
  const [stat, setStat] = useState<S>("all");
  const ofType = initial.filter((o) => (type === "online") === o.online);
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
        지금은 보기 전용이에요. <b>환불</b>은 결제 내역 · 환불 화면에서 해요. 입금시트·안내 발송 체크, 수강완료·신청완료, 주문 수정, 정산에서 빼기는 {LATER}.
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
                  <Act o={o} today={today} />
                </div>
              );
            })
          )}
        </div>
      </div>

      {type === "offline" && (
        <div className="card">
          <h2>오프라인 담당자 체크</h2>
          <p className="muted">각 건의 <b>입금시트 정리</b> → <b>안내 발송</b>을 마치면 체크해 두세요. 강의 당일이 되면 수강완료 버튼이 켜져요.</p>
        </div>
      )}
    </div>
  );
}
