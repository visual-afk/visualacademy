"use client";

import { useEffect, useRef, useState, type ChangeEvent, type CSSProperties } from "react";

/* 팝업 · 프로모션 (12.08 시안 p-popup)
   아직 팝업 테이블·API가 없어서 목록은 비어 있고, 저장 버튼은 확인까지만 하고 "준비 중" 안내를 띄운다.
   목록 기능(필터·스위치·수정·복제·삭제)은 저장이 연결되면 그대로 쓰도록 만들어 둔다.
   시간은 모두 한국 시간(KST) — 날짜·시간 입력값을 KST 로 읽는다. */

type Img = { url: string; name: string };
type PageKind = "home" | "all" | "path" | "course";
type Pos = "c" | "tl" | "tr" | "bl" | "br";
type CloseKind = "x" | "today" | "none";
type Popup = {
  id: number;
  title: string;
  sd: string; // 시작 날짜 YYYY-MM-DD
  st: string; // 시작 시간 HH:mm
  ed: string; // 종료 날짜
  et: string; // 종료 시간
  noEnd: boolean;
  prio: string; // 비우면 미지정
  pc: boolean;
  mo: boolean;
  page: PageKind;
  path: string;
  courseId: number | null;
  who: "all" | "member";
  form: "layer" | "banner";
  foot: boolean;
  close: CloseKind;
  pos: Pos;
  img: Img | null;
  imgMo: Img | null;
  link: string;
  blank: boolean;
  width: string;
  on: boolean;
};
type Course = { id: number; name: string };
type StateName = "노출 중" | "예약" | "종료" | "꺼짐";
type Filter = "all" | StateName;

const KST = 9 * 3600 * 1000;
const DAY = ["일", "월", "화", "수", "목", "금", "토"];
const POS: [Pos, string][] = [["c", "가운데"], ["tl", "왼쪽 위"], ["tr", "오른쪽 위"], ["bl", "왼쪽 아래"], ["br", "오른쪽 아래"]];
const FILTERS: Filter[] = ["all", "노출 중", "예약", "종료", "꺼짐"];
const SAVE_SOON = "팝업 저장은 준비 중이에요. 저장 기능(백엔드)이 연결되면 바로 쓸 수 있어요.";

/** 한국 시간 날짜+시간 → 시각(ms). 날짜가 없거나 잘못되면 null */
function at(date: string, time: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = (time || "00:00").split(":").map(Number);
  const t = Date.UTC(y, m - 1, d, hh || 0, mm || 0) - KST;
  return Number.isNaN(t) ? null : t;
}
/** 12.9(수) 14:00 */
function nice(date: string, time: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${m}.${d}(${DAY[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}) ${time || "00:00"}`;
}
/** 지금(또는 n일 뒤)의 한국 날짜·시간 */
function kstParts(ms: number) {
  const s = new Date(ms + KST).toISOString();
  return { ymd: s.slice(0, 10), hm: s.slice(11, 16) };
}

function blank(now: number, courses: Course[]): Popup {
  const n = kstParts(now);
  const e = kstParts(now + 7 * 86400000);
  return {
    id: 0, title: "", sd: n.ymd, st: n.hm, ed: e.ymd, et: n.hm, noEnd: false, prio: "", pc: true, mo: true,
    page: "home", path: "", courseId: courses[0]?.id ?? null, who: "all", form: "layer", foot: true, close: "x", pos: "c",
    img: null, imgMo: null, link: "", blank: false, width: "320", on: true,
  };
}

/** 상태 자동 계산 — 꺼짐 / 예약(시작 전) / 종료(종료 시각 지남) / 노출 중 */
function stateOf(p: Popup, now: number): [StateName, string] {
  if (!p.on) return ["꺼짐", ""];
  const s = at(p.sd, p.st);
  const e = p.noEnd ? null : at(p.ed, p.et);
  if (s != null && now < s) return ["예약", "blue"];
  if (e != null && now > e) return ["종료", ""];
  return ["노출 중", "mint"];
}
function period(p: Popup) {
  const s = at(p.sd, p.st) != null ? nice(p.sd, p.st) : "-";
  const e = p.noEnd ? "계속" : at(p.ed, p.et) != null ? nice(p.ed, p.et) : "-";
  return `${s} ~ ${e}`;
}
function where(p: Popup, courses: Course[]) {
  const pg =
    p.page === "home" ? "홈 화면"
    : p.page === "all" ? "모든 페이지"
    : p.page === "path" ? `주소 ${p.path || "미입력"}`
    : `강의: ${courses.find((c) => c.id === p.courseId)?.name ?? "미선택"}`;
  const dev = [p.pc ? "PC" : "", p.mo ? "모바일" : ""].filter(Boolean).join("·");
  return `${pg} · ${dev} · ${p.form === "layer" ? "팝업" : "상단 배너"}`;
}
/** 저장 전 확인 — 문제가 없으면 빈 문자열 */
function validate(p: Popup): string {
  const s = at(p.sd, p.st);
  const e = p.noEnd ? null : at(p.ed, p.et);
  if (!p.title.trim()) return "제목을 입력해 주세요.";
  if (!p.img) return "이미지를 올려 주세요.";
  if (s == null) return "시작 날짜를 정해 주세요.";
  if (!p.noEnd && e == null) return "종료 날짜를 정하거나 \"종료일 없이 계속 노출\"을 선택해 주세요.";
  if (e != null && e <= s) return "종료 시각이 시작 시각보다 뒤여야 해요.";
  if (!p.pc && !p.mo) return "대상 기기를 하나 이상 선택해 주세요.";
  if (p.page === "path" && !p.path.trim()) return "노출할 페이지 주소를 입력해 주세요.";
  if (p.page === "course" && p.courseId == null) return "팝업을 띄울 강의를 골라 주세요.";
  if (p.prio && (+p.prio < 1 || +p.prio > 99)) return "우선순위는 1~99 사이로 입력해 주세요.";
  return "";
}

/** 미리보기 이미지 — 브라우저에서 읽은 data URL 이라 next/image 를 쓰지 않는다 */
function Pic({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" />;
}

function Radios<T extends string>({ name, opts, value, onChange }: { name: string; opts: [T, string][]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="pp-opts">
      {opts.map(([v, label]) => (
        <label key={v}>
          <input type="radio" name={name} value={v} checked={value === v} onChange={() => onChange(v)} />
          {label}
        </label>
      ))}
    </div>
  );
}

export default function Popups({ courses, initialNow }: { courses: Course[]; initialNow: number }) {
  const [now, setNow] = useState(initialNow);
  const [list, setList] = useState<Popup[]>([]); // 저장 기능(백엔드) 연결 전이라 늘 비어 있다
  const [filter, setFilter] = useState<Filter>("all");
  const [sure, setSure] = useState<number | null>(null); // "정말 삭제" 단계인 줄
  const [ed, setEd] = useState<Popup | null>(null);
  const [dev, setDev] = useState<"pc" | "mo">("pc");
  const [err, setErr] = useState("");
  const [soon, setSoon] = useState(false); // 저장 준비 중 안내
  const [toast, setToast] = useState("");
  const toastT = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 상태(노출 중·예약·종료)가 시간에 따라 바뀌니 30초마다 현재 시각을 새로 읽는다
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  function say(m: string) {
    setToast(m);
    if (toastT.current) clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(""), 2400);
  }
  const set = (patch: Partial<Popup>) => setEd((p) => (p ? { ...p, ...patch } : p));

  function open(p: Popup) {
    setNow(Date.now());
    setEd(p);
    setErr("");
    setSure(null);
    window.scrollTo(0, 0);
  }
  function close() {
    setEd(null);
    setErr("");
    window.scrollTo(0, 0);
  }

  /* ── 목록 동작 ── */
  function copyOf(p: Popup) {
    const id = Math.max(0, ...list.map((x) => x.id)) + 1;
    setList([{ ...p, id, title: `${p.title} (복사본)`.slice(0, 40), on: false }, ...list]);
    setSure(null);
    say("복제했어요 · 꺼진 상태로 만들었어요");
  }
  function del(p: Popup) {
    if (sure !== p.id) {
      setSure(p.id);
      return;
    }
    setList(list.filter((x) => x.id !== p.id));
    setSure(null);
    say("삭제했어요");
  }
  function toggle(p: Popup) {
    setList(list.map((x) => (x.id === p.id ? { ...x, on: !x.on } : x)));
    setSure(null);
    say(p.on ? "노출을 껐어요" : "노출을 켰어요");
  }

  /* ── 등록 · 수정 동작 ── */
  function upload(slot: "img" | "imgMo", e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = ""; // 같은 파일을 다시 골라도 반영되게
    if (!f) return;
    if (!/^image\//.test(f.type)) {
      say("이미지 파일만 올릴 수 있어요");
      return;
    }
    const r = new FileReader(); // 미리보기용 — 서버로는 아무것도 보내지 않는다
    r.onload = () => {
      set({ [slot]: { url: String(r.result), name: f.name } } as Partial<Popup>);
      say("이미지를 올렸어요");
    };
    r.readAsDataURL(f);
  }
  function save() {
    if (!ed) return;
    const e = validate(ed);
    setErr(e);
    if (e) {
      window.scrollTo(0, 0);
      return;
    }
    setSoon(true); // 저장하는 척하지 않는다 — 화면은 등록 화면 그대로
  }

  const head = (
    <header className="ops-head">
      <p className="ops-eyebrow">사이트</p>
      <h1>팝업 · 프로모션</h1>
      <p className="ops-lead">홈페이지에 뜨는 팝업을 등록해요. 이미지와 기간을 정해 두면 그 시간에 맞춰 자동으로 뜨고 내려가요.</p>
    </header>
  );
  const toastEl = <div className={`toast${toast ? " show" : ""}`} role="status" aria-live="polite">{toast}</div>;

  /* ── 목록 ── */
  if (!ed) {
    const cnt = (k: Filter) => list.filter((p) => k === "all" || stateOf(p, now)[0] === k).length;
    const rows = list.filter((p) => filter === "all" || stateOf(p, now)[0] === filter);
    return (
      <div className="wrap ops">
        {head}
        <div className="pp-top">
          <div className="seg">
            {FILTERS.map((k) => (
              <button key={k} type="button" className={filter === k ? "on" : ""} onClick={() => { setFilter(k); setSure(null); }}>
                {k === "all" ? "전체" : k} {cnt(k)}
              </button>
            ))}
          </div>
          <button className="btn btn-mint" type="button" onClick={() => open(blank(Date.now(), courses))}>+ 팝업 등록</button>
        </div>
        <p className="note"><b>저장 기능 준비 중</b> — 지금은 등록 화면과 미리보기만 확인할 수 있어요.</p>
        <div className="card">
          {rows.length ? (
            rows.map((p) => {
              const [s, tone] = stateOf(p, now);
              return (
                <div key={p.id} className="pp-row">
                  <span className="pp-th" style={p.img ? { backgroundImage: `url("${p.img.url}")` } : undefined} />
                  <div>
                    <b>{p.title}</b>
                    <div className="sub">{where(p, courses)}{p.prio ? ` · 우선순위 ${p.prio}` : ""}</div>
                  </div>
                  <div className="when">{period(p)}</div>
                  <span className={`chip${tone ? ` ${tone}` : ""}`}>{s}</span>
                  <button className="sw" type="button" role="switch" aria-checked={p.on} aria-label="노출 켜기" onClick={() => toggle(p)} />
                  <div className="pp-act">
                    <button className="btn btn-ghost sm" type="button" onClick={() => open({ ...p })}>수정</button>
                    <button className="btn btn-ghost sm" type="button" onClick={() => copyOf(p)}>복제</button>
                    <button className={`btn btn-ghost sm${sure === p.id ? " sure" : ""}`} type="button" onClick={() => del(p)}>
                      {sure === p.id ? "정말 삭제" : "삭제"}
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="empty">
              {list.length ? (
                "이 상태의 팝업이 없어요."
              ) : (
                <>등록한 팝업이 아직 없어요.<br />[+ 팝업 등록]으로 첫 팝업을 만들어 보세요.</>
              )}
            </div>
          )}
        </div>
        <p className="pp-foot">같은 기간에 여러 팝업이 겹치면 우선순위 숫자가 작은 것부터, 숫자가 없으면 먼저 등록한 것부터 보여요.</p>
        {toastEl}
      </div>
    );
  }

  /* ── 등록 · 수정 ── */
  const p = ed;
  const [s] = stateOf(p, now);
  const shown = dev === "pc" ? p.pc : p.mo;
  const im = dev === "mo" && p.imgMo ? p.imgMo : p.img;
  const x = p.close === "none" ? null : <span className="x" title={p.close === "today" ? "오늘 하루 다시 보지 않기" : "닫기"}>×</span>;

  let stage;
  if (p.form === "banner") {
    stage = (
      <div className="pp-ban">
        {im ? <Pic src={im.url} /> : <div className="ph">이미지를 올리면 여기에 보여요</div>}
        {x}
      </div>
    );
  } else {
    // PC 는 1280px 화면 기준 비율로 줄여서, 모바일은 화면 너비에 맞춰 가운데
    const W = Math.max(120, Math.min(1200, +p.width || 320));
    const pct = dev === "pc" ? Math.min(80, (W / 1280) * 100) : 78;
    const pos: CSSProperties =
      dev === "mo" || p.pos === "c"
        ? { left: "50%", top: "50%", transform: "translate(-50%,-50%)" }
        : {
            ...(p.pos[1] === "l" ? { left: "5%" } : { right: "5%" }),
            ...(p.pos[0] === "t" ? { top: "14%" } : { bottom: "6%" }),
          };
    stage = (
      <>
        <div className="pp-dim" />
        <div className="pp-pop" style={{ width: `${pct.toFixed(1)}%`, ...pos }}>
          {im ? <Pic src={im.url} /> : <div className="ph">이미지를 올리면<br />여기에 보여요</div>}
          {x}
          {p.foot && <div className="bar"><span>오늘 하루 보지 않기</span><span>닫기</span></div>}
        </div>
      </>
    );
  }

  let msg;
  if (!p.on) msg = <><b>꺼짐</b> · 저장해도 고객 화면에 뜨지 않아요.</>;
  else if (s === "예약") msg = <><b>예약</b> · {nice(p.sd, p.st)}부터 자동으로 떠요.</>;
  else if (s === "종료") msg = <><b>종료</b> · 종료 시각이 이미 지났어요. 기간을 다시 정해 주세요.</>;
  else msg = <><b>노출 중</b> · 저장하면 바로 떠요.{p.noEnd ? " 끌 때까지 계속 보여요." : at(p.ed, p.et) != null ? ` ${nice(p.ed, p.et)}에 자동으로 내려가요.` : ""}</>;

  const upl = (slot: "img" | "imgMo", i: Img | null) => (
    <>
      <label className={`upl${i ? " has" : ""}`}>
        <input type="file" accept="image/*" onChange={(e) => upload(slot, e)} />
        {i ? (
          <>
            <span className="th" style={{ backgroundImage: `url("${i.url}")` }} />
            <span><b>{i.name}</b><br /><span className="tiny" style={{ marginLeft: 0 }}>클릭해서 다른 이미지로 바꾸기</span></span>
          </>
        ) : (
          <span>클릭해서 이미지 업로드</span>
        )}
      </label>
      {i && <button className="btn btn-ghost sm upl-rm" type="button" onClick={() => set({ [slot]: null } as Partial<Popup>)}>이미지 빼기</button>}
    </>
  );

  return (
    <div className="wrap ops">
      {head}
      <div className="pp-back"><button className="btn btn-ghost sm" type="button" onClick={close}>← 팝업 목록</button></div>
      <div className="pp-grid">
        <div>
          <div className="card">
            <h2>{p.id ? "팝업 수정" : "팝업 등록"}</h2>
            {err && <p className="pp-err" role="alert">{err}</p>}
            <div className="field">
              <label htmlFor="ppTitle">제목 <span className="tiny">관리자만 보는 이름이에요. 고객 화면에는 나오지 않아요</span></label>
              <input className="inp" id="ppTitle" maxLength={40} placeholder="예) 1월 얼리버드 할인 안내" value={p.title} onChange={(e) => set({ title: e.target.value })} />
            </div>
            <div className="field">
              <div className="lbl">노출 기간 <span className="tiny">한국 시간 기준 · 분 단위까지 정할 수 있어요</span></div>
              <div className="pp-when">
                <span>시작</span>
                <input className="inp" type="date" aria-label="시작 날짜" value={p.sd} onChange={(e) => set({ sd: e.target.value })} />
                <input className="inp" type="time" aria-label="시작 시간" value={p.st} onChange={(e) => set({ st: e.target.value })} />
                <span>종료</span>
                <input className="inp" type="date" aria-label="종료 날짜" value={p.ed} disabled={p.noEnd} onChange={(e) => set({ ed: e.target.value })} />
                <input className="inp" type="time" aria-label="종료 시간" value={p.et} disabled={p.noEnd} onChange={(e) => set({ et: e.target.value })} />
              </div>
              <div className="pp-opts" style={{ marginTop: 10 }}>
                <label><input type="checkbox" checked={p.noEnd} onChange={(e) => set({ noEnd: e.target.checked })} />종료일 없이 계속 노출</label>
              </div>
            </div>
            <div className="field">
              <div className="lbl">이미지 <span className="spec">권장 가로 640px 이상 · JPG, PNG</span></div>
              {upl("img", p.img)}
            </div>
            <div className="field">
              <div className="lbl">모바일용 이미지 <span className="tiny">선택 · 비우면 위 이미지를 그대로 써요</span></div>
              {upl("imgMo", p.imgMo)}
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="ppLink">이미지를 눌렀을 때 이동할 주소 <span className="tiny">선택</span></label>
              <input className="inp" id="ppLink" placeholder="예) /classes 또는 https://…" value={p.link} onChange={(e) => set({ link: e.target.value })} />
              <div className="pp-opts" style={{ marginTop: 10 }}>
                <label><input type="checkbox" checked={p.blank} onChange={(e) => set({ blank: e.target.checked })} />새 창에서 열기</label>
              </div>
            </div>
          </div>

          <div className="card">
            <h2>노출 설정</h2>
            <div className="field">
              <div className="lbl">대상 기기</div>
              <div className="pp-opts">
                <label><input type="checkbox" checked={p.pc} onChange={(e) => set({ pc: e.target.checked })} />PC</label>
                <label><input type="checkbox" checked={p.mo} onChange={(e) => set({ mo: e.target.checked })} />모바일</label>
              </div>
            </div>
            <div className="field">
              <div className="lbl">노출 페이지</div>
              <Radios name="ppPage" value={p.page} onChange={(v) => set({ page: v })}
                opts={[["home", "홈 화면"], ["all", "모든 페이지"], ["path", "주소 직접 입력"], ["course", "강의별"]]} />
              {p.page === "path" && (
                <input className="inp" style={{ marginTop: 10 }} placeholder="예) /classes" aria-label="노출할 페이지 주소" value={p.path} onChange={(e) => set({ path: e.target.value })} />
              )}
              {p.page === "course" && (
                <>
                  <select className="inp" style={{ marginTop: 10, maxWidth: "100%" }} aria-label="강의" value={p.courseId ?? ""}
                    onChange={(e) => set({ courseId: e.target.value ? +e.target.value : null })}>
                    {courses.length === 0 && <option value="">등록된 강의가 없어요</option>}
                    {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                  <div className="hint">이 강의의 상세페이지에서만 떠요.</div>
                </>
              )}
            </div>
            <div className="field">
              <div className="lbl">보여줄 대상</div>
              <Radios name="ppWho" value={p.who} onChange={(v) => set({ who: v })} opts={[["all", "모든 방문자"], ["member", "로그인한 회원만"]]} />
            </div>
            <div className="field">
              <div className="lbl">형태</div>
              <div className="seg">
                <button type="button" className={p.form === "layer" ? "on" : ""} onClick={() => set({ form: "layer" })}>팝업</button>
                <button type="button" className={p.form === "banner" ? "on" : ""} onClick={() => set({ form: "banner" })}>상단 배너</button>
              </div>
            </div>
            {p.form === "layer" && (
              <>
                <div className="field">
                  <div className="lbl">PC 팝업 위치와 너비</div>
                  <div className="pp-inline">
                    <select className="inp" aria-label="PC 팝업 위치" value={p.pos} onChange={(e) => set({ pos: e.target.value as Pos })}>
                      {POS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                    <input className="inp" inputMode="numeric" style={{ width: 96 }} aria-label="너비" value={p.width}
                      onChange={(e) => set({ width: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} />
                    <span className="muted">px</span>
                  </div>
                  <div className="hint">모바일에서는 화면 가운데에 화면 너비에 맞춰 떠요.</div>
                </div>
                <div className="field">
                  <div className="lbl">아래쪽 버튼 줄 <span className="tiny">&quot;오늘 하루 보지 않기&quot;와 &quot;닫기&quot;</span></div>
                  <Radios name="ppFoot" value={p.foot ? "1" : "0"} onChange={(v) => set({ foot: v === "1" })} opts={[["1", "표시"], ["0", "표시 안 함"]]} />
                </div>
              </>
            )}
            <div className="field">
              <div className="lbl">오른쪽 위 닫기(×)</div>
              <Radios name="ppClose" value={p.close} onChange={(v) => set({ close: v })}
                opts={[["x", "닫기"], ["today", "오늘 하루 다시 보지 않기"], ["none", "표시 안 함"]]} />
            </div>
            <div className="field">
              <label htmlFor="ppPrio">노출 우선순위 <span className="tiny">선택 · 1~99</span></label>
              <input className="inp" id="ppPrio" inputMode="numeric" style={{ maxWidth: 140 }} placeholder="미지정" value={p.prio}
                onChange={(e) => set({ prio: e.target.value.replace(/[^0-9]/g, "").slice(0, 2) })} />
              <div className="hint">숫자가 작을수록 먼저 보여요. 비워 두면 숫자를 넣은 팝업 뒤에 보여요.</div>
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <div className="lbl">노출</div>
              <div className="pp-inline">
                <button className="sw" type="button" role="switch" aria-checked={p.on} aria-label="노출 켜기" onClick={() => set({ on: !p.on })} />
                <span className="muted">{p.on ? "켜짐 · 기간 안에서만 보여요" : "꺼짐 · 기간과 상관없이 보이지 않아요"}</span>
              </div>
            </div>
          </div>
          <div className="pp-btns">
            <button className="btn btn-mint" type="button" onClick={save}>저장</button>
            <button className="btn btn-ghost" type="button" onClick={close}>취소</button>
          </div>
        </div>

        <div className="pp-side">
          <div className="card">
            <div className="pp-pvhead">
              <h2>미리보기</h2>
              <div className="seg">
                <button type="button" className={dev === "pc" ? "on" : ""} onClick={() => setDev("pc")}>PC</button>
                <button type="button" className={dev === "mo" ? "on" : ""} onClick={() => setDev("mo")}>모바일</button>
              </div>
            </div>
            <div className={`pp-stage ${dev}`}>
              <div className="pp-fake"><i className="h" /><i className="b" /><div className="r"><i /><i />{dev === "pc" && <i />}</div></div>
              {stage}
              {!shown && <div className="pp-off">{dev === "pc" ? "PC" : "모바일"}에서는 보이지 않게 설정돼 있어요</div>}
            </div>
            <div className="pp-status">
              {msg}
              <br />
              {where(p, courses)} · {p.who === "all" ? "모든 방문자" : "로그인한 회원만"}
            </div>
          </div>
        </div>
      </div>

      {soon && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="ppSoonT" onClick={() => setSoon(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3 id="ppSoonT">저장 준비 중</h3>
            <p className="m-sub">입력한 내용은 확인을 마쳤어요.</p>
            <p className="m-body">{SAVE_SOON}</p>
            <div className="modal-actions">
              <button className="btn btn-mint" type="button" autoFocus onClick={() => setSoon(false)}>확인</button>
            </div>
          </div>
        </div>
      )}
      {toastEl}
    </div>
  );
}
