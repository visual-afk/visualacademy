"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/data/site";
import type { TodaySummary } from "@/lib/adminHome";

/*
 * 관리자 홈 '오늘 할 일' (12.07 통합 관리자 시안 p-home).
 * 카드 숫자는 지금 DB로 셀 수 있는 것만 — 못 세는 칸은 '–'.
 * 아직 '준비 중'인 화면(수강 관리 등)으로 가는 카드는 눌러도 이동하지 않고 준비 중 안내만 띄운다.
 */
type Card = {
  t: string;
  v: number | null;
  h: string;
  /** 열린 화면이면 주소, 준비 중이면 soon 에 화면 이름 */
  href?: string;
  soon?: string;
};

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const label = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00`);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export default function Today({ s }: { s: TodaySummary }) {
  const [soon, setSoon] = useState<string | null>(null);
  const cards: Card[] = [
    { t: "오늘 수강완료 처리", v: s.todayDone, h: "강의 당일에만 누를 수 있어요", soon: "수강 관리" },
    { t: "신청완료 누를 온라인 구매", v: null, h: "구매 후 담당자가 직접 눌러요 · 백엔드 연결 후 셀 수 있어요", soon: "수강 관리" },
    { t: "입금시트·안내 발송 남은 건", v: null, h: "오프라인 수강생 준비 · 백엔드 연결 후 셀 수 있어요", soon: "수강 관리" },
    { t: "답변 안 한 문의", v: s.ask, h: "강의 문의 · 카카오톡 · 제휴·가맹", href: ROUTES.adminInquiries },
    { t: "지급 대기 구매평", v: null, h: "확인 후 지급 버튼 · 백엔드 연결 후 셀 수 있어요", soon: "구매평 포인트" },
    { t: "시청 기간 2주 안에 끝나는 수강", v: s.soon, h: "끝나면 자동으로 차단돼요", soon: "수강 관리" },
  ];
  const m = s.month;

  return (
    <div className="wrap home">
      <header className="ops-head">
        <p className="ops-eyebrow">홈</p>
        <h1>오늘 할 일</h1>
        <p className="ops-lead">{label(s.today)} 기준이에요.</p>
      </header>

      <div className="todo-grid">
        {cards.map((c) => {
          const body = (
            <>
              <span className="t">{c.t}</span>
              <span className="v">{c.v ?? "–"}{c.v != null && <small>건</small>}</span>
              <span className="h">{c.h}</span>
              {c.soon && <span className="soon-tag">준비 중</span>}
            </>
          );
          return c.href ? (
            <Link key={c.t} className="todo" href={c.href}>{body}</Link>
          ) : (
            <button key={c.t} type="button" className="todo" onClick={() => setSoon(c.soon ?? null)}>{body}</button>
          );
        })}
      </div>

      <section className="card">
        <div className="card-top">
          <h2>이번 달 매출</h2>
          <Link className="btn btn-ghost sm" href={`${ROUTES.adminClasses}#sales`}>매출 현황 보기</Link>
        </div>
        <div className="stat3">
          <div className="st"><p className="muted">정산 확정</p><p className="big">{won(m.done)}</p><p className="tiny">수강완료 {m.nDone}건</p></div>
          <div className="st"><p className="muted">정산 보류</p><p className="big">{won(m.wait)}</p><p className="tiny">수강대기 {m.nWait}건</p></div>
          <div className="st"><p className="muted">환불·취소</p><p className="big">{won(m.refund)}</p><p className="tiny">환불 {m.nRefund}건 · 부분환불 포함 금액</p></div>
        </div>
        <p className="tiny note">결제일 기준이에요. 자세한 내역은 <Link href={ROUTES.adminSettle}>정산</Link>에서 봐요.</p>
      </section>

      <section className="card">
        <h2>수강 한 건이 흘러가는 길</h2>
        <p className="muted flow-lead">파란 칸은 자동, 초록 칸은 담당자가 직접 눌러요.</p>
        <p className="lbl">오프라인 강의</p>
        <div className="steps">
          <div className="step auto"><p className="k">1 · 자동</p><p className="s">수강대기</p><p className="w">결제하면 시작. 환불 가능, 정산 보류</p></div>
          <div className="step me"><p className="k">2 · 담당자</p><p className="s">입금시트 · 안내 발송</p><p className="w">성함·연락처 정리, 시간·준비물 안내</p></div>
          <div className="step me"><p className="k">3 · 담당자 (강의 당일)</p><p className="s">수강완료</p><p className="w">정산 확정 (무통장·계좌이체는 현금영수증)</p></div>
        </div>
        <p className="lbl">온라인 강의</p>
        <div className="steps">
          <div className="step auto"><p className="k">1 · 자동</p><p className="s">수강 탭 열림 · 명단 등록</p><p className="w">결제 즉시</p></div>
          <div className="step me"><p className="k">2 · 담당자</p><p className="s">신청완료</p><p className="w">구매 후 직접 누름</p></div>
          <div className="step auto"><p className="k">3 · 자동</p><p className="s">시청 기간 끝나면 차단</p><p className="w">구매일부터 3·6·9개월</p></div>
        </div>
      </section>

      {soon && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setSoon(null)}>
          <div className="modal" role="dialog" aria-modal="true" aria-label="준비 중">
            <h3>준비 중이에요</h3>
            <p className="m-body">{soon} 화면은 백엔드 연결 후 열려요. 지금은 셀 수 있는 숫자만 먼저 보여드려요.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-mint" onClick={() => setSoon(null)}>확인</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
