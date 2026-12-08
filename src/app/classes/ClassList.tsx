"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import ClassThumb from "@/components/site/ClassThumb";
import GrowthRoadmap, { type RoadmapColumn } from "@/components/site/GrowthRoadmap";
import { ROUTES } from "@/data/site";
import { ddayLabel } from "@/lib/format";
import { sessionsSuffix } from "@/lib/sessions";
import { optionLine } from "@/lib/pricing";
import { badgeClass, computeStatus, STEP_NAMES } from "@/lib/status";
import type { AcademyClass, ClassStatus } from "@/lib/types";

/*
 * 12.08 클래스 목록 개편 — 맨 위 "클래스" 줄(4개 버튼) + 보기 버튼(레벨별로 보기 · 클래스 전체 보기)만 남기고 필터 줄은 삭제.
 * 버튼은 처음엔 아무것도 안 눌린 상태(전체), 누르면 그 종류만, 같은 버튼을 다시 누르면 전체로.
 * 연결 기준 (기존 분류 cat · 분야 field):
 *   디자이너 레벨 강의 = 분류 '정석'
 *   원데이클래스      = 분류 '특강'·'세미나'·'경영' 중 오프라인 강의 (분야 '모발과학' 제외)
 *   모발과학          = 분야 '모발과학' (정석·온라인 제외)
 *   온라인강의        = 온라인 강의 (분류 '온라인' 또는 강의 형태가 온라인)
 * 품절·종료 강의는 고객 화면에 보이지 않는다.
 * ?cat=온라인 (메뉴 "온라인 강의") 은 로드맵·보기 버튼 없이 온라인 강의 카드만 보여준다.
 */
type Row = AcademyClass & { status: ClassStatus };

const isOnline = (c: AcademyClass) => c.type === "online" || c.cat === "온라인";
const GROUPS: { key: string; label: string; test: (c: Row) => boolean }[] = [
  { key: "level", label: "디자이너 레벨 강의", test: (c) => c.cat === "정석" },
  { key: "oneday", label: "원데이클래스", test: (c) => !isOnline(c) && ["특강", "세미나", "경영"].includes(c.cat) && c.field !== "모발과학" },
  { key: "science", label: "모발과학", test: (c) => !isOnline(c) && c.cat !== "정석" && c.field === "모발과학" },
  { key: "online", label: "온라인강의", test: (c) => isOnline(c) },
];
/** 예전 주소(?cat=정석 등) → 버튼 */
const CAT_TO_GROUP: Record<string, string> = { 정석: "level", 특강: "oneday", 세미나: "oneday", 경영: "oneday" };
/** 오프라인 강의 카드의 장소 한 줄 (날짜·시간은 상세페이지에서만) */
const OFFLINE_PLACE = "서울 강남구 언주로 622 비주얼아카데미";

function metaLine(c: Row) {
  if (c.type === "online") return "상시";
  if (c.type === "waitlist") return `일정 미정 · ${c.place}`;
  if (!c.date) return `${optionLine(c) ?? "일정 미정"} · ${c.place}`;
  return `${c.date} (${ddayLabel(c.date)})${sessionsSuffix(c)} · ${c.place}`;
}

/* 12.07: 목록 카드 버튼은 모두 '커리큘럼 보기' → 클래스 상세. 신청·알림·마감 안내는 상세에서 한다.
   신청할 수 없는 강의(종료·마감·품절)와 개설 전 강의는 보조(연회색) 버튼 */
const CARD_CTA = "커리큘럼 보기";
function ClassButton({ c, small }: { c: Row; small?: boolean }) {
  const closed = c.status === "종료" || c.status === "마감" || c.status === "품절";
  const ghost = closed || c.type === "waitlist" || c.type === "upcoming";
  const cls = `btn ${ghost ? "btn-ghost" : "btn-mint"}${small ? " btn-sm" : ""}`;
  return (
    <Link className={cls} href={ROUTES.classDetail(c.slug)}>
      {CARD_CTA}
    </Link>
  );
}

function OrderCard({ c, flash }: { c: Row; flash: boolean }) {
  const upcoming = c.type === "upcoming";
  return (
    <div className={`order-card ${upcoming ? "muted" : "active"}${flash ? " flash" : ""}`} id={`level-${c.level}`}>
      <div className={`order-node s${c.level}`}>{c.level}</div>
      <div className="headrow">
        <ClassThumb c={c} />
        <div className="ht">
          <p className="ostep">STEP {c.level} · {STEP_NAMES[(c.level ?? 1) - 1]}</p>
          <h3><Link className="card-link" href={ROUTES.classDetail(c.slug)}>{c.name}</Link></h3>
        </div>
      </div>
      {upcoming ? (
        <>
          <span className="badge badge-line">개설 예정</span>
          <p className="ometa">일정이 정해지면 가장 먼저 알려드려요</p>
        </>
      ) : (
        <>
          <span className={`badge ${badgeClass(c.status)}`}>{c.status}</span>
          <p className="ometa">
            {c.date ? (
              <>
                {c.date} ({ddayLabel(c.date)}){sessionsSuffix(c)}<span className="sep">·</span>{c.place}
              </>
            ) : (
              optionLine(c) ?? c.place
            )}
          </p>
        </>
      )}
      <ClassButton c={c} />
    </div>
  );
}

function LinkedCard({ c }: { c: Row }) {
  const ended = c.status === "종료";
  return (
    <div className={`linked-card${ended ? " past" : ""}`} data-cat={c.cat}>
      <div className="linkrow">
        <ClassThumb c={c} />
        <div className="lr-txt">
          <span className={`badge ${ended ? "badge-ended" : "badge-line"}`}>{ended ? "종료" : c.cat}</span>
          <h4><Link className="card-link" href={ROUTES.classDetail(c.slug)}>{c.name}</Link></h4>
        </div>
      </div>
      <p className="lc-meta">{metaLine(c)}</p>
      <ClassButton c={c} />
    </div>
  );
}

/** 목록 카드 (12.08) — 왼쪽 위 오프라인/온라인 강의 배지 · 오른쪽 위 모집 상태(오프라인만) · 이름 · 한 줄 · STEP 라벨 */
function RowCard({ c, stepOn }: { c: Row; stepOn: boolean }) {
  const online = isOnline(c);
  return (
    <div className="row-card">
      <div className="rctop">
        <span className="badge badge-line">{online ? "온라인 강의" : "오프라인 강의"}</span>
        {!online && <span className={`badge ${badgeClass(c.status)}`}>{c.status === "개설대기" ? "개설 대기" : c.status}</span>}
      </div>
      <div className="headrow">
        <ClassThumb c={c} />
        <div className="ht">
          <h3><Link className="card-link" href={ROUTES.classDetail(c.slug)}>{c.name}</Link></h3>
        </div>
      </div>
      <p className="meta">{online ? (c.months ? `상시 · 수강 기간 ${c.months}개월` : "상시") : OFFLINE_PLACE}</p>
      <div className="tags">
        {/* STEP 라벨은 그 페이지의 로드맵 스위치를 따라간다 — 꺼져 있으면 hidden (디자인 모드 미리보기에서는 흐리게) */}
        {c.step && <span className={`step-chip s${c.step}`} data-dm-step="" hidden={!stepOn}>STEP {c.step} · {STEP_NAMES[c.step - 1]}</span>}
        {c.cert && <span className="tagchip">수료증 발급</span>}
        {c.noob && <span className="tagchip">비전공자 가능</span>}
      </div>
      <ClassButton c={c} />
    </div>
  );
}

export default function ClassList({ classes, roadOn, onlineOnly }: {
  classes: AcademyClass[];
  /** 이 페이지의 "4단계 로드맵" 스위치 (디자인 모드) — 꺼져 있으면 로드맵·STEP 라벨을 hidden 으로 */
  roadOn: boolean;
  /** 메뉴 "온라인 강의" (?cat=온라인) — 온라인 강의 카드만 */
  onlineOnly: boolean;
}) {
  const params = useSearchParams();
  const catParam = params.get("cat");
  const initialGroup = catParam ? (CAT_TO_GROUP[catParam] ?? null) : null;

  const [group, setGroup] = useState<string | null>(initialGroup);
  const [q, setQ] = useState("");
  const [view, setView] = useState<"level" | "all">(initialGroup && initialGroup !== "level" ? "all" : "level");
  const [flashLevel, setFlashLevel] = useState<number | null>(null);

  /* 같은 페이지에서 ?cat= 만 바뀌는 경우 — 렌더 중 상태 조정 */
  const [prevCat, setPrevCat] = useState(catParam);
  if (prevCat !== catParam) {
    setPrevCat(catParam);
    setGroup(initialGroup);
    setView(initialGroup && initialGroup !== "level" ? "all" : "level");
  }

  /* 품절·종료 강의는 고객 화면에서 뺀다 */
  const rows: Row[] = useMemo(
    () => classes.map((c) => ({ ...c, status: computeStatus(c) })).filter((c) => c.status !== "품절" && c.status !== "종료"),
    [classes],
  );
  const g = GROUPS.find((x) => x.key === group);
  const match = (c: Row) => (!g || g.test(c)) && (!q || c.name.toLowerCase().includes(q.toLowerCase()));
  const toggleGroup = (k: string) => {
    const next = group === k ? null : k;
    setGroup(next);
    // 레벨이 없는 종류(원데이·모발과학·온라인)는 레벨별 보기에 카드가 없으니 전체 보기로
    if (next && next !== "level") setView("all");
  };

  const orderClasses = rows.filter((c) => c.cat === "정석").sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
  const rowClasses = rows.filter((c) => c.cat !== "정석");

  /* 레벨별로 보기 (12.08 보류 — 화면은 그대로) */
  const orderCols = orderClasses.map((oc) => ({
    oc,
    showOrder: match(oc),
    linked: rowClasses.filter((r) => r.step === oc.level && match(r)),
  }));
  const orderCount = orderCols.reduce((n, col) => n + (col.showOrder ? 1 : 0) + col.linked.length, 0);

  /* 클래스 전체 보기 — 분류로 나누지 않고 한 번에 */
  const allItems = onlineOnly ? rows.filter(isOnline) : rows.filter(match);
  const count = onlineOnly || view === "all" ? allItems.length : orderCount;
  const reset = () => { setGroup(null); setQ(""); };

  const scrollToLevel = (level: number) => {
    setView("level");
    requestAnimationFrame(() => {
      document.getElementById(`level-${level}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
      setFlashLevel(level);
      setTimeout(() => setFlashLevel(null), 1200);
    });
  };

  const roadmapColumns: RoadmapColumn[] = orderClasses.map((oc, i) => {
    const statusCls = oc.status === "모집중" ? "st-mint" : oc.status === "마감임박" ? "st-amber" : "st-line";
    const statusText = oc.status === "개설예정" ? "개설 예정" : oc.status;
    const linked = rowClasses.filter((r) => r.step === oc.level);
    // 정해지지 않은 요일·주차는 빼고 보여준다
    const meta = [
      oc.day && oc.type !== "upcoming" ? `${oc.day}요일반` : null,
      oc.weeks ? `${oc.weeks}주` : null,
      i === 0 ? (oc.type === "upcoming" ? "개설 예정" : oc.place) : `레벨${i} 수료 필요`,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      title: STEP_NAMES[i],
      name: `레벨 ${oc.level}`,
      status: { text: statusText, cls: statusCls },
      extraChips: linked.map((r) => ({ label: isOnline(r) ? `${r.name} (온라인)` : r.name, cls: `s${oc.level}` })),
      card: {
        name: `STEP ${oc.level} · ${STEP_NAMES[i]} — ${oc.name}`,
        meta,
        cta: "목록에서 보기",
        onClick: () => scrollToLevel(oc.level!),
      },
    };
  });

  return (
    <>
      <section className="list-head">
        <div className="wrap">
          {onlineOnly ? (
            <>
              <h1>온라인 강의</h1>
              <p>원하는 시간에, 어디서든 들을 수 있는 영상 강의예요.</p>
            </>
          ) : (
            <>
              <h1>클래스</h1>
              <p>지금 열려 있는 클래스와 곧 시작하는 클래스를 한눈에 확인하세요.</p>
              <form className="searchrow" onSubmit={(e) => e.preventDefault()}>
                <input type="text" placeholder="클래스명으로 검색" value={q} onChange={(e) => setQ(e.target.value)} />
                <button type="submit" className="btn btn-mint">검색</button>
              </form>
            </>
          )}
        </div>
      </section>

      {/* 4단계 로드맵 — 디자인 모드 스위치(기본 꺼짐). 꺼져 있으면 hidden: 고객 화면에는 안 보이고 미리보기에서는 흐리게 */}
      <section id="diagnosis" className="roadmap-section" data-dm="road" hidden={!roadOn}>
        <div className="wrap">
          <GrowthRoadmap
            columns={roadmapColumns}
            description="레벨·특강·온라인강의가 어느 단계에 속하는지 그래프에서 바로 확인하세요. 색이 짙을수록 상위 단계예요."
          />
        </div>
      </section>

      {!onlineOnly && (
        <section className="filterbar">
          <div className="wrap">
            <div className="frow">
              <span className="flabel">클래스</span>
              {GROUPS.map((t) => (
                <button key={t.key} type="button" className={`tab${group === t.key ? " on" : ""}`} aria-pressed={group === t.key} onClick={() => toggleGroup(t.key)}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <section>
        <div className="wrap">
          {!onlineOnly && (
            <div className="viewtoggle">
              <button type="button" className={`vtab${view === "level" ? " active" : ""}`} onClick={() => setView("level")}>레벨별로 보기</button>
              <button type="button" className={`vtab${view === "all" ? " active" : ""}`} onClick={() => setView("all")}>클래스 전체 보기</button>
            </div>
          )}
          <div className="resultmeta">
            총 <b>{count}</b>개 {onlineOnly ? "온라인 강의" : "클래스"}
          </div>

          {!onlineOnly && view === "level" && orderCount > 0 && (
            <div className="order-section">
              <div className="order-head">
                <div>
                  <h2>디자이너의 정석 — 레벨 1부터 4까지</h2>
                  <p>레벨 순서대로 이어지는 정규 커리큘럼이에요. 지금 열려 있는 레벨부터 신청할 수 있어요.</p>
                </div>
                <Link href={ROUTES.classDetail("level-1")}>전체 커리큘럼 소개 보기 ›</Link>
              </div>
              <div className="order-track">
                <div className="order-line" />
                <div className="order-row">
                  {orderCols.map(({ oc, showOrder, linked }) =>
                    showOrder || linked.length ? (
                      <div key={oc.id} className="order-col">
                        {showOrder && <OrderCard c={oc} flash={flashLevel === oc.level} />}
                        {linked.length > 0 && (
                          <div className="linked-wrap">
                            {linked.map((r) => (
                              <LinkedCard key={r.id} c={r} />
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null,
                  )}
                </div>
              </div>
            </div>
          )}

          {(onlineOnly || view === "all") && allItems.length > 0 && (
            <div className="all-grid">
              {allItems.map((c) => (
                <RowCard key={c.id} c={c} stepOn={roadOn} />
              ))}
            </div>
          )}

          {count === 0 && (
            <div className="empty">
              <p className="big">{onlineOnly ? "지금 열려 있는 온라인 강의가 없어요" : "조건에 맞는 클래스를 찾지 못했어요"}</p>
              <p>원하는 클래스를 카카오채널로 문의해보세요.</p>
              {!onlineOnly && <button type="button" className="btn btn-mint" onClick={reset}>전체 클래스 보기</button>}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
