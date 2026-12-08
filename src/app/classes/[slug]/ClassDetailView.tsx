"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useRef, useState } from "react";
import { useToast } from "@/components/common/useToast";
import Accordion from "@/components/site/Accordion";
import { tileClass } from "@/components/site/ClassThumb";
import { RefundLink } from "@/components/site/RefundPopup";
import { COMPANY, ROUTES } from "@/data/site";
import { getMainContent } from "@/data/siteContent";
import { getClassDetail } from "@/lib/classes";
import { fullDate, ddayLabel, priceLabel, won } from "@/lib/format";
import { discountPct, earlyActive, optionCompare, optionLine, optionPrice } from "@/lib/pricing";
import { badgeClass, CATEGORY_LABELS, computeStatus, ctaLabel } from "@/lib/status";
import type { AcademyClass, ClassStatus, Instructor } from "@/lib/types";

type Tab = "info" | "reviews" | "qna" | "refund";

/* '꼭 확인해 주세요'의 환불 요약 — 12.02 확정 환불 규정. 표 전체는 푸터 환불 규정 팝업(디자인 모드 › 푸터)과 같은 내용 */
const REFUND_SUMMARY = {
  offline: "강의 7일 전까지 100% · 6~4일 전 90% · 3~1일 전 50% 환불, 강의 당일은 환불이 안 돼요.",
  online: "영상을 보기 전에는 전액 환불, 시청한 뒤에는 환불이 안 돼요.",
};

/** 상세 탭 아래 '꼭 확인해 주세요' — 오시는 길 · 준비물(온라인은 수강 방법) · 환불 규정 */
function Notice({ c, prep }: { c: AcademyClass; prep: string }) {
  const online = c.type === "online";
  const atAcademy = !c.place || c.place.includes("본원");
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
              {atAcademy ? <>{COMPANY.address} <Link href={ROUTES.about("way")}>지도 보기</Link></> : c.place}
              <small>강의 장소가 다르면 신청 후 문자로 따로 알려드려요.</small>
            </li>
            <li>
              <b>준비물</b>
              {prep || "준비물은 강의가 정해지면 이곳과 신청 완료 화면에 안내해요."}
            </li>
          </>
        )}
        <li>
          <b>환불 규정</b>
          {online ? REFUND_SUMMARY.online : REFUND_SUMMARY.offline} <RefundLink>자세히 보기</RefundLink>
        </li>
      </ul>
    </div>
  );
}

/** 환불 규정 안내 탭 — 푸터 환불 규정 팝업과 같은 표(내용은 디자인 모드 › 메인 › 푸터에서 편집) */
function RefundTable() {
  const { footer: f } = getMainContent();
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
  return [`${fullDate(c.date)} · ${c.time}`, `${c.place} · ${target}`];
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
    ["일정", c.date ? `${fullDate(c.date)} ${c.time ?? ""}`.trim() : (optionLine(c) ?? "신청 후 안내")],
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

export default function ClassDetailView({ c, inst, waitlisted = false }: { c: AcademyClass; inst: Instructor; waitlisted?: boolean }) {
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
  const highlights = (c.summary ?? "").split("\n").map((t) => t.trim()).filter(Boolean).slice(0, 5);
  const unit = c.type === "online" ? `${c.months}개월 수강` : c.cat === "정석" ? "/ 전체 과정" : "1인 기준";
  const catLabel = c.cat === "온라인" ? "온라인 강의" : CATEGORY_LABELS[c.cat];

  const baseCta = ctaLabel(c, status);
  /* 무료(0원) 강의는 '무료 신청' — 마감·종료·알림 신청 문구는 그대로 */
  const cta = c.price === 0 && (baseCta === "신청하기" || baseCta === "바로 수강 신청") ? "무료 신청" : baseCta;
  const tabbarRef = useRef<HTMLDivElement>(null);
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
              {/* 핵심 설명 — 지금은 '한 줄 요약'(summary)을 줄바꿈 단위로 나눠 보여준다. 여러 줄 입력은 관리자 폼·DB 확장 필요 */}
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
                ["qna", "강의 문의", d.faqs.length],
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

              <Notice c={c} prep={d.prep} />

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
              {/* 문의 작성(공개/비공개)·답변은 백엔드(문의 테이블) 연결 후 추가 — 지금은 자주 묻는 질문 + 카카오채널 안내 */}
              {d.faqs.length ? (
                <Accordion items={d.faqs} />
              ) : (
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
                        <b>{won(now)}</b>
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
          {priceLabel(c)}
          <span className="mb-unit">{unit}</span>
        </div>
        {ctaButton()}
      </div>
      {toast}
    </>
  );
}
