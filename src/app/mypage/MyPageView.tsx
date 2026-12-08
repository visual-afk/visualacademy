"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/common/useToast";
import SiteHeader from "@/components/site/SiteHeader";
import TabBar from "@/components/site/TabBar";
import {
  appBadge,
  appNotice,
  applications as mockApplications,
  CLAIM_REASONS,
  claimInfo,
  me as mockMe,
  MY_TABS,
  myCourses as mockCourses,
  myPayments as mockPayments,
  showInApply,
  type MyApplication,
  type MyCourse,
  type MyPayment,
  type MyPaymentStatus,
} from "@/data/mypage";
import { ROUTES } from "@/data/site";
import { dday, taxNote, won } from "@/lib/format";
import { logout } from "@/lib/loginState";
import ReviewModal from "./ReviewModal";
import InfoForm from "./InfoForm";

type MyTab = (typeof MY_TABS)[number]["key"];

const PAY_BADGE: Record<MyPaymentStatus, string> = {
  결제완료: "badge-mint",
  "입금 대기": "badge-amber",
  부분환불: "badge-amber",
  환불완료: "badge-red",
};

type Receipt = MyPayment;
type InvoiceForm = { p: Receipt; bizNo: string; bizName: string; ceo: string; email: string; error: string; sending: boolean };
type Modal = { kind: "receipt"; p: Receipt } | { kind: "invoice"; f: InvoiceForm } | { kind: "claim"; list: MyApplication[] } | { kind: "withdraw" } | { kind: "logout" } | null;

export type MyInfo = typeof mockMe & { shop?: string; marketing?: boolean; live?: boolean };
export type MyData = { applications: MyApplication[]; payments: MyPayment[]; courses: MyCourse[]; points?: number };

const MOCK: MyData = { applications: mockApplications, payments: mockPayments, courses: mockCourses };

/** 수강 내역·온라인 수강 카드의 구매평 버튼 */
function ReviewBtn({ a, onWrite }: { a?: MyApplication; onWrite: (a: MyApplication) => void }) {
  if (!a?.orderId || !a.review) return null;
  if (a.review === "done") return <span className="app-reviewed">구매평 작성 완료</span>;
  return <button type="button" className="app-review" onClick={() => onWrite(a)}>구매평 쓰고 적립금 받기</button>;
}

/** 2026-10-25T10:00:00Z → 2026.10.25 */
const dotDate = (iso: string) => iso.slice(0, 10).replace(/-/g, ".");

/** 온라인 수강 카드 오른쪽 — 수강 버튼 · 남은 기간, 또는 상태 뱃지 */
function CourseRight({ c, app, onMock }: { c: MyCourse; app?: MyApplication; onMock: () => void }) {
  if (app?.status === "취소 요청") return <span className="badge badge-amber">취소·환불 접수</span>;
  if (app?.status === "신청 취소") return <span className="badge badge-red">{app.refunded ? "환불 완료" : "신청 취소"}</span>;
  const left = c.expiresAt ? dday(c.expiresAt) : null;
  if (left != null && left < 0) return <span className="badge badge-line">시청 기간 종료</span>;
  const label = c.done ? "다시보기" : c.pct > 0 ? "이어보기" : "바로 수강하기";
  const cls = `btn ${c.done ? "btn-ghost" : "btn-mint"} btn-sm`;
  return (
    <>
      {c.classId ? (
        <Link className={cls} href={`/mypage/courses/${c.classId}`}>{label}</Link>
      ) : (
        <button type="button" className={cls} onClick={onMock}>{label}</button>
      )}
      {c.expiry && (
        <span className="course-expiry">
          {left != null && left <= 14 ? `D-${left} · ` : ""}
          {c.expiry}까지 시청 가능
        </span>
      )}
    </>
  );
}

/** 온라인 수강 썸네일 — 등록된 이미지를 칸에 맞춰 잘라 보여주고, 없거나 못 불러오면 강의 이름 앞 글자 */
function CourseThumb({ c }: { c: MyCourse }) {
  const [failed, setFailed] = useState(false);
  if (c.img && !failed) {
    return (
      <div className={`course-thumb ${c.thumb}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- 외부(Supabase·아임웹) 이미지, 실패 시 앞 글자로 바꾼다 */}
        <img src={c.img} alt="" loading="lazy" onError={() => setFailed(true)} />
      </div>
    );
  }
  return <div className={`course-thumb ${c.thumb}`}><span className="course-initial">{c.title.trim().charAt(0)}</span></div>;
}

/** me·data: 로그인한 회원 정보와 신청·결제·수강 내역 (DB 미연결이면 목업) */
export default function MyPageView({ tab, me: loadedMe = mockMe, data = MOCK }: { tab: MyTab; me?: MyInfo; data?: MyData }) {
  const [info, setInfo] = useState(loadedMe); // 내 정보 저장하면 위 프로필 카드도 바로 바뀐다
  const me = info;
  const { applications: loaded, payments: myPayments, courses: myCourses } = data;
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);
  /* 방금 구매평을 쓴 신청은 '작성 완료'로 */
  const applications = loaded.map((a) => (a.orderId && reviewedIds.includes(a.orderId) ? { ...a, review: "done" as const } : a));
  const router = useRouter();
  const [modal, setModal] = useState<Modal>(null);
  const { toast, showToast } = useToast(2400);

  /* 취소·환불 탭 */
  const [picked, setPicked] = useState<string[]>([]);
  const [why, setWhy] = useState<string>(CLAIM_REASONS[0]);
  const [memo, setMemo] = useState("");
  const [sending, setSending] = useState(false);
  const [claimDone, setClaimDone] = useState<string[]>([]);

  const applyList = applications.filter(showInApply);
  const [writing, setWriting] = useState<MyApplication | null>(null); // 구매평 쓰는 중인 신청
  const [points, setPoints] = useState(data?.points ?? 0);
  const claimRows = applications.flatMap((a, i) => {
    const info = claimInfo(a, myCourses);
    return info ? [{ a, info, key: a.orderId ?? `mock-${i}` }] : [];
  });
  const claimable = claimRows.filter((r) => r.info.ok).length;
  const requested = applications.filter((a) => a.status === "취소 요청");
  const togglePick = (key: string) => setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : [...p, key]));

  const submitClaim = async (list: MyApplication[]) => {
    setModal(null);
    const reason = `${why}${memo.trim() ? ` · ${memo.trim()}` : ""}`.slice(0, 200);
    const real = list.filter((a) => a.orderId);
    // 목업(로그인 전 예시 화면)은 서버에 보내지 않는다
    if (real.length === 0) {
      setClaimDone(["예시 화면이라 실제로 접수되지는 않아요. 로그인하면 내 수강으로 신청할 수 있어요."]);
      setPicked([]);
      return;
    }
    setSending(true);
    let asked = 0;
    let cancelled = 0;
    const fails: string[] = [];
    try {
      for (const a of real) {
        try {
          const res = await fetch(`/api/me/orders/${a.orderId}/cancel`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason }),
          });
          const d = await res.json().catch(() => ({}));
          if (!res.ok) fails.push(`${a.title} — ${d.error ?? "신청하지 못했어요"}`);
          else if (d.status === "신청취소") cancelled++;
          else asked++;
        } catch {
          fails.push(`${a.title} — 연결이 끊겼어요. 다시 시도해주세요`);
        }
      }
    } finally {
      setSending(false);
    }
    const msgs: string[] = [];
    if (asked) msgs.push(`취소·환불 신청 ${asked}건이 접수됐어요. 바로 취소되지 않고, 관리자 확인 후 승인되면 환불이 진행돼요.`);
    if (cancelled) msgs.push(`입금 전(또는 무료) 신청 ${cancelled}건은 바로 취소됐어요.`);
    if (fails.length) msgs.push(`신청하지 못한 수강: ${fails.join(" / ")}`);
    setClaimDone(msgs);
    setPicked([]);
    setMemo("");
    if (asked || cancelled) {
      showToast(asked ? "신청이 접수됐어요 · 관리자 확인 후 승인돼요" : "신청을 취소했어요");
      router.refresh();
    }
  };

  const bizNoFormat = (v: string) => {
    const d = v.replace(/\D/g, "").slice(0, 10);
    return d.length > 5 ? `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}` : d.length > 3 ? `${d.slice(0, 3)}-${d.slice(3)}` : d;
  };
  const setInvoice = (f: InvoiceForm) => setModal({ kind: "invoice", f });
  const requestInvoice = async (f: InvoiceForm) => {
    if (f.sending) return;
    if (!f.p.orderId) {
      setModal(null);
      return showToast("세금계산서 신청이 접수됐어요");
    }
    setInvoice({ ...f, sending: true, error: "" });
    const res = await fetch(`/api/me/orders/${f.p.orderId}/invoice`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bizNo: f.bizNo, bizName: f.bizName, ceo: f.ceo, email: f.email }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return setInvoice({ ...f, sending: false, error: d.error ?? "신청하지 못했어요" });
    setModal(null);
    showToast("세금계산서 신청이 접수됐어요 · 익월 10일까지 이메일로 발행돼요");
    router.refresh();
  };

  return (
    <>
      <SiteHeader
        right={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setModal({ kind: "logout" })}>
            로그아웃
          </button>
        }
      />

      <div className="wrap narrow pagehead">
        <h1>마이페이지</h1>
        <p>수강 내역, 결제 내역, 온라인 수강을 한눈에 확인하세요.</p>
      </div>

      <div className="wrap narrow">
        <div className="profile-card">
          <div className="profile-avatar">{me.initial}</div>
          <div className="profile-info">
            <p className="profile-name">
              {me.name} 님 <span className="badge badge-mint">{me.grade}</span>
              {data?.points != null && <span className="profile-points">적립금 {won(points)}</span>}
            </p>
            <p className="profile-meta">{[me.email, me.phone].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="profile-actions">
            <Link className="btn btn-ghost btn-sm" href="/mypage?tab=info">정보 수정</Link>
          </div>
        </div>

        <TabBar basePath="/mypage" tabs={MY_TABS} active={tab} />

        <div className="tab-panel">
          {tab === "apply" && (
            <div className="section">
              <div className="section-head">
                <h2>수강 내역</h2>
                <span className="count">총 {applyList.length}건</span>
              </div>
              {applyList.length === 0 && <p className="empty-note">아직 신청한 클래스가 없어요. <Link href={ROUTES.classes}>클래스 보러가기</Link></p>}
              {applyList.map((a, i) => {
                const [label, cls] = appBadge(a);
                const notice = appNotice(a);
                return (
                  <div key={a.orderId ?? `${a.title}-${i}`} className="app-card">
                    <div className={`app-thumb ${a.thumb}`} />
                    <div className="app-body">
                      <p className="app-cat">{a.cat}</p>
                      <p className="app-title">{a.slug ? <Link href={ROUTES.classDetail(a.slug)}>{a.title}</Link> : a.title}</p>
                      <div className="app-meta">
                        <span>{a.when}</span>
                        <span>{a.place}</span>
                      </div>
                    </div>
                    <div className="app-right">
                      <span className={`badge ${cls}`}>{label}</span>
                      <span className="app-price">{won(a.price)}</span>
                      {(a.status === "수강 확정" || a.status === "입금 대기") && !a.review && (
                        <Link className="app-cancel" href="/mypage?tab=claim">취소·환불 신청</Link>
                      )}
                      <ReviewBtn a={a} onWrite={setWriting} />
                    </div>
                    {notice && <div className="app-notice">{notice}</div>}
                  </div>
                );
              })}
            </div>
          )}

          {tab === "pay" && (
            <div className="section">
              <div className="section-head">
                <h2>결제 내역</h2>
                <span className="count">총 {myPayments.length}건</span>
              </div>
              {myPayments.length === 0 ? (
                <p className="empty-note">결제 내역이 아직 없어요.</p>
              ) : (
                <table className="pay-table">
                  <thead>
                    <tr><th>결제일</th><th>상품명</th><th>결제수단</th><th>상태</th><th>금액</th><th>영수증</th></tr>
                  </thead>
                  <tbody>
                    {myPayments.map((p, i) => (
                      <tr key={`${p.item}-${i}`}>
                        <td data-label="결제일">{p.date}</td>
                        <td data-label="상품명" className="pay-item">{p.item}</td>
                        <td data-label="결제수단">{p.method}</td>
                        <td data-label="상태"><span className={`badge ${PAY_BADGE[p.status]}`}>{p.status}</span></td>
                        <td data-label="금액" className="pay-amount">{won(p.amount)}</td>
                        <td data-label="영수증">
                          {p.status === "입금 대기" ? "—" : (
                            <button type="button" className="receipt-link" onClick={() => setModal({ kind: "receipt", p })}>영수증</button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {tab === "online" && (
            <div className="section">
              <div className="section-head">
                <h2>온라인 수강</h2>
                <span className="count">총 {myCourses.length}건</span>
              </div>
              {myCourses.length === 0 && <p className="empty-note">구매한 온라인 강의가 아직 없어요. <Link href={ROUTES.classList("온라인")}>온라인 강의 보러가기</Link></p>}
              {myCourses.map((c) => {
                const app = c.classId != null ? applications.find((a) => a.online && a.classId === c.classId) : undefined;
                return (
                  <div key={c.classId ?? c.title} className="course-card">
                    <CourseThumb c={c} />
                    <div className="course-body">
                      <p className="course-title">{c.title}</p>
                      <p className="course-meta">{c.meta}</p>
                      <div className="progress-row">
                        <div className="progress-track"><div className="progress-fill" style={{ width: `${c.pct}%` }} /></div>
                        <span className="progress-pct">{c.pct}%</span>
                      </div>
                    </div>
                    <div className="course-right">
                      <CourseRight c={c} app={app} onMock={() => showToast("예시 화면이라 강의가 열리지 않아요")} />
                      <ReviewBtn a={app} onWrite={setWriting} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === "claim" && (
            <div className="section">
              <div className="section-head">
                <h2>취소 · 환불 신청</h2>
                {claimable > 0 && <span className="count">신청 가능 {claimable}건</span>}
              </div>
              <p className="cl-lead">
                취소하거나 환불받을 수강을 골라 신청해 주세요. <b>바로 취소되지 않고, 관리자 확인 후 승인해 드려요.</b> (입금 전·무료 신청은 바로 취소돼요)
              </p>
              {claimDone.length > 0 && (
                <div className="cl-done" role="status">
                  {claimDone.map((m) => <p key={m}>{m}</p>)}
                </div>
              )}
              {claimRows.length === 0 && claimDone.length === 0 && <p className="empty-note">취소·환불을 신청할 수 있는 수강이 없어요.</p>}
              {claimRows.length > 0 && (
                <>
                  {claimRows.map(({ a, info, key }) => (
                    <label key={key} className={`cl-pick${info.ok ? "" : " off"}`}>
                      <input type="checkbox" disabled={!info.ok || sending} checked={picked.includes(key)} onChange={() => togglePick(key)} />
                      <div>
                        <p className="t">{a.title}</p>
                        <p className="m">{a.when}</p>
                        <p className={`m${info.ok ? "" : " warn"}`}>{info.note}</p>
                      </div>
                      <div className="r">
                        <span>{won(a.price)}</span>
                        <span className={`badge ${a.status === "입금 대기" ? "badge-amber" : "badge-mint"}`}>{a.status === "입금 대기" ? "입금 대기" : "결제 완료"}</span>
                      </div>
                    </label>
                  ))}
                  <div className="cl-form">
                    <div className="field">
                      <label htmlFor="cl-why">사유</label>
                      <select id="cl-why" value={why} onChange={(e) => setWhy(e.target.value)}>
                        {CLAIM_REASONS.map((r) => <option key={r}>{r}</option>)}
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="cl-memo">추가로 남길 말 (선택)</label>
                      <input id="cl-memo" type="text" maxLength={150} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="관리자에게 전달돼요" />
                    </div>
                    <button
                      type="button"
                      className="btn btn-mint"
                      disabled={picked.length === 0 || sending}
                      onClick={() => setModal({ kind: "claim", list: claimRows.filter((r) => picked.includes(r.key)).map((r) => r.a) })}
                    >
                      {sending ? "신청하는 중…" : picked.length ? `선택한 ${picked.length}건 취소·환불 신청하기` : "취소·환불 신청하기"}
                    </button>
                  </div>
                </>
              )}
              <p className="cl-policy">
                환불 규정 — 오프라인: 수업 7일 전까지 100% · 6~4일 전 90% · 3~1일 전 50% · 당일 환불 불가 / 온라인: 시청 전 전액 · 시청 후 환불 불가
              </p>

              {requested.length > 0 && (
                <>
                  <p className="cl-sub">신청 내역</p>
                  {requested.map((a, i) => (
                    <div key={a.orderId ?? `${a.title}-${i}`} className="app-card cl-req">
                      <div className="app-body">
                        <p className="app-title">{a.title}</p>
                        <div className="app-meta">
                          <span>{won(a.price)}</span>
                          {a.cancelRequest && <span>{dotDate(a.cancelRequest.requestedAt)} 신청</span>}
                          {a.cancelRequest?.reason && <span>사유: {a.cancelRequest.reason}</span>}
                        </div>
                      </div>
                      <div className="app-right">
                        <span className="badge badge-amber">관리자 확인 중</span>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          )}

          {tab === "info" && (
            <div className="section">
              <h2 style={{ marginBottom: 19 }}>내 정보</h2>
              <InfoForm me={info} onSaved={(m, msg) => { setInfo(m); showToast(msg); }} onWithdraw={() => setModal({ kind: "withdraw" })} />
            </div>
          )}
        </div>
      </div>

      {writing?.orderId && (
        <ReviewModal
          orderId={writing.orderId}
          title={writing.title}
          onClose={() => setWriting(null)}
          onDone={(got) => {
            setReviewedIds((l) => [...l, writing.orderId!]);
            setPoints((p) => p + got);
            setWriting(null);
            showToast(got ? `구매평을 남겼어요 · 적립금 ${won(got)} 적립` : "구매평을 남겼어요");
          }}
        />
      )}
      {modal && (
        <div className="modal-bg" onClick={(e) => e.target === e.currentTarget && setModal(null)}>
          <div className="modal-box" role="dialog" aria-modal="true">
            {modal.kind === "receipt" && (
              <>
                <h3>영수증</h3>
                <dl className="receipt-dl">
                  <div><dt>결제일</dt><dd>{modal.p.date}</dd></div>
                  <div><dt>상품명</dt><dd>{modal.p.item}</dd></div>
                  <div><dt>결제수단</dt><dd>{modal.p.method}</dd></div>
                  <div><dt>결제 금액</dt><dd>{won(modal.p.amount)}</dd></div>
                  {(modal.p.status === "환불완료" || modal.p.status === "부분환불") && <div><dt>환불 상태</dt><dd>{modal.p.status}</dd></div>}
                </dl>
                <p className="receipt-tax">{taxNote(modal.p.amount, modal.p.taxType)}</p>
                {(modal.p.status === "결제완료" || modal.p.status === "부분환불") && (
                  <p className="receipt-invoice">
                    {modal.p.invoice?.state === "발행"
                      ? `세금계산서 발행 완료 · ${modal.p.invoice.email}`
                      : modal.p.invoice?.state === "신청"
                        ? `세금계산서 신청됨 · ${modal.p.invoice.email}로 발행돼요`
                        : "사업자이신가요? 세금계산서를 신청할 수 있어요."}
                  </p>
                )}
                <div className="modal-actions">
                  {(modal.p.status === "결제완료" || modal.p.status === "부분환불") && modal.p.invoice?.state !== "발행" && (
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setInvoice({ p: modal.p, bizNo: "", bizName: "", ceo: "", email: modal.p.invoice?.email ?? me.email ?? "", error: "", sending: false })}
                    >
                      {modal.p.invoice?.state === "신청" ? "신청 정보 수정" : "세금계산서 신청"}
                    </button>
                  )}
                  {modal.p.receiptUrl && <a className="btn btn-mint" href={modal.p.receiptUrl} target="_blank" rel="noreferrer">카드·현금 영수증 보기 ↗</a>}
                  <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>닫기</button>
                </div>
              </>
            )}
            {modal.kind === "invoice" && (
              <>
                <h3>세금계산서 신청</h3>
                <p>{modal.f.p.item} · {won(modal.f.p.amount)}<br />본사 확인 후 익월 10일까지 이메일로 발행돼요.</p>
                <div className="field"><label htmlFor="iv-bizno">사업자등록번호</label><input id="iv-bizno" type="text" inputMode="numeric" placeholder="123-45-67890" value={modal.f.bizNo} onChange={(e) => setInvoice({ ...modal.f, bizNo: bizNoFormat(e.target.value), error: "" })} /></div>
                <div className="field"><label htmlFor="iv-name">상호</label><input id="iv-name" type="text" placeholder="예) 비주얼헤어" value={modal.f.bizName} onChange={(e) => setInvoice({ ...modal.f, bizName: e.target.value, error: "" })} /></div>
                <div className="field"><label htmlFor="iv-ceo">대표자명</label><input id="iv-ceo" type="text" value={modal.f.ceo} onChange={(e) => setInvoice({ ...modal.f, ceo: e.target.value, error: "" })} /></div>
                <div className="field"><label htmlFor="iv-email">받을 이메일</label><input id="iv-email" type="email" value={modal.f.email} onChange={(e) => setInvoice({ ...modal.f, email: e.target.value, error: "" })} /></div>
                {modal.f.error && <p className="form-err">{modal.f.error}</p>}
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setModal({ kind: "receipt", p: modal.f.p })}>이전</button>
                  <button type="button" className="btn btn-mint" disabled={modal.f.sending} onClick={() => requestInvoice(modal.f)}>{modal.f.sending ? "신청 중…" : "신청하기"}</button>
                </div>
              </>
            )}
            {modal.kind === "claim" && (
              <>
                <h3>{modal.list.length}건 취소·환불을 신청할까요?</h3>
                <p>
                  신청해도 바로 취소되지 않아요. 관리자가 확인하고 승인하면 환불 규정에 따라 환불돼요.
                  {modal.list.some((a) => a.status === "입금 대기" || a.price === 0) && " 입금 전·무료 신청은 바로 취소돼요."}
                </p>
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>닫기</button>
                  <button type="button" className="btn btn-danger" onClick={() => submitClaim(modal.list)}>신청하기</button>
                </div>
              </>
            )}
            {modal.kind === "withdraw" && (
              <>
                <h3>회원 탈퇴는 카카오채널로 요청해주세요</h3>
                <p>탈퇴하면 수강 이력과 수강권한이 모두 삭제되며 복구할 수 없어요. 진행 중인 수강이 있으면 먼저 정리가 필요해요.</p>
                <div className="modal-actions">
                  <button type="button" className="btn btn-mint" onClick={() => setModal(null)}>확인</button>
                </div>
              </>
            )}
            {modal.kind === "logout" && (
              <>
                <h3>로그아웃할까요?</h3>
                <p>다음에 들어올 때 다시 카카오로 로그인하면 돼요.</p>
                <div className="modal-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>취소</button>
                  <form action="/auth/logout?next=/" method="post" onSubmit={() => logout()}><button type="submit" className="btn btn-mint">로그아웃</button></form>
                </div>
              </>
            )}
          </div>
        </div>
      )}
      {toast}
    </>
  );
}
