"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import { dayLabel, ddayLabel, today, won } from "@/lib/format";
import { mmdd, saleState as periodSale } from "@/lib/pricing";
import { CATEGORY_LABELS, computeStatus, stepLabel } from "@/lib/status";
import type { AcademyClass, ClassStatus } from "@/lib/types";

const STATUS_FILTERS = ["all", "모집중", "마감임박", "마감", "개설대기", "개설예정", "온라인상시", "품절", "종료"] as const;
const STATUS_LABELS: Record<string, string> = { 온라인상시: "온라인 상시", 개설예정: "개설 예정", 개설대기: "개설 대기" };
const CAT_FILTERS = ["all", "정석", "특강", "세미나", "경영", "온라인"] as const;
const FIELD_FILTERS = ["all", "모발과학", "컬러", "펌·매직", "커트", "경영·마케팅"] as const;
/* 판매 상태 — saleStatus(숨김·품절)와 draft(임시저장)로만 계산 */
const SALE_FILTERS = ["all", "판매중", "숨김", "품절", "임시저장"] as const;
const SORTS = [
  ["site", "사이트 노출순"],
  ["new", "최근 등록순"],
  ["date", "개강 빠른순"],
  ["name", "이름순"],
] as const;
type Kind = "all" | "offline" | "online";

function saleState(c: AcademyClass): string {
  if (c.draft) return "임시저장";
  if (c.saleStatus === "hidden") return "숨김";
  if (c.saleStatus === "soldout") return "품절";
  return "판매중";
}

/** 목록 한 줄 아래 회색 글씨 — 분류 · 분야 · 운영 방식 · 가격 */
function typeLabel(c: AcademyClass): string {
  if (c.type === "online") return c.months ? `${c.months}개월 시청` : "온라인";
  if (c.type === "waitlist") return "개설 대기";
  if (c.type === "upcoming") return "개설 예정";
  if (c.type === "seminar") return "정원제";
  return "기수제";
}

/** 2026-12-04 → 26.12.04 */
const shortDate = (d: string) => d.slice(2).replace(/-/g, ".");
/** 최근 7일 결제 건수 추이 (샘플) — 백엔드: GET /api/admin/stats/daily */
/* 최근 7일 결제 건수 — 결제 집계 API 연결 전까지 0 (11.17: 예시 숫자 제거) */
const SPARK_7D = [0, 0, 0, 0, 0, 0, 0];

function computeRevenue(classes: AcademyClass[]) {
  let total = 0;
  let paidCount = 0;
  const catMap: Record<string, number> = {};
  for (const c of classes) {
    if (c.type === "waitlist" || c.type === "upcoming") continue; // 개설 대기·예정은 아직 결제 전
    const amt = (c.price ?? 0) * (c.applied ?? 0);
    total += amt;
    paidCount += c.applied ?? 0;
    catMap[c.cat] = (catMap[c.cat] ?? 0) + amt;
  }
  return { total, paidCount, catMap };
}

export default function Dashboard({ initial }: { initial: AcademyClass[] }) {
  const [classes, setClasses] = useState<AcademyClass[]>(() => initial.map((c) => ({ ...c })));
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<string>("all");
  const [fieldFilter, setFieldFilter] = useState<string>("all");
  const [saleFilter, setSaleFilter] = useState<string>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [sort, setSort] = useState<string>("site");
  const [search, setSearch] = useState("");
  const [menuOpen, setMenuOpen] = useState<number | null>(null);
  const [editingDate, setEditingDate] = useState<number | null>(null);
  const [confirmEnd, setConfirmEnd] = useState<AcademyClass | null>(null);
  const { toast, showToast } = useToast();

  const rows = useMemo(() => classes.map((c) => ({ ...c, status: computeStatus(c) as ClassStatus })), [classes]);
  /* 화면에 먼저 반영하고 서버에 저장 — 실패하면 원래 값으로 되돌린다 */
  const update = (id: number, patch: Pick<Partial<AcademyClass>, "capacity" | "date" | "manualEnd">) => {
    const before = classes.find((c) => c.id === id);
    setClasses((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    fetch(`/api/admin/classes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) })
      .then(async (res) => {
        if (res.ok) return;
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error ?? "저장하지 못했어요");
      })
      .catch((e: Error) => {
        if (before) setClasses((cs) => cs.map((c) => (c.id === id ? before : c)));
        showToast(`${e.message} · 원래 값으로 되돌렸어요`);
      });
  };

  const { total, paidCount, catMap } = computeRevenue(classes);
  const avg = paidCount ? Math.round(total / paidCount) : 0;
  /* 전월 매출은 집계 API 연결 전까지 없음 → 전월 대비 표시는 숨김 (11.17: 샘플 비교값 제거) */
  const prevMonth: number = 0;
  const deltaPct = prevMonth ? Math.round(((total - prevMonth) / prevMonth) * 100) : 0;
  const maxSpark = Math.max(1, ...SPARK_7D);
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
  const maxCat = catEntries[0]?.[1] || 1;
  const t = today();
  const periodLabel = `${t.getFullYear()}.${String(t.getMonth() + 1).padStart(2, "0")}.01 ~ ${String(t.getMonth() + 1).padStart(2, "0")}.${String(t.getDate()).padStart(2, "0")}`;

  const count = (s: ClassStatus) => rows.filter((r) => r.status === s).length;
  const isOnline = (c: AcademyClass) => c.type === "online";
  const nOnline = rows.filter(isOnline).length;
  const visible = rows
    .filter(
      (c) =>
        (kind === "all" || (kind === "online") === isOnline(c)) &&
        (statusFilter === "all" || c.status === statusFilter) &&
        (catFilter === "all" || c.cat === catFilter) &&
        (fieldFilter === "all" || c.field === fieldFilter) &&
        (saleFilter === "all" || saleState(c) === saleFilter) &&
        (!search || c.name.includes(search)),
    )
    .sort((a, b) => {
      if (sort === "new") return b.id - a.id;
      if (sort === "name") return a.name.localeCompare(b.name, "ko");
      if (sort === "date") return (a.date ?? "9999") < (b.date ?? "9999") ? -1 : (a.date ?? "9999") > (b.date ?? "9999") ? 1 : 0;
      return 0; // 사이트 노출순 = 서버가 준 순서(sort_order)
    });
  /* 오프라인·온라인 보기 스위치 — 하나만 켤 수 있고, 둘 다 꺼 두면 전체 */
  const toggleKind = (k: Exclude<Kind, "all">) => setKind((cur) => (cur === k ? "all" : k));

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <h1>클래스 관리</h1>
          <p>정원과 개강일만 입력하면 상태 배지는 자동으로 계산돼요.</p>
        </div>
        <Link className="btn btn-mint" href={ROUTES.adminNewClass}>+ 새 클래스 등록</Link>
      </div>

      <p className="section-label" id="sales">매출 현황</p>
      <Link className="revenue-hero" href={ROUTES.adminPayments}>
        <div>
          <p className="rh-label">이번 달 누적 매출 (결제 완료 기준) <span className="rh-goto">결제 내역·환불 처리 보기 ›</span></p>
          <div className="rh-amt-row">
            <p className="rh-amt">{won(total)}</p>
            {prevMonth > 0 && <span className={`rh-delta ${deltaPct >= 0 ? "up" : "down"}`}>{deltaPct >= 0 ? "▲" : "▼"} 전월 대비 {Math.abs(deltaPct)}%</span>}
          </div>
          <p className="rh-period">{periodLabel} 기준 · 개설 대기(미결제) 신청자는 제외돼요</p>
        </div>
        <div className="spark-wrap">
          <p className="spark-label">최근 7일 결제 건수</p>
          <div className="spark">
            {SPARK_7D.map((v, i) => (
              <div key={i} className={`sbar${i === SPARK_7D.length - 1 ? " today" : ""}`} style={{ height: v ? Math.max(8, Math.round((v / maxSpark) * 52)) : 4 }} title={`${v}건`} />
            ))}
          </div>
        </div>
      </Link>

      <div className="revenue-stats">
        <div className="sitem mint"><p className="sn">{won(total)}</p><p className="sl">총 결제 금액</p></div>
        <div className="sitem"><p className="sn">{paidCount}건</p><p className="sl">결제 건수</p></div>
        <div className="sitem"><p className="sn">{won(avg)}</p><p className="sl">평균 결제 금액</p></div>
        <div className="sitem"><p className="sn">0건</p><p className="sl">환불·취소</p></div>
      </div>

      <div className="cat-revenue">
        <h3>분류별 매출</h3>
        {total === 0 && <p className="cr-empty">아직 결제 내역이 없어요. 클래스 신청과 결제가 쌓이면 분류별로 보여요.</p>}
        {total > 0 && catEntries.filter(([, amt]) => amt > 0).map(([cat, amt]) => (
          <div key={cat} className="cr-row">
            <span className="cr-label">{CATEGORY_LABELS[cat] ?? cat}</span>
            <div className="cr-track"><div className="cr-fill" style={{ width: `${Math.round((amt / maxCat) * 100)}%` }} /></div>
            <span className="cr-amt">{won(amt)}</span>
          </div>
        ))}
      </div>

      <p className="section-label" id="classes">강의 목록</p>
      <div className="summary">
        <div className="sitem"><p className="sn">{rows.length}</p><p className="sl">전체 강의</p></div>
        <div className="sitem mint"><p className="sn">{count("모집중")}</p><p className="sl">모집중</p></div>
        <div className="sitem warn"><p className="sn">{count("마감임박")}</p><p className="sl">마감임박</p></div>
        <div className="sitem danger"><p className="sn">{count("마감")}</p><p className="sl">마감</p></div>
        <div className="sitem"><p className="sn">{count("개설대기")}</p><p className="sl">개설 대기중</p></div>
      </div>

      <div className="filters">
        <div className="frow">
          <span className="flabel">상태</span>
          {STATUS_FILTERS.map((s) => (
            <button key={s} type="button" className={`fchip${statusFilter === s ? " on" : ""}`} onClick={() => setStatusFilter(s)}>
              {s === "all" ? "전체" : (STATUS_LABELS[s] ?? s)}
            </button>
          ))}
        </div>
        <div className="frow">
          <span className="flabel">분류</span>
          {CAT_FILTERS.map((c) => (
            <button key={c} type="button" className={`fchip${catFilter === c ? " on" : ""}`} onClick={() => setCatFilter(c)}>
              {c === "all" ? "전체" : CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
        <div className="frow">
          <span className="flabel">분야</span>
          {FIELD_FILTERS.map((f) => (
            <button key={f} type="button" className={`fchip${fieldFilter === f ? " on" : ""}`} onClick={() => setFieldFilter(f)}>
              {f === "all" ? "전체" : f}
            </button>
          ))}
          <select className="sort-sel" aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <div className="frow">
          <span className="flabel">판매</span>
          {SALE_FILTERS.map((s) => (
            <button key={s} type="button" className={`fchip${saleFilter === s ? " on" : ""}`} onClick={() => setSaleFilter(s)}>
              {s === "all" ? "전체" : s}
            </button>
          ))}
          <input className="search" placeholder="강의 이름 검색" aria-label="강의 검색" value={search} onChange={(e) => setSearch(e.target.value.trim())} />
        </div>
      </div>

      <div className="kind-sw">
        <span className="ks-lb">보기</span>
        {([["offline", "오프라인", rows.length - nOnline], ["online", "온라인", nOnline]] as const).map(([k, label, n]) => (
          <button key={k} type="button" role="switch" aria-checked={kind === k} className={`ks${kind === k ? " on" : ""}`} onClick={() => toggleKind(k)}>
            <i className="kn" aria-hidden /><span>{label}</span><b>{n}</b>
          </button>
        ))}
        <span className="ks-tip">켜면 그 목록만 보여요 · 꺼 두면 전체</span>
      </div>

      <div className="ctable">
        {rows.length === 0 ? (
          <div className="empty-classes">
            <p className="ec-t">아직 등록된 강의가 없어요</p>
            <p className="ec-s">첫 강의를 등록하면 모집 현황과 신청 인원이 여기에 나타나요.</p>
            <Link className="btn btn-mint" href={ROUTES.adminNewClass}>+ 새 클래스 등록</Link>
          </div>
        ) : visible.length === 0 ? (
          <div className="empty-grid">조건에 맞는 강의가 없어요</div>
        ) : (
          <div className="lhead" aria-hidden>
            <span>번호</span><span>썸네일</span><span>강의</span><span>일정</span><span>신청 / 정원</span><span>상태</span><span />
          </div>
        )}
        {visible.map((c) => {
          const isPast = c.status === "종료";
          const dated = (c.type === "offline" || c.type === "seminar") && c.date;
          const hasCap = dated && c.capacity != null && c.applied != null;
          const sale = saleState(c);
          const thumb = c.images?.thumb;
          const sub = [CATEGORY_LABELS[c.cat] ?? c.cat, c.field, typeLabel(c), c.price == null ? "가격 미정" : c.price === 0 ? "무료" : won(c.price)].join(" · ");
          const place = c.type === "offline" || c.type === "seminar" ? [dayLabel(c.day), c.time ?? "-", c.place ?? "장소 미정"].join(" · ") : null;
          /* 기간 할인: 예정 · 적용 중 · 종료(정가로 판매 중) */
          const period = periodSale(c);

          let capCell: React.ReactNode = "-";
          if (hasCap) {
            const tone = c.status === "마감" ? "full" : c.status === "마감임박" ? "warn" : "";
            capCell = (
              <>
                <span>신청 <b>{c.applied}</b> / {c.capacity}명</span>
                {!isPast && <span className="cap-bar"><i className={tone} style={{ width: `${Math.min(100, Math.round((c.applied! / c.capacity!) * 100))}%` }} /></span>}
              </>
            );
          } else if (c.type === "waitlist") capCell = <span>알림 신청 <b>{c.applied ?? 0}</b>명</span>;
          else if (c.type === "online") capCell = <span><b>{c.applied ?? 0}</b>명 수강</span>;

          return (
            <div key={c.id} className={`lrow${isPast || sale !== "판매중" ? " dim" : ""}${menuOpen === c.id ? " open" : ""}`}>
              <span className="lc-no">{c.id}</span>
              <Link className="lc-th" href={ROUTES.adminEditClass(c.id)} aria-label={`${c.name} 수정`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- 관리자가 올린 스토리지 주소를 그대로 보여줌 */}
                {thumb ? <img src={thumb} alt="" /> : <i>사진<br />없음</i>}
              </Link>
              <div className="lc-nm">
                <Link className="nm" href={ROUTES.adminEditClass(c.id)} title="눌러서 수정">{c.name}</Link>
                <p className="sub">{sub}</p>
                {period && (
                  <p className={`sale-tag ${period}`}>
                    기간 할인 {won(c.sale!.price)} ·{" "}
                    {period === "on" ? `적용 중 ~${mmdd(c.sale!.until)}` : period === "pre" ? `예정 ${mmdd(c.sale!.from!)}~${mmdd(c.sale!.until)}` : `종료 ${mmdd(c.sale!.until)} · 정가 판매 중`}
                  </p>
                )}
                {place && <p className="sub">{place}{c.step != null && ` · ${stepLabel(c.step)}`}</p>}
              </div>
              <div className="lc-when">
                {dated ? (
                  editingDate === c.id ? (
                    <input
                      type="date"
                      autoFocus
                      aria-label="개강일"
                      defaultValue={c.date!}
                      onChange={(e) => {
                        if (!e.target.value) return;
                        update(c.id, { date: e.target.value });
                        showToast("개강일을 변경했어요 · 상태가 자동으로 갱신돼요");
                      }}
                      onBlur={() => setEditingDate(null)}
                    />
                  ) : (
                    <button type="button" className="editable" title="클릭해서 개강일 수정" onClick={() => setEditingDate(c.id)}>
                      {shortDate(c.date!)}{!isPast && <small>{ddayLabel(c.date!)}</small>}
                    </button>
                  )
                ) : c.type === "online" ? "상시 수강" : "일정 미정"}
              </div>
              <div className="lc-cap">{capCell}</div>
              <div className="lc-st">
                <span className={`status s-${c.status}`}>{STATUS_LABELS[c.status] ?? c.status}</span>
                {sale !== "판매중" && <span className={`sale-tag${sale === "품절" ? " red" : ""}`}>{sale === "임시저장" ? "임시저장 · 비공개" : sale}</span>}
                {isPast && <span className="sale-tag">{c.manualEnd ? "수동 종료" : "자동 종료"}</span>}
              </div>
              <div className="lc-act">
                <Link className="ca-btn" href={ROUTES.adminEditClass(c.id)}>수정</Link>
                <button type="button" className="ca-btn more" aria-label="더보기" aria-expanded={menuOpen === c.id} onClick={() => setMenuOpen((m) => (m === c.id ? null : c.id))}>⋯</button>
              </div>
              {menuOpen === c.id && (
                <div className="lmenu">
                  {hasCap && !isPast && (
                    <div className="stepper">
                      <span className="slabel">정원 조정</span>
                      <button type="button" aria-label="정원 줄이기" onClick={() => { const v = Math.max(c.applied!, c.capacity! - 1); update(c.id, { capacity: v }); showToast(`정원을 ${v}명으로 변경했어요`); }}>−</button>
                      <b>{c.capacity}</b>
                      <button type="button" aria-label="정원 늘리기" onClick={() => { const v = c.capacity! + 1; update(c.id, { capacity: v }); showToast(`정원을 ${v}명으로 변경했어요`); }}>+</button>
                    </div>
                  )}
                  <Link className="lm-b" href={ROUTES.adminClassContent(c.id)}>콘텐츠 관리</Link>
                  <Link className="lm-b" href={`/admin/classes/${c.id}/applicants`}>신청자</Link>
                  {c.type === "online" && <Link className="lm-b" href={`/admin/classes/${c.id}/students`}>수강생</Link>}
                  {c.type === "online" && <Link className="lm-b" href={`/admin/classes/${c.id}/videos`}>강의 영상</Link>}
                  <Link className="lm-b" href={ROUTES.classDetail(c.slug)} target="_blank">미리보기 ↗</Link>
                  {c.manualEnd && isPast && (
                    <button type="button" className="lm-b mint" onClick={() => { update(c.id, { manualEnd: false }); showToast("종료를 취소했어요 · 다시 노출돼요"); }}>
                      종료 취소
                    </button>
                  )}
                  {!isPast && dated && (
                    <button type="button" className="lm-b dg" onClick={() => setConfirmEnd(c)}>지금 바로 종료하기</button>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="ctable-hint">‘지금 바로 종료하기’를 누르면 사이트 목록에서 바로 빠지고, 관리자에는 계속 남아요. 개강일은 날짜를 눌러 바로 고칠 수 있어요.</p>

      {confirmEnd && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setConfirmEnd(null)}>
          <div className="modal" role="dialog" aria-modal="true">
            <h3>&ldquo;{confirmEnd.name}&rdquo;를 지금 바로 종료할까요?</h3>
            <p className="m-body">사이트 목록에서 즉시 빠지고, 관리자에는 계속 남아요. 종료 후에도 &lsquo;종료 취소&rsquo;로 되돌릴 수 있어요.</p>
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setConfirmEnd(null)}>취소</button>
              <button type="button" className="btn btn-mint" style={{ background: "var(--red)" }} onClick={() => { update(confirmEnd.id, { manualEnd: true }); setConfirmEnd(null); showToast("지금 바로 종료 처리했어요"); }}>
                종료하기
              </button>
            </div>
          </div>
        </div>
      )}
      {toast}
    </div>
  );
}
