import Link from "next/link";
import { connection } from "next/server";
import GrowthRoadmap, { type RoadmapColumn } from "@/components/site/GrowthRoadmap";
// 예전 '홈페이지 이전 안내' 팝업 — 12.09 꺼 둠 (코드·이미지는 보관). 다시 쓰려면 아래 줄과 화면의 <NoticePopup /> 주석을 푼다
// import NoticePopup from "@/components/site/NoticePopup";
import ShopPreparingPopup from "@/components/site/ShopPreparingPopup";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader from "@/components/site/SiteHeader";
import { ROUTES } from "@/data/site";
import { getMainContent, type MainContent } from "@/data/siteContent";
import { getClasses } from "@/lib/api";
import { dday, shortDate } from "@/lib/format";
import { badgeClass, computeStatus } from "@/lib/status";
import type { AcademyClass, ClassStatus } from "@/lib/types";
import HeroSearch from "./HeroSearch";
import InstructorSlider from "./InstructorSlider";

/*
 * 메인 페이지 — 영역 순서·노출과 모든 문구는 디자인 모드(페이지 관리 › 메인 페이지) 콘텐츠를 따른다.
 * 모집중 카드의 일정·정원·수강료는 클래스 데이터에서 자동으로 만든다.
 */

/** 히어로 배경 물결 — a(원래 모양) ↔ b(일렁인 모양). 두 경로는 명령 구성이 같아야 부드럽게 변형된다.
 *  b는 가운데 이음점 양쪽 제어점을 한 직선 위에 두어 꺾이지 않게 했다 */
const HERO_WAVES = [
  { a: "M-40,120 C260,40 420,260 720,140 C980,40 1160,180 1260,80", b: "M-40,150 C260,90 420,210 720,170 C980,135 1160,120 1260,110", dur: "11s", opacity: 0.35 },
  { a: "M-60,620 C240,720 460,540 760,660 C1000,750 1180,600 1280,680", b: "M-60,650 C240,680 460,600 760,630 C1000,654 1180,660 1280,650", dur: "14s", opacity: 0.28 },
  { a: "M-40,380 C300,300 560,460 820,360 C1020,290 1180,380 1260,340", b: "M-40,350 C300,410 560,420 820,390 C1020,367 1180,320 1260,370", dur: "9s", opacity: 0.2 },
];

/** 디자인 모드 "이 페이지에 보이기" 스위치로 켜고 끄는 영역 — 꺼도 hidden 으로 남긴다 */
const SWITCHED = new Set(["roadmap", "programs"]);

const lines = (s: string) => s.split("\n").flatMap((l, i) => (i ? [<br key={i} />, l] : [l]));
const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);

function roadmapColumns(c: MainContent["roadmap"]): RoadmapColumn[] {
  return c.steps.map((s, i) => ({
    title: `Step 0${i + 1}`,
    name: s.name,
    img: s.img || undefined,
    desc: lines(s.desc),
    card: { stepLabel: `Step 0${i + 1}`, name: s.cls, meta: s.meta, chips: split(s.chips), cta: "신청하기", href: ROUTES.classList("정석") },
  }));
}

/** 노출 규칙: 마감 임박 순 / 개강일 빠른 순 / 클래스 관리 순서 */
function pickRecruit(all: AcademyClass[], rule: string, count: number) {
  const rows = all
    .map((c) => ({ ...c, status: computeStatus(c) }))
    .filter((c) => !["종료", "마감", "품절", "개설예정"].includes(c.status));
  const urgency = (c: AcademyClass & { status: ClassStatus }) =>
    c.status === "마감임박" ? 0 : c.date ? 1 : c.type === "online" ? 2 : 3;
  if (rule === "imminent") rows.sort((a, b) => urgency(a) - urgency(b) || (a.date && b.date ? dday(a.date) - dday(b.date) : 0));
  if (rule === "start") rows.sort((a, b) => (a.date ? dday(a.date) : 9999) - (b.date ? dday(b.date) : 9999));
  return rows.slice(0, count);
}

/** 모집중 카드 — 위 정사각 썸네일 · 배지 · 강의 이름 · 한 줄 글 · '클래스 보기'(상세로).
 *  12.08: 일정·시간 줄 삭제(날짜·시간은 상세에서만). 한 줄 글은 디자인 모드에서 강의마다 쓰고, 안 쓴 강의는 줄 자체가 없다 */
function RecruitCard({ c, hot, line }: { c: AcademyClass & { status: ClassStatus }; hot: boolean; line?: string }) {
  const online = c.type === "online";
  const wait = c.type === "waitlist";
  const badge = online ? "상시 수강" : wait ? "개설 대기" : c.status;
  const applied = c.applied ?? 0;
  const href = ROUTES.classDetail(c.slug);
  const thumb = c.images?.thumb;
  return (
    <div className={`class-card has-thumb${hot ? " hot" : ""}`} data-cls={c.id}>
      <Link className={`cc-thumb${online ? " on" : ""}${thumb ? " has-img" : ""}`} href={href} aria-label={`${c.name} 클래스 보기`}>
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={thumb} alt="" />
        ) : (
          <>
            <span className="ct-tag">VISUAL ACADEMY</span>
            <span className="ct-name">{c.name.split(/s*:s*/)[0]}</span>
          </>
        )}
      </Link>
      <div className="cc-body">
        <div className="cc-top">
          <span className={`badge ${online || wait ? "badge-line" : badgeClass(c.status)}`}>{badge}</span>
          {online ? (
            <span className="dday mute">온라인</span>
          ) : wait ? (
            <span className="dday mute">{applied}명 대기 중</span>
          ) : (
            <span className="dday">{c.date ? `${shortDate(c.date)} 개강` : "모집중"}</span>
          )}
        </div>
        <h3><Link href={href}>{c.name}</Link></h3>
        {line && <p className="cc-line">{line}</p>}
        <Link className={`btn ${online || wait ? "btn-ghost" : "btn-mint"}`} href={href}>{wait ? "개설 알림 신청" : "클래스 보기"}</Link>
      </div>
    </div>
  );
}

export default async function HomePage() {
  await connection();
  const C = getMainContent();
  const classes = await getClasses();

  const sections: Record<string, () => React.ReactNode> = {
    hero: () => (
      <section key="hero" className="hero" id="heroSection">
        {/* 같은 문구 2개를 이어 붙여 왼쪽으로 천천히 흘린다 — 절반만큼 이동하면 처음과 똑같아져 끊김 없이 반복 */}
        <div className="hero-bigtext" aria-hidden>
          <div className="hero-bigtext-track">
            <span>VISUAL ACADEMY</span>
            <span>VISUAL ACADEMY</span>
          </div>
        </div>
        <svg className="hero-strands" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden>
          {/* 물결 모션: 곡선 모양이 두 형태 사이를 천천히 오가며 일렁인다 (선마다 속도를 달리해 엇갈리게) */}
          {HERO_WAVES.map((w, i) => (
            <path key={i} className={`hero-wave hero-wave-${i + 1}`} d={w.a} stroke="#67f7e0" strokeWidth="1" fill="none" opacity={w.opacity}>
              <animate
                attributeName="d"
                values={`${w.a};${w.b};${w.a}`}
                dur={w.dur}
                repeatCount="indefinite"
                calcMode="spline"
                keyTimes="0;0.5;1"
                keySplines="0.45 0 0.55 1;0.45 0 0.55 1"
              />
            </path>
          ))}
        </svg>
        {C.hero.badges[0] && <div className="hero-badge badge-tl"><span className="dot" />{C.hero.badges[0].t}</div>}
        {C.hero.badges[1] && <div className="hero-badge badge-br"><span className="dot" />{C.hero.badges[1].t}</div>}
        <div className="hero-inner">
          <p className="hero-eyebrow">{C.hero.eyebrow}</p>
          <h1>{C.hero.title}</h1>
          <HeroSearch
            placeholder={C.hero.placeholder}
            classes={classes.map((c) => ({ slug: c.slug, name: c.name, summary: c.summary }))}
          />
        </div>
      </section>
    ),
    /* 로드맵·프로그램은 꺼져 있어도 hidden 으로 그려 둔다 — 고객 화면에는 안 보이고(자리도 없음), 디자인 모드 미리보기에서는 흐리게 보인다 */
    roadmap: () => (
      <section key="roadmap" id="diagnosis" className="roadmap-section" data-dm="road" hidden={!C.visible.roadmap}>
        <div className="wrap">
          <GrowthRoadmap title={C.roadmap.title} description={C.roadmap.desc} tabs={C.roadmap.tabs.map((t) => t.t)} columns={roadmapColumns(C.roadmap)} />
        </div>
      </section>
    ),
    recruit: () => (
      <section key="recruit" className="bg-surface" id="program">
        <div className="wrap">
          <div className="section-head"><h2>{C.recruit.title}</h2>{C.recruit.desc && <p>{C.recruit.desc}</p>}</div>
          <div className="cards3">
            {pickRecruit(classes, C.recruit.rule, Number(C.recruit.count) || 3).map((c, i) => <RecruitCard key={c.id} c={c} hot={i === 0} line={C.recruit.lines[String(c.id)]} />)}
          </div>
        </div>
      </section>
    ),
    programs: () => (
      <section key="programs" id="academy" data-dm="prog" hidden={!C.visible.programs}>
        <div className="wrap">
          <div className="section-head"><h2>{C.programs.title}</h2><p>{C.programs.desc}</p></div>
          {/* (12.07) 모집중 카드와 같은 카드 틀 — 번호 배지 · 오른쪽 작은 태그(chips) · 설명 · '전체 보기'. 아이콘 없음 */}
          <div className="cards3">
            {C.programs.cards.map((p, i) => (
              <div key={p.title} className="class-card">
                <div className="cc-top">
                  <span className="badge badge-line">{String(i + 1).padStart(2, "0")}</span>
                  {split(p.chips).length > 0 && <span className="dday mute">{split(p.chips).join(" · ")}</span>}
                </div>
                <h3>{p.title}</h3>
                <p className="cc-desc">{p.desc}</p>
                <Link className="btn btn-ghost" href={p.link ? ROUTES.classList(p.link) : ROUTES.classes}>전체 보기</Link>
              </div>
            ))}
          </div>
        </div>
      </section>
    ),
    online: () => (
      <section key="online" className="bg-surface tight" id="online">
        <div className="wrap">
          <div className="online-banner">
            <div>
              {C.online.tag && <div className="ob-tag"><i />{C.online.tag}</div>}
              <h3>{C.online.title}</h3>
              <p>{C.online.desc}</p>
              <div className="ob-feat">{split(C.online.feats).map((t) => <span key={t}>{t}</span>)}</div>
            </div>
            <div className="ob-cta">
              <Link className="btn btn-mint" href={ROUTES.classList("온라인")}>{C.online.btn}</Link>
            </div>
          </div>
        </div>
      </section>
    ),
    instructors: () => (
      <section key="instructors">
        <div className="wrap">
          <div className="section-head"><h2>{C.instructors.title}</h2><p>{C.instructors.desc}</p></div>
          <InstructorSlider data={C.instructors} introTitle="인사말" />
        </div>
      </section>
    ),
    reviews: () => (
      <section key="reviews" className="bg-surface" id="reviews">
        <div className="wrap">
          <div className="section-head"><h2>{C.reviews.title}</h2><p>{C.reviews.desc}</p></div>
          <div className="testi-grid">
            {C.reviews.list.map((r, i) => (
              <div key={i} className="testi-card">
                <div className="qm" aria-hidden>&ldquo;</div>
                {r.course && <span className="tcourse">{r.course}</span>}
                <p className="tq">{r.q}</p>
                <div className="testi-who">
                  <div className="testi-av" aria-hidden>{r.a.slice(0, 1)}</div>
                  <div><b>{r.a}</b><span>{r.sub}</span></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    ),
    salon: () => (
      <section key="salon" className="tight">
        <div className="wrap">
          <div className="salon-band">
            <div>
              {C.salon.tag && <div className="sb-tag">{C.salon.tag}</div>}
              <h3>{C.salon.title}</h3>
              <p>{C.salon.desc}</p>
              <div className="sb-regions">{split(C.salon.regions).map((t) => <span key={t}>{t}</span>)}</div>
            </div>
            <Link className="btn btn-ghost" href={ROUTES.about("intro")}>{C.salon.btn}</Link>
          </div>
        </div>
      </section>
    ),
  };

  return (
    <div className="site pg-home">
      {C.visible.nav && <SiteHeader hero={C.visible.hero && C.order.indexOf("hero") === C.order.indexOf("nav") + 1} />}
      {C.order.filter((id) => id !== "nav" && id !== "footer" && (SWITCHED.has(id) || C.visible[id as keyof typeof C.visible])).map((id) => sections[id]?.())}
      <SiteFooter />
      {/* <NoticePopup /> */}
      <ShopPreparingPopup />
    </div>
  );
}
