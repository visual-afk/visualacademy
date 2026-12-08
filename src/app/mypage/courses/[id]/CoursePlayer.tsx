"use client";

import Player from "@vimeo/player";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { fileSize, fileTag, totalLabel, type CourseFile } from "@/lib/courseFiles";
import { reachOf, SAVE_EVERY_SEC, type LessonProgress } from "@/lib/lessons";
import type { Course, CourseVideo, WorksheetSync } from "@/lib/vod";
import WorksheetPanel from "./WorksheetPanel";

/** 이만큼(초)까지는 앞으로 넘겨도 건너뛰기로 보지 않는다 (버퍼링·키보드 →) */
const SEEK_SLACK_SEC = 3;

const mmss = (s: number | null | undefined) => (s ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "");

const LOCK = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
    <rect x="5" y="11" width="14" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </svg>
);

/** "PART 1 · 기초 이론" 처럼 적힌 제목에서 앞 번호를 떼어 낸다 (번호는 배지로 따로 보여준다) */
const partName = (t: string) => t.replace(/^\s*part\s*\d+\s*[·.:\-]?\s*/i, "").trim();

function FileBox({ classId, title, sub, files }: { classId: number; title: string; sub?: string; files: CourseFile[] }) {
  if (!files.length) return null;
  return (
    <div className="wv-files">
      <h3>{title}{sub && <small>{sub}</small>}</h3>
      {files.map((f) => {
        const [cls, label] = fileTag(f.name);
        return (
          <div className="fl" key={f.path}>
            <span className={`ft ${cls}`}>{label}</span>
            <span className="fn">{f.name}</span>
            <span className="fs">{f.size ? fileSize(f.size) : ""}</span>
            <a className="btn btn-ghost btn-sm" href={`/api/me/courses/${classId}/files?p=${encodeURIComponent(f.path)}`}>다운로드</a>
          </div>
        );
      })}
    </div>
  );
}

type SaveResult = { pct: number; done: boolean; reach: number; videos: CourseVideo[] | null };

export default function CoursePlayer({ course, worksheets, channelAdded }: { course: Course; worksheets: WorksheetSync; channelAdded: boolean }) {
  const [videos, setVideos] = useState(course.videos);
  const [ws, setWs] = useState(worksheets);
  const [pct, setPct] = useState(worksheets.pct);
  const open = videos.filter((v) => !v.locked);
  const firstUndone = open.find((v) => !course.progress[v.id]?.done)?.id;
  const [currentId, setCurrentId] = useState(
    (course.lastVideoId && open.some((v) => v.id === course.lastVideoId) ? course.lastVideoId : firstUndone) ?? open[0]?.id ?? null,
  );
  const [progress, setProgress] = useState<LessonProgress>(course.progress);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const current = videos.find((v) => v.id === currentId && !v.locked) ?? null;
  const currentIdx = current ? videos.indexOf(current) : -1;
  const next = currentIdx >= 0 ? videos[currentIdx + 1] : undefined;
  const prev = currentIdx > 0 ? videos[currentIdx - 1] : undefined;
  // PART 묶음 — 관리자 영상 구성 순서 그대로 (PART 에 안 들어간 영상은 맨 끝 묶음)
  const known = new Set(course.parts.map((p) => p.id));
  const groups = [
    ...course.parts.map((p) => ({ ...p, videos: videos.filter((v) => v.partId === p.id) })),
    { id: "", title: "", files: [] as CourseFile[], videos: videos.filter((v) => !v.partId || !known.has(v.partId)) },
  ].filter((g) => g.videos.length);
  const multi = groups.length > 1 || Boolean(groups[0]?.title);
  const curGroup = groups.findIndex((g) => g.videos.some((v) => v.id === currentId));
  const group = groups[curGroup];
  // 펼침 상태 — 고르지 않은 PART 는 보는 중인 PART 만 펼친다
  const [openMap, setOpenMap] = useState<Record<number, boolean>>({});
  const isOpen = (i: number) => openMap[i] ?? i === curGroup;
  const allOpen = groups.every((_, i) => isOpen(i));
  // 플레이어 이벤트 안에서 최신 워크시트 상태를 보려고
  const wsRef = useRef(ws);
  useEffect(() => {
    wsRef.current = ws;
  }, [ws]);
  // 이어보기 위치는 강의를 고를 때의 값만 쓴다 (재생 중 저장으로 플레이어를 다시 만들지 않게)
  const startAt = useRef(0);

  useEffect(() => {
    if (!box.current || !current) return;
    const p = progress[current.id];
    startAt.current = p && !p.done ? p.sec : 0;
    let reach = reachOf(p);
    let done = Boolean(p?.done);
    const player = new Player(box.current, {
      url: `https://vimeo.com/${current.vimeoId}${current.vimeoHash ? `/${current.vimeoHash}` : ""}`,
      responsive: true,
      dnt: true,
      // 영상 위 제목(파일명)·업로더 이름·프로필 사진·비메오 로고 숨기기
      title: false,
      byline: false,
      portrait: false,
      vimeo_logo: false,
    });
    let lastSaved = -SAVE_EVERY_SEC;
    let last = { sec: 0, dur: 0 };

    const save = async (sec: number, dur: number) => {
      lastSaved = sec;
      const res = await fetch(`/api/me/courses/${course.classId}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId: current.id, sec, dur }),
        keepalive: true,
      }).catch(() => null);
      if (!res?.ok) return;
      const r = (await res.json().catch(() => null)) as SaveResult | null;
      if (!r) return;
      reach = Math.max(reach, r.reach);
      if (r.done && !done) {
        done = true;
        setNotice(
          current.ws && !wsRef.current.states[current.id]
            ? "영상을 다 봤어요. 아래 워크시트를 내면 다음 강의가 열려요."
            : next ? "이 강의를 완료했어요. 다음 강의가 열렸어요." : "모든 강의를 완료했어요. 수고 많으셨어요!",
        );
      }
      setProgress((pr) => ({ ...pr, [current.id]: { sec: Math.floor(sec), dur: Math.floor(dur), done: Boolean(pr[current.id]?.done) || r.done, reach: r.reach } }));
      if (r.videos) setVideos(r.videos);
      setPct(r.pct);
    };

    player.on("loaded", () => {
      if (startAt.current > 5) player.setCurrentTime(Math.min(startAt.current, reach)).catch(() => {});
    });
    player.on("timeupdate", ({ seconds, duration }) => {
      last = { sec: seconds, dur: duration };
      if (seconds <= reach + SEEK_SLACK_SEC) reach = Math.max(reach, seconds);
      if (Math.abs(seconds - lastSaved) >= SAVE_EVERY_SEC) save(seconds, duration);
    });
    player.on("pause", ({ seconds, duration }) => save(seconds, duration));
    player.on("ended", ({ duration }) => save(duration, duration));
    player.on("error", () => setError("영상을 불러오지 못했어요. 잠시 후 다시 시도하거나 카카오채널로 문의해주세요."));

    return () => {
      if (last.dur > 0) save(last.sec, last.dur);
      player.destroy().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 강의를 바꿀 때만 플레이어를 새로 만든다
  }, [currentId]);

  const onSync = (s: WorksheetSync) => {
    const justSubmitted = current && !ws.states[current.id] && s.states[current.id];
    setWs(s);
    setVideos(s.videos);
    setPct(s.pct);
    if (justSubmitted) setNotice(next ? "워크시트를 냈어요. 다음 강의가 열렸어요." : "워크시트까지 모두 냈어요. 수고 많으셨어요!");
  };

  const pick = (v: CourseVideo) => {
    if (v.locked) return;
    setError("");
    setNotice("");
    setCurrentId(v.id);
  };

  const doneCount = videos.filter((v) => progress[v.id]?.done).length;
  const wsTotal = videos.filter((v) => v.ws).length;

  return (
    <div className="wrap course-wrap">
      <p className="crumb"><Link href="/mypage?tab=online">마이페이지</Link> › 온라인 강의</p>
      <div className="course-head">
        <h1>{course.name}</h1>
        <p>
          {doneCount}/{videos.length}강 완료
          {wsTotal > 0 && <> · 워크시트 {videos.filter((v) => v.ws && ws.states[v.id]).length}/{wsTotal}</>} · {pct}%
          {course.expiresAt && <> · 수강기한 {course.expiresAt.slice(0, 10).replaceAll("-", ".")}까지</>}
        </p>
      </div>

      {videos.length === 0 ? (
        <p className="course-empty">강의 영상을 준비하고 있어요. 등록되면 이곳에서 바로 볼 수 있어요.</p>
      ) : (
        <div className="wv-grid">
          <div className="wv-main">
            <div ref={box} key={currentId ?? ""} className="course-video" />
            {error && <p className="course-error">{error}</p>}
            {current && (
              <div className="wv-vt">
                <p className="wv-part">
                  {multi && group?.title ? `${group.title} · ` : ""}
                  {group ? `${group.videos.indexOf(current) + 1}/${group.videos.length}번째 영상` : ""}
                </p>
                <h2>{current.title}</h2>
              </div>
            )}
            <div className="wv-actions">
              <button type="button" className="btn btn-ghost" disabled={!prev || prev.locked} onClick={() => prev && pick(prev)}>이전 영상</button>
              <button type="button" className="btn btn-ghost" disabled={!next || next.locked} onClick={() => next && pick(next)}>다음 영상</button>
            </div>
            {notice && (
              <div className="course-notice">
                <p>{notice}</p>
                {next && !next.locked && progress[current?.id ?? ""]?.done && (!current?.ws || ws.states[current.id]) && (
                  <button type="button" className="btn btn-mint" onClick={() => pick(next)}>다음 강의 보기</button>
                )}
              </div>
            )}
            {current?.ws && (
              <WorksheetPanel
                classId={course.classId}
                video={current}
                watched={Boolean(progress[current.id]?.done)}
                email={ws.email}
                state={ws.states[current.id]}
                channelAdded={channelAdded}
                onSync={onSync}
              />
            )}
            {current && <FileBox classId={course.classId} title="이 영상 자료" sub="워크시트 · PPT" files={current.files ?? []} />}
            {group && <FileBox classId={course.classId} title={multi && group.title ? "이 파트 자료" : "강의 자료"} files={group.files} />}
          </div>

          <aside className="wv-side">
            {groups.length > 1 && (
              <div className="pt-tools">
                <span>총 {groups.length}개 PART · {videos.length}강</span>
                <button type="button" onClick={() => setOpenMap(Object.fromEntries(groups.map((_, i) => [i, !allOpen])))}>{allOpen ? "모두 접기" : "모두 펼치기"}</button>
              </div>
            )}
            <div className="wv-prog">
              <p>진도 <span>{doneCount} / {videos.length}강 완료</span></p>
              <div className="wv-bar"><i style={{ width: `${Math.round((doneCount / videos.length) * 100)}%` }} /></div>
            </div>
            {groups.map((g, gi) => {
              const d = g.videos.filter((v) => progress[v.id]?.done).length;
              const all = d === g.videos.length;
              const now = gi === curGroup;
              const todo = d === 0 && !now;
              const open = isOpen(gi) || !multi;
              const sec = g.videos.reduce((n, v) => n + (v.durationSec ?? 0), 0);
              return (
                <div key={g.id || `g${gi}`}>
                  {multi && (
                    <button
                      type="button"
                      className={`pt-h${open ? " open" : ""}${now ? " now" : ""}${all ? " all" : ""}${todo ? " todo" : ""}`}
                      aria-expanded={open}
                      onClick={() => setOpenMap((m) => ({ ...m, [gi]: !isOpen(gi) }))}
                    >
                      <span className="pn">PART {gi + 1}</span>
                      <span className="pb">
                        <b>{partName(g.title) || g.title || "기타 영상"}{now && <i className="nowtag">보는 중</i>}</b>
                        <small>{g.videos.length}강{sec > 0 ? ` · ${totalLabel(sec)}` : ""}</small>
                        <span className="pbar"><i style={{ width: `${Math.round((d / g.videos.length) * 100)}%` }} /></span>
                      </span>
                      <em>{all ? "완료" : todo ? "시작 전" : `${d}/${g.videos.length}`}</em>
                    </button>
                  )}
                  <div className={`pt-list${open ? " open" : ""}${multi ? " sub" : ""}`}>
                    {g.videos.map((v, vi) => {
                      const p = progress[v.id];
                      const done = Boolean(p?.done);
                      const wsLeft = done && v.ws && !ws.states[v.id];
                      return (
                        <button
                          key={v.id}
                          type="button"
                          className={`vd${done ? " done" : ""}${v.id === currentId ? " cur" : ""}${v.locked ? " locked" : ""}`}
                          disabled={v.locked}
                          title={v.locked ? "앞 강의를 끝까지 보고 워크시트까지 내면 열려요" : undefined}
                          onClick={() => pick(v)}
                        >
                          <span className="no">{v.locked ? LOCK : done ? "✓" : ""}</span>
                          <span className="ln2">{vi + 1}강</span>
                          <span className="tt">{v.title}</span>
                          <span className="ln">
                            {wsLeft ? <i className="clip amber">워크시트 남음</i> : v.files?.length ? <i className="clip">자료 {v.files.length}</i> : null}
                            {!done && p?.sec ? `${mmss(p.sec)} 시청` : mmss(v.durationSec)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </aside>
        </div>
      )}
    </div>
  );
}
