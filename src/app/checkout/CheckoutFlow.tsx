"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PreparingModal } from "@/components/site/Preparing";
import { RefundLink } from "@/components/site/RefundPopup";
import { ROUTES, SITE_PREPARING } from "@/data/site";
import { getClassDetail } from "@/lib/classes";
import { fullDate, sessionDatesLabel, taxNote, won } from "@/lib/format";
import { openSessions, picksDate, seatsLeft, upcomingSessions } from "@/lib/sessions";
import { classCompare, classPrice, earlyActive, mmdd, optionCompare, optionPrice, saleName } from "@/lib/pricing";
import { useLoginName } from "@/lib/loginState";
import { CATEGORY_LABELS, computeStatus } from "@/lib/status";
import type { AcademyClass } from "@/lib/types";
import TossWidget, { type PendingOrder, type TossWidgetHandle } from "./TossWidget";

/*
 * 12.04 시안: 4단계 → 3단계 (클래스 상세 › 신청·결제 › 완료).
 * 신청 정보 입력과 결제 수단을 한 화면에 두고, 오른쪽 요약 박스에서 금액을 확인하고 결제한다.
 * 3단계(완료)는 토스 결제 후 /checkout/success 에서 서버가 보여준다.
 * 주문 생성(/api/orders)·토스 결제 호출·금액은 이전과 같다 — 화면 배치와 문구만 바뀜.
 */
const flowLabels = (free: boolean) => ["클래스 상세", free ? "무료 신청" : "신청·결제", "완료"];

function summaryRows(c: AcademyClass): [string, string][] {
  if (c.type === "online") {
    return [
      ["수강 기간", `결제일로부터 ${c.months}개월`],
      ["진도", "언제든 이어보기 가능"],
      ["형태", "VOD + 실습 자료 다운로드"],
    ];
  }
  // 날짜를 고르는 강의는 아래 날짜 고르기 칸이 대신한다. 여러 회차 강의는 회차 전체를 보여준다
  const when: [string, string][] = picksDate(c)
    ? []
    : c.sessions?.length
      ? [["수업 날짜", sessionDatesLabel(c.sessions.map((s) => s.date), "all")]]
      : [["수업 날짜", c.date ? fullDate(c.date) : "미정"]];
  return [
    ...when,
    ["시간", c.time ?? "-"],
    ["장소", c.place ?? "-"],
  ];
}

function Flow({ slug, free }: { slug: string; free: boolean }) {
  const step = 2;
  const labels = flowLabels(free);
  return (
    <div className="flowbar">
      <div className="wrap">
        <div className="flow">
          {labels.map((l, i) => {
            const n = i + 1;
            const cls = n < step ? "done" : n === step ? "current" : "";
            const inner = (
              <>
                <div className="fnum">{n < step ? "✓" : n}</div>
                <div className="flabel">{l}</div>
              </>
            );
            return (
              <span key={l} style={{ display: "contents" }}>
                {n === 1 ? (
                  <Link className={`flow-step ${cls}`} href={ROUTES.classDetail(slug)}>{inner}</Link>
                ) : (
                  <div className={`flow-step ${cls}`}>{inner}</div>
                )}
                {i < labels.length - 1 && <div className={`flow-line${n < step ? " done" : ""}`} />}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

const noop = () => () => {};
/** 하이드레이션이 끝났는지 — 서버 렌더와 첫 화면에서는 로그인 안내를 띄우지 않기 위해 */
function useHydrated() {
  return useSyncExternalStore(noop, () => true, () => false);
}

export type Prefill = { name: string; phone: string; email: string; shop: string };

/** 로그인하러 다녀오는 동안 입력한 신청 정보를 이 탭에만 잠깐 보관한다 */
const draftKey = (slug: string) => `va-checkout-draft:${slug}`;
type Draft = { form: Prefill; checks: Record<string, boolean>; optionIdx: number; sessionDate?: string };

/** loggedIn: 서버가 확인한 로그인 여부 (Supabase 키가 없는 목업 단계에선 undefined → 브라우저 표시를 따른다) */
export default function CheckoutFlow({
  c,
  prefill,
  loggedIn,
  initialOption = 0,
}: {
  c: AcademyClass | undefined;
  prefill?: Prefill;
  loggedIn?: boolean;
  initialOption?: number;
}) {
  /* 가격 옵션 — 하나뿐이면 자동으로 그 옵션(0번). 여러 개인 클래스만 요약 박스에서 고른다 */
  const [optionIdx, setOptionIdx] = useState(c?.options?.[initialOption] ? initialOption : 0);
  /* 날짜를 골라 수강하는 강의 — 남은 날짜가 하나뿐이면 자동 선택 */
  const [sessionDate, setSessionDate] = useState(() => {
    const open = c && picksDate(c) ? openSessions(c) : [];
    return open.length === 1 ? open[0].date : "";
  });
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState(prefill ?? { name: "", phone: "", email: "", shop: "" });
  const [formError, setFormError] = useState("");
  /* 주문이 만들어지면(= 결제 수단 열림) 신청 정보는 잠긴다. '신청 정보 고치기'로 풀면 다시 주문을 만든다 (예전 '이전 단계로'와 같음) */
  const [order, setOrder] = useState<PendingOrder | null>(null);
  const [busy, setBusy] = useState(false);
  const toss = useRef<TossWidgetHandle>(null);
  const [payReady, setPayReady] = useState(false);
  const [paying, setPaying] = useState(false);
  const router = useRouter();
  /* 12.07: 신청 정보 입력까지는 로그인 없이. 결제 수단을 열 때 로그인 전이면 안내 → 카카오 로그인 (로그인 후 이 신청 화면으로 돌아옴) */
  const loginName = useLoginName();
  const hydrated = useHydrated();
  const [gateOpen, setGateOpen] = useState(false);
  const needLogin = hydrated && !(loggedIn ?? loginName);
  const showGate = needLogin && gateOpen;
  const closeGate = () => setGateOpen(false);
  /* 자사몰 준비중(SITE_PREPARING) — 결제·신청 버튼을 누르면 로그인 창 대신 준비중 안내만 띄우고 진행하지 않는다 */
  const [prepOpen, setPrepOpen] = useState(false);
  const closePrep = useCallback(() => setPrepOpen(false), []);

  /* 로그인하고 돌아왔을 때 입력하던 내용 복원 — sessionStorage 는 하이드레이션 뒤에만 읽을 수 있어 effect 안에서 한다 */
  const slugForDraft = c?.slug;
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    if (!slugForDraft) return;
    try {
      const raw = sessionStorage.getItem(draftKey(slugForDraft));
      if (!raw) return;
      sessionStorage.removeItem(draftKey(slugForDraft));
      const d = JSON.parse(raw) as Draft;
      /* 회원 정보로 채워진 칸은 그대로 두고, 비어 있는 칸만 입력하던 값으로 채운다 */
      setForm((f) => ({ name: f.name || d.form.name, phone: f.phone || d.form.phone, email: f.email || d.form.email, shop: f.shop || d.form.shop }));
      setChecks(d.checks ?? {});
      if (Number.isInteger(d.optionIdx) && c?.options?.[d.optionIdx]) setOptionIdx(d.optionIdx);
      if (d.sessionDate && c && openSessions(c).some((s) => s.date === d.sessionDate)) setSessionDate(d.sessionDate);
    } catch {
      /* 저장공간을 못 쓰는 브라우저면 그냥 넘어간다 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugForDraft]);
  /* eslint-enable react-hooks/set-state-in-effect */

  const topbar = (
    <div className="topbar">
      <div className="wrap topbar-inner">
        <Link href={ROUTES.home} className="co-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-img" src="/images/brand/logo.png" alt="비주얼아카데미" width={231} height={20} />
        </Link>
        {c && (
          <div className="crumb">
            <Link href={ROUTES.classes}>클래스</Link> &nbsp;›&nbsp; <Link href={ROUTES.classList(c.cat)}>{CATEGORY_LABELS[c.cat]}</Link> &nbsp;›&nbsp; {c.name}
          </div>
        )}
      </div>
    </div>
  );
  const footer = <footer className="co-footer">결제는 토스페이먼츠로 안전하게 처리돼요 · (주)비주얼뷰티</footer>;

  /* 신청할 수 없는 클래스 */
  const status = c ? computeStatus(c) : null;
  const purchasable = c && c.price !== null && !["종료", "마감", "품절", "개설대기", "개설예정"].includes(status!);
  if (!c || !purchasable) {
    return (
      <>
        {topbar}
        <div className="center-state">
          <div className="result-icon fail">!</div>
          <h2>{c ? "지금은 신청할 수 없는 클래스예요" : "클래스를 찾을 수 없어요"}</h2>
          <p>{c ? `현재 상태: ${status}` : "신청할 클래스를 먼저 선택해주세요."}</p>
          <div className="center-actions">
            {c && <Link className="btn btn-mint" href={ROUTES.classDetail(c.slug)}>클래스 상세로 돌아가기</Link>}
            <Link className="btn btn-ghost" href={ROUTES.classes}>클래스 목록 보기</Link>
          </div>
        </div>
        {footer}
      </>
    );
  }

  const d = getClassDetail(c);
  const option = c.options?.[optionIdx];
  // 기간 할인 중이면 할인가 (서버도 주문을 만들 때 같은 규칙으로 금액을 정한다)
  const price = option ? optionPrice(option) : classPrice(c)!;
  const saleBefore = option ? null : classCompare(c);
  /* 주문이 이미 만들어졌으면(= 서버가 유료라고 답함) 무료 화면으로 보지 않는다 */
  const free = price === 0 && !order;
  const locked = !!order;
  const multiOption = !!c.options && c.options.length > 1;
  const pickDate = picksDate(c);
  /* 요약 박스 금액 — 주문이 만들어진 뒤에는 서버가 정한 주문 금액을 그대로 보여준다 */
  const shownAmount = order ? order.amount : price;
  const requiredChecks = [
    ...(d.needPrereq ? [{ k: "prereq", label: "선수 과정 이수 여부를 확인했어요", link: null }] : []),
    /* 12.02 결정은 '신청 화면 환불 문구 제거'지만, /api/orders 가 agreements.refund 를 필수로 검사해서 동의 칸은 남긴다 (백엔드 필요) */
    { k: "refund", label: "환불 규정을 확인했어요", link: "refund" },
    { k: "terms", label: "이용약관 및 개인정보 수집에 동의해요", link: ROUTES.privacy },
  ];
  const allChecked = requiredChecks.every((r) => checks[r.k]);

  /* 결제 수단 열기 — 서버에 주문을 만들어 주문번호·금액을 받는다 (금액은 서버가 정함) */
  const toPay = async () => {
    if (SITE_PREPARING) {
      setPrepOpen(true);
      return;
    }
    if (needLogin) {
      try {
        sessionStorage.setItem(draftKey(c.slug), JSON.stringify({ form, checks, optionIdx, sessionDate } satisfies Draft));
      } catch {
        /* 보관을 못 해도 로그인은 진행한다 */
      }
      setGateOpen(true);
      return;
    }
    if (pickDate && !sessionDate) {
      setFormError("수강할 날짜를 골라주세요");
      document.querySelector(".sb-options.dates")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (!form.name.trim() || !/^01[0-9]-?\d{3,4}-?\d{4}$/.test(form.phone.trim())) {
      setFormError("이름과 휴대폰 번호(010-0000-0000)를 정확히 입력해주세요");
      return;
    }
    setFormError("");
    setBusy(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: c.slug, applicant: form, agreements: checks, ...(option ? { option: optionIdx } : {}), ...(pickDate ? { sessionDate } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFormError(data.error ?? "신청서를 저장하지 못했어요. 잠시 후 다시 시도해주세요.");
        return;
      }
      if (data.free) {
        router.push(`/checkout/success?free=1&orderId=${encodeURIComponent(data.orderNo)}`);
        return;
      }
      setPayReady(false);
      setOrder(data as PendingOrder);
      requestAnimationFrame(() => document.getElementById("co-pay")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } finally {
      setBusy(false);
    }
  };

  /* 결제하기 — 토스 위젯의 결제 요청을 그대로 부른다 */
  const payNow = async () => {
    if (SITE_PREPARING) {
      setPrepOpen(true);
      return;
    }
    if (!toss.current) return;
    setPaying(true);
    try {
      await toss.current.pay();
    } finally {
      setPaying(false);
    }
  };

  /* 신청 정보 고치기 — 결제 수단을 닫고 입력칸을 다시 연다 */
  const editInfo = () => {
    setOrder(null);
    setPayReady(false);
  };

  const mainBtn = order ? (
    <button type="button" className="btn btn-mint" disabled={!payReady || paying} onClick={payNow}>
      {payReady ? `${won(order.amount)} 결제하기` : "결제 화면 불러오는 중…"}
    </button>
  ) : free ? (
    <button type="button" className="btn btn-mint" disabled={!allChecked || busy} onClick={toPay}>{busy ? "신청서 저장 중…" : "무료 신청하기"}</button>
  ) : (
    <button type="button" className="btn btn-mint" disabled={!allChecked || busy} onClick={toPay}>{busy ? "신청서 저장 중…" : "결제 수단 고르기"}</button>
  );

  const body = (
    <div className="wrap">
      <div className="order-grid">
        <div>
          <div className="panel">
            <h3>신청자 정보</h3>
            {(
              [
                ["name", "이름", "홍길동", "text"],
                ["phone", "휴대폰 번호", "010-0000-0000", "tel"],
                ["email", "이메일", "example@email.com", "email"],
                ["shop", "근무 매장 (선택)", "매장명을 입력해주세요", "text"],
              ] as const
            ).map(([k, label, ph, type]) => (
              <div key={k} className="field">
                <label htmlFor={`co-${k}`}>{label}</label>
                <input id={`co-${k}`} type={type} placeholder={ph} value={form[k]} disabled={locked} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </div>
            ))}
            {formError && <div className="field"><p className="err">{formError}</p></div>}
          </div>

          <div className="panel">
            <h3>확인 사항</h3>
            {requiredChecks.map((r) => (
              <label key={r.k} className="check-row">
                <input type="checkbox" checked={!!checks[r.k]} disabled={locked} onChange={(e) => setChecks({ ...checks, [r.k]: e.target.checked })} />
                <div>
                  <span className="cr-title">{r.label}</span>
                  {r.link === "refund" ? (
                    <RefundLink className="cr-link">보기</RefundLink>
                  ) : (
                    r.link && <Link className="cr-link" href={r.link} target="_blank">보기</Link>
                  )}
                </div>
              </label>
            ))}
          </div>

          {!free && (
            <div className="panel" id="co-pay">
              <h3>결제 수단</h3>
              {order ? (
                <>
                  <TossWidget ref={toss} order={order} customer={form} slug={c.slug} onReadyChange={setPayReady} />
                  <button type="button" className="btn btn-ghost" onClick={editInfo}>신청 정보 고치기</button>
                </>
              ) : (
                <p className="pay-hold">신청자 정보와 확인 사항을 마친 뒤 <b>결제 수단 고르기</b>를 누르면 여기에서 결제 수단을 고를 수 있어요.</p>
              )}
            </div>
          )}
        </div>

        <div className="summary-box">
          <p className="sb-title">{CATEGORY_LABELS[c.cat]}</p>
          <p className="sb-class">{c.name}</p>
          <dl>
            {summaryRows(c).map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
            {option && !multiOption && <div><dt>옵션</dt><dd>{option.label}</dd></div>}
          </dl>
          {/* 날짜를 골라 수강하는 강의 — 지난 날짜는 빼고, 자리가 없는 날짜는 마감으로 */}
          {pickDate && (
            <div className="sb-options dates" role="radiogroup" aria-label="수강 날짜">
              {upcomingSessions(c).map((s) => {
                const left = seatsLeft(s, c);
                const full = left === 0;
                return (
                  <label key={s.date} className={`sb-option${s.date === sessionDate ? " on" : ""}${full ? " off" : ""}`}>
                    <input type="radio" name="session-date" checked={s.date === sessionDate} disabled={locked || full} onChange={() => setSessionDate(s.date)} />
                    <span className="so-label">{fullDate(s.date)}</span>
                    <span className="so-price">{full ? "마감" : left != null && left <= 3 ? `${left}자리 남음` : ""}</span>
                  </label>
                );
              })}
            </div>
          )}
          {/* 가격 옵션이 여러 개인 클래스만 고르는 칸을 보여준다 (하나뿐이면 자동 선택) */}
          {multiOption && (
            <div className="sb-options" role="radiogroup" aria-label="수강 옵션">
              {c.options!.map((o, i) => (
                <label key={o.label} className={`sb-option${i === optionIdx ? " on" : ""}`}>
                  <input type="radio" name="price-option" checked={i === optionIdx} disabled={locked} onChange={() => setOptionIdx(i)} />
                  <span className="so-label">
                    {o.label}
                    {earlyActive(o) && <em className="so-early">얼리버드 ~{o.earlyUntil!.slice(5).replace("-", "/")}</em>}
                  </span>
                  {optionCompare(o) && <s className="so-before">{won(optionCompare(o)!)}</s>}
                  <span className="so-price">{won(optionPrice(o))}</span>
                </label>
              ))}
            </div>
          )}
          {saleBefore != null && shownAmount === price && (
            <dl className="sb-sale">
              <div><dt>정가</dt><dd>{won(saleBefore)}</dd></div>
              <div><dt>{saleName(c)} (~{mmdd(c.sale!.until)})</dt><dd className="minus">-{won(saleBefore - price)}</dd></div>
            </dl>
          )}
          <div className="sb-total"><span className="lbl">{free ? "신청 금액" : "결제 금액"}</span><span className="amt">{free ? "무료" : won(shownAmount)}</span></div>
          {!free && <p className="tax-note">{taxNote(shownAmount, c.taxType)}</p>}
          {mainBtn}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {topbar}
      <Flow slug={c.slug} free={free} />
      {body}
      {footer}
      {prepOpen && <PreparingModal onClose={closePrep} />}
      {showGate && (
        <div className="login-gate" onClick={(e) => e.target === e.currentTarget && closeGate()}>
          <div className="lg-box" role="dialog" aria-modal="true" aria-label="로그인이 필요해요">
            <h3>로그인이 필요해요</h3>
            <p>결제 전에 카카오 로그인이 필요해요. 입력한 내용은 그대로 남아 있어요.</p>
            <Link className="lg-kakao" href={ROUTES.login(ROUTES.checkout(c.slug) + (optionIdx ? `&opt=${optionIdx}` : ""))}>카카오로 로그인</Link>
            <button type="button" className="lg-close" onClick={closeGate}>닫기</button>
          </div>
        </div>
      )}
    </>
  );
}
