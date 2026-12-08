"use client";

import Link from "next/link";
import { ROUTES } from "@/data/site";
import type { TodaySummary } from "@/lib/adminHome";

/*
 * 관리자 홈 '오늘 할 일' (12.07 통합 관리자 시안 p-home).
 * 카드를 누르면 그 일을 처리하는 화면(수강 관리는 해당 목록이 바로 보이게)으로 간다. href 가 없으면 숫자만.
 */
type Card = { t: string; v: number; h: string; href?: string };

const DOW = ["일", "월", "화", "수", "목", "금", "토"];
const label = (ymd: string) => {
  const d = new Date(`${ymd}T00:00:00`);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${DOW[d.getDay()]})`;
};
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

export default function Today({ s }: { s: TodaySummary }) {
  const off = `${ROUTES.adminOrders}?type=offline&stat=wait`;
  const on = `${ROUTES.adminOrders}?type=online&stat=wait`;
  const cards: Card[] = [
    { t: "오늘 수강완료 처리", v: s.todayDone, h: "강의 당일에만 누를 수 있어요", href: off },
    { t: "신청완료 누를 온라인 구매", v: s.onlineApply, h: "구매 후 담당자가 직접 눌러요", href: on },
    { t: "입금시트·안내 발송 남은 건", v: s.prepLeft, h: "오프라인 수강생 준비", href: off },
    { t: "답변 안 한 문의", v: s.ask, h: "강의 문의 · 카카오톡 · 제휴·가맹", href: ROUTES.adminInquiries },
    { t: "오늘 들어온 구매평", v: s.reviewsToday, h: "적립금은 구매평을 쓰면 자동으로 지급돼요" },
    { t: "시청 기간 2주 안에 끝나는 수강", v: s.soon, h: "끝나면 자동으로 차단돼요", href: `${ROUTES.adminOrders}?type=online` },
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
              <span className="v">{c.v}<small>건</small></span>
              <span className="h">{c.h}</span>
            </>
          );
          return c.href ? (
            <Link key={c.t} className="todo" href={c.href}>{body}</Link>
          ) : (
            <div key={c.t} className="todo static">{body}</div>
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

    </div>
  );
}
