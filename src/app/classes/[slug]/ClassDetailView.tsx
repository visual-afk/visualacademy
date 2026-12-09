"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/common/useToast";
import Accordion from "@/components/site/Accordion";
import { tileClass } from "@/components/site/ClassThumb";
import { RefundLink } from "@/components/site/RefundPopup";
import { useMainContent } from "@/components/site/SiteContent";
import { PREPARING_MSG, ROUTES, SITE_PREPARING } from "@/data/site";
import { getClassDetail } from "@/lib/classes";
import { fullDate, ddayLabel, optionWon, priceLabel, sessionDatesLabel, won } from "@/lib/format";
import { atAcademy, MUST_DEFAULT, prepFor, type MustSettings } from "@/lib/mustNotice";
import { sessionsText } from "@/lib/sessions";
import { classCompare, classPrice, discountPct, earlyActive, mmdd, optionCompare, optionLine, optionPrice, saleDday, saleName } from "@/lib/pricing";
import { badgeClass, CATEGORY_LABELS, computeStatus, ctaLabel } from "@/lib/status";
import type { AcademyClass, ClassStatus, Instructor } from "@/lib/types";

type Tab = "info" | "reviews" | "qna" | "refund";

/** 상세 탭 아래 '꼭 확인해 주세요' — 오시는 길 · 준비물(온라인은 수강 방법) · 환불 규정 (문구는 관리자 '필수 안내') */
function Notice({ c, must }: { c: AcademyClass; must: MustSettings }) {
  const online = c.type === "online";
  return (
    <div className="section">
      <h2>꼭 확인해 주세요</h2>
      <ul className="notice-list">
        {online ? (
          <li>
            <b>수강 방법</b>
            결제하면 바로 마이페이지에서 수강할 수 있어요.{c.months ? ` 수강 기간은 결제일부터 ${c.months}개월이에요.` : ""}
          </li>
        ) : (
          <>
            <li>
              <b>오시는 길</b>
              {/* 본원이 아닌 장소(예: 코엑스 세미나)는 장소 이름만 — 주소는 신청 후 문자로 안내 */}
              {atAcademy(c) ? <>{must.way} <Link href={ROUTES.about("way")}>지도 보기</Link></> : c.place}
              {must.wayNote && <small>{must.wayNote}</small>}
            </li>
            <li>
              <b>준비물</b>
              {prepFor(c, must)}
            </li>
          </>
        )}
        <li>
          <b>환불 규정</b>
          {online ? must.refundOnline : must.refundOffline} <RefundLink>자세히 보기</RefundLink>
        </li>
      </ul>
    </div>
  );
}

/** 환불 규정 안내 탭 — 푸터 환불 규정 팝업과 같은 표(내용은 디자인 모드 › 메인 › 푸터에서 편집) */
function RefundTable() {
  const { footer: f } = useMainContent();
  return (
    <>
      <div className="rf-scroll">
        <table className="rf-table">
          <thead>
            <tr>
              {f.rfTh.map((h, i) => (
                <th key={i} style={i === 0 ? { width: "22%" } : i === 2 ? { width: "20%" } : undefined}>{h.t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {f.rfCats.map((cat) => (
              <Fragment key={cat.name}>
                {cat.rows.map((r, i) => (
                  <tr key={i}>
                    {i === 0 && (
                      <td className="cat" rowSpan={cat.rows.length}>
                        {cat.name}
                        {cat.sub && <><br /><span>{cat.sub}</span></>}
                      </td>
                    )}
                    <td>{r.c}</td>
                    <td className="hl">{r.r}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <div className="rf-note">
        <b>{f.rfNoteTitle}</b>
        {f.rfNote}
      </div>
    </>
  );
}

function ddayChip(c: AcademyClass, status: ClassStatus): { text: string; cls: string } {
  if (status === "온라인상시") return { text: "상시 신청 가능", cls: "mint" };
  if (status === "개설대기") return { text: `개설 대기 · 알림 신청 ${c.applied ?? 0}명`, cls: "line" };
  if (status === "개설예정") return { text: "개설 예정 · 일정이 정해지면 알려드려요", cls: "line" };
  if (status === "종료") return { text: "모집이 종료된 클래스예요", cls: "line" };
  if (status === "마감") return { text: "정원 마감", cls: "red" };
  if (status === "품절") return { text: "지금은 신청을 받지 않아요", cls: "line" };
  const remain = (c.capacity ?? 0) - (c.applied ?? 0);
  if (status === "마감임박") return { text: `마감임박 · 정원 ${remain}석 남음`, cls: "amber" };
  if (!c.date) return { text: `모집중 · ${optionLine(c) ?? "일정은 신청 후 안내"}`, cls: "mint" };
  return { text: `모집중 · 개강까지 ${ddayLabel(c.date)}`, cls: "mint" };
}

function topLines(c: AcademyClass): [string, string] {
  if (c.type === "online") return ["상시 신청 가능 · 결제 즉시 수강 시작", "온라인 (VOD) · PC · 모바일 모두 가능"];
  const target = c.noob ? "비전공자 가능" : c.target;
  if (!c.date) return [`일정 미정${c.time ? ` · ${c.time}` : ""}`, `${c.place ?? "장소 미정"} · ${target}`];
  return [`${sessionsText(c, sessionDatesLabel) ?? fullDate(c.date)} · ${c.time}`, `${c.place} · ${target}`];
}

function buyboxRows(c: AcademyClass): [string, string][] {
  if (c.type === "online") {
    return [
      ["수강 기간", `결제일로부터 ${c.months}개월`],
      ["진도", "언제든 이어보기 가능"],
      ["형태", "VOD + 실습 자료 다운로드"],
    ];
  }
  if (c.type === "upcoming") return [["일정", "개설 예정"], ...(c.weeks ? [["과정", `총 ${c.weeks}주`] as [string, string]] : [])];
  if (c.type === "waitlist") {
    return [
      ["일정", "미정"],
      ["장소", c.place ?? "-"],
      ["알림 신청", `${c.applied}명`],
    ];
  }
  return [
    ["일정", c.date ? `${sessionsText(c, sessionDatesLabel) ?? fullDate(c.date)} ${c.time ?? ""}`.trim() : (optionLine(c) ?? "신청 후 안내")],
    ["장소", c.place ?? "-"],
    ["대상", c.noob ? `${c.target} (비전공자 가능)` : c.target],
    ...(c.capacity != null ? [["정원", `${c.capacity}명 중 ${c.applied ?? 0}명 신청`] as [string, string]] : []),
  ];
}

function Preview({ title, desc, duration }: { title: string; desc: string; duration: string }) {
  const [sec, setSec] = useState<number | null>(null);
  const [ended, setEnded] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  /* 30초 미리보기 구간 재생 시뮬레이션 — 실제 서비스에서는 VOD 플레이어로 교체 */
  const play = () => {
    if (timer.current) clearInterval(timer.current);
    setEnded(false);
    setSec(0);
    timer.current = setInterval(() => {
      setSec((s) => {
        const next = (s ?? 0) + 3;
        if (next >= 30) {
          if (timer.current) clearInterval(timer.current);
          setEnded(true);
          return null;
        }
        return next;
      });
    }, 300);
  };
  const playing = sec !== null;
  const label = playing
    ? `재생 중 · ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")} / ${duration}`
    : ended
      ? "미리보기 종료 · 다시 보기"
      : duration;

  return (
    <div className="preview-card">
      <button type="button" className="preview-thumb" onClick={play} aria-label="미리보기 재생">
        <span className="preview-play">
          {playing ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="#14161a"><rect x="6" y="5" width="4" height="14" /><rect x="14" y="5" width="4" height="14" /></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="#14161a"><path d="M8 5v14l11-7z" /></svg>
          )}
        </span>
        <span className="preview-duration">{label}</span>
        <span className="preview-progress">
          <span className="preview-progress-bar" style={{ display: "block", width: `${playing ? (sec / 30) * 100 : ended ? 100 : 0}%` }} />
        </span>
      </button>
      <div className="preview-info">
        <div>
          <span className="preview-badge">무료 미리보기</span>
          <p className="preview-title">{title}</p>
          <p className="preview-desc">{desc}</p>
        </div>
        <button type="button" className="btn btn-ghost preview-cta" onClick={play}>미리보기 재생</button>
      </div>
    </div>
  );
}

/** 강의 문의 주제 (12.08) — 하나는 꼭 골라야 한다. 관리자 문의함의 '문의 주제' 와 같은 값 */
const ASK_TOPICS = ["수업 내용", "일정·장소", "결제·환불", "준비물", "기타"] as const;

type Ask = {
  id: string; date: string; name: string; topic: string | null; isPrivate: boolean; mine: boolean; answered: boolean;
  body: string | null; reply: string | null; repliedAt: string | null;
};

/* 강의 문의 (12.08) — 어떤 강의에서, 무슨 주제로 들어왔는지 함께 저장한다 (POST /api/classes/:slug/asks).
 * 로그인 없이 남길 수 있고, 비공개 문의는 로그인 후에만 (답변을 본인만 볼 수 있게). 목록은 남의 비공개 문의 내용을 서버에서 빼고 내려준다. */
function AskForm({ slug, classTitle, onSent }: { slug: string; classTitle: string; onSent: () => void }) {
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [topicErr, setTopicErr] = useState(false);
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [priv, setPriv] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string; login?: boolean } | null>(null);
  const [trap, setTrap] = useState(""); // 사람 눈에 안 보이는 칸 (봇 막기)
  const topicsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const submit = async () => {
    if (!topic) {
      setTopicErr(true);
      topicsRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    if (!body.trim()) return bodyRef.current?.focus();
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/classes/${slug}/asks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic, name, body, isPrivate: priv, website: trap }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return setMsg({ ok: false, text: data.error ?? "등록하지 못했어요. 잠시 후 다시 시도해주세요.", login: res.status === 401 });
      setTopic("");
      setBody("");
      setPriv(false);
      setMsg({ ok: true, text: "문의를 등록했어요. 답변이 달리면 이 아래 목록에 보여요." });
      onSent();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="ask-form">
      <p className="ask-cls">문의하는 강의 <b>{classTitle}</b></p>
      <div>
        <p className="ask-q">어떤 내용이 궁금하세요? {topicErr && <span className="ask-err">하나를 골라 주세요</span>}</p>
        <div className="ask-topics" ref={topicsRef} role="radiogroup" aria-label="문의 주제">
          {ASK_TOPICS.map((t) => (
            <button key={t} type="button" role="radio" aria-checked={topic === t} className={topic === t ? "on" : ""}
              onClick={() => { setTopic(t); setTopicErr(false); }}>{t}</button>
          ))}
        </div>
      </div>
      <input type="text" maxLength={20} placeholder="이름 (목록에는 김○○처럼 가려서 보여요)" value={name} onChange={(e) => setName(e.target.value)} aria-label="이름" />
      <textarea ref={bodyRef} rows={3} maxLength={1000} placeholder="이 강의에 대해 궁금한 점을 남겨주세요" value={body} onChange={(e) => setBody(e.target.value)} aria-label="문의 내용" />
      <input type="text" className="ask-trap" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} />
      <div className="ask-row">
        {/* 비공개 문의는 로그인이 필요해서 자사몰 준비중(SITE_PREPARING)에는 숨긴다 */}
        {SITE_PREPARING ? <span /> : <label><input type="checkbox" checked={priv} onChange={(e) => setPriv(e.target.checked)} /> 비공개로 문의하기 <span className="ask-hint">(로그인 필요)</span></label>}
        <button type="button" className="btn btn-mint btn-sm" disabled={busy} onClick={submit}>{busy ? "등록 중…" : "문의 등록"}</button>
      </div>
      {msg && (
        <p className={`ask-pending${msg.ok ? "" : " err"}`} role="status">
          {msg.text}
          {msg.login && !SITE_PREPARING && (
            <button type="button" className="ask-link" onClick={() => router.push(`/login?next=${encodeURIComponent(ROUTES.classDetail(slug))}`)}>로그인하기 →</button>
          )}
        </p>
      )}
    </div>
  );
}

/** 이 강의에 남겨진 문의와 답변 */
function AskList({ asks }: { asks: Ask[] }) {
  if (!asks.length) return null;
  return (
    <ul className="ask-list">
      {asks.map((a) => (
        <li key={a.id}>
          <div className="ask-meta">
            {a.topic && <span className="ask-chip">{a.topic}</span>}
            <span className={`ask-state${a.answered ? " done" : ""}`}>{a.answered ? "답변 완료" : "답변 대기"}</span>
            <span>{a.name}{a.mine ? " (내 문의)" : ""}</span>
            <span>{a.date}</span>
          </div>
          <p className="ask-body">{a.body ?? <span className="ask-locked">🔒 비공개 문의입니다</span>}</p>
          {a.reply && (
            <div className="ask-reply">
              <b>비주얼아카데미 답변</b>{a.repliedAt && <span>{a.repliedAt}</span>}
              <p>{a.reply}</p>
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

function Lessons({ lessons }: { lessons: { t: string; d: string; hidden?: boolean }[] }) {
  const [all, setAll] = useState(false);
  const hiddenCount = lessons.filter((l) => l.hidden).length;
  const visible = all ? lessons : lessons.filter((l) => !l.hidden);
  return (
    <div>
      {visible.map((l, i) => (
        <div key={l.t} className="lesson">
          <div className="lnum">{i + 1}</div>
          <div>
            <p className="ltitle">{l.t}</p>
            <p className="ldesc">{l.d}</p>
          </div>
        </div>
      ))}
      {hiddenCount > 0 && !all && (
        <button type="button" className="more-btn" onClick={() => setAll(true)}>
          전체 {lessons.length}개 보기 ▾
        </button>
      )}
    </div>
  );
}

export default function ClassDetailView({ c, inst, waitlisted = false, must = MUST_DEFAULT }: { c: AcademyClass; inst: Instructor; waitlisted?: boolean; must?: MustSettings }) {
  const router = useRouter();
  const d = getClassDetail(c);
  const status = computeStatus(c);
  const [tab, setTab] = useState<Tab>("info");
  const [notified, setNotified] = useState(waitlisted);
  const [notifyBusy, setNotifyBusy] = useState(false);

  /* 개설 알림 신청 — 로그인 회원 휴대폰으로 받는다. 로그인 전이면 로그인 후 이 화면으로 돌아온다 */
  const requestNotify = async () => {
    setNotifyBusy(true);
    try {
      const res = await fetch(`/api/classes/${c.slug}/waitlist`, { method: "POST" });
      if (res.status === 401) {
        /* 자사몰 준비중(SITE_PREPARING)에는 로그인 화면 대신 준비중 안내 */
        if (SITE_PREPARING) return showToast(`${PREPARING_MSG.title} ${PREPARING_MSG.desc}`);
        router.push(`/login?next=${encodeURIComponent(ROUTES.classDetail(c.slug))}`);
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return showToast(data.error ?? "신청하지 못했어요");
      setNotified(true);
      showToast("개설 알림을 신청했어요 · 일정이 정해지면 알림톡으로 안내드려요");
    } finally {
      setNotifyBusy(false);
    }
  };
  const { toast, showToast } = useToast();

  const chip = ddayChip(c, status);
  const thumb = c.images?.thumb;
  const detailImage = d.detailImage ?? c.images?.detail;
  const [line1, line2] = topLines(c);
  const highlights = (c.summary ?? "").split("\n").map((t) => t.trim()).filter(Boolean);
  const unit = c.type === "online" ? `${c.months}개월 수강` : c.cat === "정석" ? "/ 전체 과정" : "1인 기준";
  const catLabel = c.cat === "온라인" ? "온라인 강의" : CATEGORY_LABELS[c.cat];

  /* 기간 할인 중이면 정가 취소선 + 할인율 + 마감일 (KST 기준, 마감 다음 날 자동으로 사라짐) */
  const saleBefore = classCompare(c);
  const baseCta = ctaLabel(c, status);
  /* 무료(0원) 강의는 '무료 신청' — 마감·종료·알림 신청 문구는 그대로 */
  const cta = c.price === 0 && (baseCta === "신청하기" || baseCta === "바로 수강 신청") ? "무료 신청" : baseCta;
  const tabbarRef = useRef<HTMLDivElement>(null);

  /* 강의 문의 목록 — 탭 숫자에 쓰려고 처음 열 때 한 번 읽고, 등록하면 다시 읽는다 */
  const [asks, setAsks] = useState<Ask[]>([]);
  const loadAsks = () => {
    fetch(`/api/classes/${c.slug}/asks`)
      .then((r) => (r.ok ? r.json() : { asks: [] }))
      .then((d: { asks?: Ask[] }) => setAsks(d.asks ?? []))
      .catch(() => undefined);
  };
  useEffect(loadAsks, [c.slug]);
  const goQna = () => {
    setTab("qna");
    tabbarRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const isNotify = c.type === "waitlist" || c.type === "upcoming";
  const closed = status === "종료" || status === "마감" || status === "품절";
  const ctaButton = (cls = "btn btn-mint") =>
    closed ? (
      <button type="button" className={cls} disabled>{cta}</button>
    ) : isNotify ? (
      <button
        type="button"
        className={cls}
        disabled={notified || notifyBusy}
        onClick={requestNotify}
      >
        {notified ? "알림 신청 완료" : cta}
      </button>
    ) : (
      <Link className={cls} href={ROUTES.checkout(c.slug)}>{cta}</Link>
    );

  return (
    <>
      <div className="wrap crumbs">
        <Link href={ROUTES.classes}>클래스</Link>
        <span className="sep">/</span>
        <Link href={ROUTES.classList(c.cat)}>{catLabel}</Link>
        <span className="sep">/</span>
        <span className="cur">{c.name}</span>
      </div>

      <div className="wrap detail-grid">
        <div>
          <div className="top-block">
            {/* 정사각형 썸네일 — 관리자에서 올린 썸네일이 있으면 그 이미지, 없으면 분류·레벨 색 그라데이션 타일 */}
            {thumb ? (
              <div className="hero-img has-photo">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={thumb} alt={c.name} />
              </div>
            ) : (
              <div className={`hero-img tg ${tileClass(c)}`} aria-hidden="true">
                <em className="hi-tag">VISUAL ACADEMY</em>
                <span>{c.name}</span>
              </div>
            )}
            <div className="top-info">
              <div className="tags">
                <span className="badge badge-line">{catLabel}</span>
                <span className={`badge ${badgeClass(status)}`}>{status === "개설예정" ? "개설 예정" : status}</span>
              </div>
              <h1 className="dtitle">{c.name}</h1>
              <p className="top-sum">{line1}</p>
              <p className="top-sum">{line2}</p>
              {/* 핵심 설명 — '요약 소개'(summary, 150자)를 줄바꿈 단위로 나눠 자르지 않고 전부 보여준다 (12.08) */}
              {highlights.length > 0 && (
                <ul className="top-hl">
                  {highlights.map((t) => <li key={t}>{t}</li>)}
                </ul>
              )}
            </div>
          </div>

          {d.preview && <Preview {...d.preview} />}

          <div className="tabbar" role="tablist" ref={tabbarRef}>
            {(
              [
                ["info", "상세정보", null],
                ["reviews", "구매평", d.reviews.length],
                ["qna", "강의 문의", asks.length + d.faqs.length],
                ["refund", "환불 규정 안내", null],
              ] as [Tab, string, number | null][]
            ).map(([key, label, cnt]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tabbar-btn${tab === key ? " active" : ""}`} onClick={() => setTab(key)}>
                {label}
                {cnt !== null && <span className="cnt"> ({cnt})</span>}
              </button>
            ))}
          </div>

          {tab === "info" && (
            <div>
              {/* 세로로 긴 상세 이미지 — 관리자 > 콘텐츠 관리에서 올린 이미지를 잘리지 않게 그대로 */}
              {detailImage ? (
                <div className="hero-photo">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={detailImage} alt={`${c.name} 상세 페이지`} />
                </div>
              ) : d.detailHtml ? (
                // 아임웹 상세 본문 — 가져올 때 허용한 태그·속성만 남겨 저장해 둔 HTML
                <div className="imweb-detail" dangerouslySetInnerHTML={{ __html: d.detailHtml }} />
              ) : (
                <div className="hero-photo hero-photo-ph">
                  <span>상세 안내를 준비하고 있어요</span>
                  <small>곧 자세한 커리큘럼과 사례가 올라올 예정이에요. 궁금한 점은 카카오채널로 문의해 주세요.</small>
                </div>
              )}

              <Notice c={c} must={must} />

              {d.checklist.length > 0 && (
                <div className="section">
                  <h2>이런 분께 필요해요</h2>
                  <ul className="checklist">
                    {d.checklist.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </div>
              )}

              {d.lessons.length > 0 && (
                <div className="section">
                  <h2>{d.curriculumTitle}</h2>
                  <Lessons lessons={d.lessons} />
                </div>
              )}

              <div className="section">
                <h2>강사 소개</h2>
                <div className="instructor">
                  <div className="iavatar">{inst.initial}</div>
                  <div className="itxt">
                    <span className="itag">INSTRUCTOR</span>
                    <p className="iname">{inst.name}</p>
                    <p className="irole">{inst.role}</p>
                  </div>
                  <Link className="ilink" href={ROUTES.about("inst")}>강사 소개 →</Link>
                </div>
              </div>
            </div>
          )}

          {tab === "reviews" && (
            <div className="section">
              <h2>수강생 후기</h2>
              {d.reviews.length ? (
                d.reviews.map((r) => (
                  <div key={r.name + r.text} className="review">
                    <div className="rtop">
                      <span className="rname">{r.name}{r.date && <span className="rdate">{r.date.replaceAll("-", ".")}</span>}</span>
                      <span className="rstars" aria-label={`별점 ${r.rating ?? 5}점`}>{"★".repeat(r.rating ?? 5)}{"☆".repeat(5 - (r.rating ?? 5))}</span>
                    </div>
                    <p>{r.text}</p>
                    {r.images?.length ? (
                      <div className="rphotos">
                        {r.images.map((src) => (
                          <a key={src} href={src} target="_blank" rel="noreferrer"><img src={src} alt="구매평 사진" loading="lazy" /></a>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))
              ) : (
                <div className="empty-panel"><p>아직 등록된 구매평이 없어요</p></div>
              )}
            </div>
          )}

          {tab === "qna" && (
            <div className="section">
              <h2>강의 문의</h2>
              {/* 문의 남기기 (12.08) → 남겨진 문의·답변 → 자주 묻는 질문 */}
              <AskForm slug={c.slug} classTitle={c.name} onSent={loadAsks} />
              <AskList asks={asks} />
              {d.faqs.length ? (
                <Accordion items={d.faqs} />
              ) : asks.length ? null : (
                <div className="empty-panel">
                  <p>아직 등록된 문의가 없어요</p>
                  <Link className="btn btn-ghost" href={ROUTES.about("way")}>카카오채널로 문의하기</Link>
                </div>
              )}
            </div>
          )}

          {tab === "refund" && (
            <div className="section">
              <h2>환불 규정 안내</h2>
              <RefundTable />
            </div>
          )}
        </div>

        <div>
          <div className="buybox">
            {saleBefore != null && (
              <div className="bb-sale">
                <s>{won(saleBefore)}</s>
                <em className="bb-off">{discountPct(saleBefore, classPrice(c)!)}%</em>
                <em className="bb-early">{saleName(c)} · {mmdd(c.sale!.until)}까지 · {saleDday(c)}</em>
              </div>
            )}
            <div className="bb-price-row">
              <span className="bb-price">{priceLabel(c)}</span>
              <span className="bb-unit">{unit}</span>
            </div>
            {c.options && c.options.length > 0 && (
              <ul className="bb-options">
                {c.options.map((o) => {
                  const now = optionPrice(o);
                  const before = optionCompare(o);
                  return (
                    <li key={o.label}>
                      <span>
                        {o.label}
                        {earlyActive(o) && <em className="bb-early">얼리버드 ~{o.earlyUntil!.slice(5).replace("-", "/")}</em>}
                      </span>
                      <span className="bb-opt-price">
                        {before && <s>{won(before)}</s>}
                        {before && <em className="bb-off">{discountPct(before, now)}%</em>}
                        <b>{optionWon(c, now)}</b>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            <span className={`bb-dday ${chip.cls}`}>{chip.text}</span>
            <dl className="bb-dl">
              {buyboxRows(c).map(([k, v]) => (
                <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
            {ctaButton()}
            <button type="button" className="btn btn-ghost" onClick={goQna}>강의 문의하기</button>
            {d.buyboxQuote && <div className="bb-quote"><b>수강생 후기</b><br />{d.buyboxQuote}</div>}
          </div>
        </div>
      </div>

      <div className="mobile-bar">
        <div className="mb-price">
          {saleBefore != null && <em className="mb-off">{discountPct(saleBefore, classPrice(c)!)}%</em>}
          {priceLabel(c)}
          <span className="mb-unit">{unit}</span>
        </div>
        {ctaButton()}
      </div>
      {toast}
    </>
  );
}
