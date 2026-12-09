import "server-only";
import { asFiles, type CourseFile } from "./courseFiles";
import { coursePct, DONE_RATIO, nextReach, unlockedIds, type LessonProgress } from "./lessons";
import { notifyMilestone } from "./nudges";
import { getAdminSupabase } from "./supabase/admin";
import { isRestricted } from "./restrictions";
import { ensure2000User, getWsStates, markSiteMember, twokplanConfigured, worksheetIdentity, wsKey, type WsLink, type WsState } from "./twokplan";

/*
 * 온라인 강의 (Vimeo 비공개 영상). 영상 주소는 수강권한·기한을 서버에서 확인한 뒤에만 내려준다.
 * Vimeo 쪽에서는 영상마다 "임베드 허용 도메인"을 아카데미 도메인으로 제한해 둔다.
 */

/** ws = 이 강의 뒤에 붙는 기존 워크시트 (2000플랜 파트·강 / 오토사장반 파트) · partId = 속한 PART (0020 전엔 null) · files = 이 영상 자료 */
export type ClassVideo = {
  id: string;
  title: string;
  vimeoId: string;
  vimeoHash: string | null;
  durationSec: number | null;
  ws: WsLink | null;
  partId: string | null;
  files: CourseFile[];
};
/** PART — 제목이 빈 PART 하나뿐이면 "PART 없이 영상만" 강의 (그 PART 의 자료 = 강의 자료) */
export type ClassPart = { id: string; title: string; files: CourseFile[] };
export type { LessonProgress } from "./lessons";
/** 잠긴 강의는 영상 주소를 빼고 내려준다 */
export type CourseVideo = ClassVideo & { locked: boolean };

/** vimeo.com/123 · vimeo.com/123/abcdef · player.vimeo.com/video/123?h=abcdef · 123 → { id, hash } */
export function parseVimeo(input: string): { id: string; hash: string | null } | null {
  const s = input.trim();
  if (/^\d{5,12}$/.test(s)) return { id: s, hash: null };
  let u: URL;
  try {
    u = new URL(/^https?:\/\//.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  if (!/(^|\.)vimeo\.com$/.test(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  const i = parts.findIndex((p) => /^\d{5,12}$/.test(p));
  if (i < 0) return null;
  const hash = u.searchParams.get("h") ?? (parts[i + 1] && /^[0-9a-f]{6,20}$/i.test(parts[i + 1]) ? parts[i + 1] : null);
  return { id: parts[i], hash };
}

type VideoRow = {
  id: string; title: string; vimeo_id: string; vimeo_hash: string | null; duration_sec: number | null;
  ws_source: WsLink["source"] | null; ws_part: number | null; ws_lecture: number | null; part_id?: string | null; files?: unknown;
};
const BASE_COLS = "id, title, vimeo_id, vimeo_hash, duration_sec, ws_source, ws_part, ws_lecture";

/** 0020(PART·자료) SQL 을 아직 안 돌렸으면 열이 없어서 실패한다 — 그땐 예전 열만 읽는다 */
const missingSchema = (e: { code?: string; message?: string } | null) =>
  !!e && (e.code === "42703" || e.code === "42P01" || e.code === "PGRST200" || e.code === "PGRST205" || /part_id|files|class_parts/.test(e.message ?? ""));

export async function getClassVideos(classId: number): Promise<ClassVideo[]> {
  const db = getAdminSupabase();
  const pick = (cols: string) => db.from("class_videos").select(cols).eq("class_id", classId).order("sort_order").returns<VideoRow[]>();
  let res = await pick(`${BASE_COLS}, part_id, files`);
  if (missingSchema(res.error)) res = await pick(BASE_COLS);
  if (res.error) throw new Error(`강의 영상 조회 실패: ${res.error.message}`);
  return (res.data ?? []).map((v) => ({
    id: v.id,
    title: v.title,
    vimeoId: v.vimeo_id,
    vimeoHash: v.vimeo_hash,
    durationSec: v.duration_sec,
    ws: v.ws_source && v.ws_part != null ? { source: v.ws_source, part: v.ws_part, lecture: v.ws_lecture } : null,
    partId: v.part_id ?? null,
    files: asFiles(v.files),
  }));
}

/** PART 목록 (순서대로) — 0020 전이거나 PART 를 안 만든 강의는 빈 배열 */
export async function getClassParts(classId: number): Promise<ClassPart[]> {
  const { data, error } = await getAdminSupabase().from("class_parts").select("id, title, files").eq("class_id", classId).order("sort_order");
  if (error) {
    if (missingSchema(error)) return [];
    throw new Error(`강의 PART 조회 실패: ${error.message}`);
  }
  return (data ?? []).map((p) => ({ id: p.id, title: p.title ?? "", files: asFiles(p.files) }));
}

/** PART 순서대로 영상을 묶는다. PART 가 없거나 PART 에 안 들어간 영상은 제목 없는 묶음으로 */
export function groupByPart<V extends { partId: string | null }>(parts: ClassPart[], videos: V[]): (ClassPart & { videos: V[] })[] {
  const known = new Set(parts.map((p) => p.id));
  const groups = parts.map((p) => ({ ...p, videos: videos.filter((v) => v.partId === p.id) }));
  const loose = videos.filter((v) => !v.partId || !known.has(v.partId));
  if (loose.length) groups.push({ id: "", title: "", files: [], videos: loose });
  return groups.filter((g) => g.videos.length || g.files.length || g.title);
}

export type Course = {
  enrollmentId: string;
  classId: number;
  name: string;
  expiresAt: string | null;
  videos: CourseVideo[];
  /** PART 목록 (수강 화면 오른쪽 묶음 · PART 자료) — 비어 있으면 영상만 한 줄로 */
  parts: ClassPart[];
  progress: LessonProgress;
  lastVideoId: string | null;
  unlockAll: boolean;
  startedAt: string | null;
  completedAt: string | null;
  /** 워크시트를 낸 강의 id (2000플랜 DB 확인 결과를 담아 둔 것 — refreshWorksheets) */
  wsDone: string[];
  /** 지금까지 저장된 진도 % (이정표 알림 — 50% · 완강 — 을 넘는 순간을 알려고) */
  pct: number;
};

export type CourseAccess = { ok: true; course: Course } | { ok: false; reason: "none" | "expired" | "restricted" };

/** 잠금 상태 다시 계산 — 잠긴 강의는 vimeoId 를 비운다 */
function withLocks(videos: ClassVideo[], progress: LessonProgress, unlockAll: boolean, wsDone: string[]): CourseVideo[] {
  // 2000플랜 DB 연결 전(env 없음)에는 워크시트로 막지 않는다 — 확인할 방법이 없어 영영 못 넘어가게 되므로
  const gate = twokplanConfigured();
  const wsPending = (id: string) => gate && Boolean(videos.find((v) => v.id === id)?.ws) && !wsDone.includes(id);
  const open = unlockedIds(videos.map((v) => v.id), progress, unlockAll, wsPending);
  return videos.map((v) => (open.has(v.id) ? { ...v, locked: false } : { ...v, vimeoId: "", vimeoHash: null, files: [], locked: true }));
}

/** 내 수강권한 확인 — 없거나 기한이 지났으면 영상을 주지 않는다 */
export async function getMyCourse(profileId: string, classId: number): Promise<CourseAccess> {
  const { data: en } = await getAdminSupabase()
    .from("enrollments")
    .select("id, expires_at, progress, lesson_progress, last_video_id, unlock_all, started_at, completed_at, ws_done, classes(name)")
    .eq("profile_id", profileId)
    .eq("class_id", classId)
    .maybeSingle();
  if (!en) return { ok: false, reason: "none" };
  if (await isRestricted(profileId, "watch")) return { ok: false, reason: "restricted" };
  if (en.expires_at && new Date(en.expires_at) < new Date()) return { ok: false, reason: "expired" };
  const progress = (en.lesson_progress ?? {}) as LessonProgress;
  const wsDone = (en.ws_done ?? []) as string[];
  return {
    ok: true,
    course: {
      enrollmentId: en.id,
      classId,
      name: (en.classes as unknown as { name: string } | null)?.name ?? "",
      expiresAt: en.expires_at,
      videos: withLocks(await getClassVideos(classId), progress, en.unlock_all, wsDone),
      parts: await getClassParts(classId),
      progress,
      lastVideoId: en.last_video_id,
      unlockAll: en.unlock_all,
      startedAt: en.started_at,
      completedAt: en.completed_at,
      wsDone,
      pct: en.progress ?? 0,
    },
  };
}

const pctOf = (videos: ClassVideo[], progress: LessonProgress, wsDone: string[]) =>
  coursePct(videos.map((v) => v.id), progress, videos.filter((v) => v.ws).length, videos.filter((v) => v.ws && wsDone.includes(v.id)).length);

/** 남은 할 일 수 — 안 본 영상 + 안 낸 워크시트 */
const remainingOf = (videos: ClassVideo[], progress: LessonProgress, wsDone: string[]) =>
  videos.filter((v) => !progress[v.id]?.done).length + videos.filter((v) => v.ws && !wsDone.includes(v.id)).length;

/** 진도가 50% · 100% 를 넘는 순간 한 번 축하 알림 (notifyOnce 라 다시 넘어도 안 나감) */
async function milestones(course: Course, pct: number, origin: string | undefined, remaining: number) {
  if (!origin) return;
  if (pct >= 100 && !course.completedAt) await notifyMilestone(course.enrollmentId, "done", origin);
  else if (course.pct < 50 && pct >= 50) await notifyMilestone(course.enrollmentId, "half", origin, remaining);
}

/**
 * 플레이어가 주기적으로 보내는 시청 위치 저장.
 * 잠긴 강의는 저장하지 않고, 완료는 건너뛰지 않고 본 위치(reach)로만 판단한다. 완료는 한 번 되면 되돌리지 않는다.
 */
export async function saveProgress(course: Course, videoId: string, sec: number, dur: number, origin?: string) {
  const video = course.videos.find((v) => v.id === videoId);
  if (!video) return null;
  if (video.locked) return { locked: true as const };
  // 길이는 한 번 알게 되면 DB 값을 믿는다 (요청의 dur 를 줄여서 완료를 만드는 것 방지)
  const len = video.durationSec ?? dur;
  const prev = course.progress[videoId];
  const now = Date.now();
  const reach = Math.floor(nextReach(prev, Math.min(sec, len), now));
  const done = Boolean(prev?.done) || (len > 0 && reach >= len * DONE_RATIO);
  const progress: LessonProgress = { ...course.progress, [videoId]: { sec: Math.floor(sec), dur: Math.floor(len), done, reach, at: now } };
  const pct = pctOf(course.videos, progress, course.wsDone);

  const at = new Date(now).toISOString();
  const db = getAdminSupabase();
  await db
    .from("enrollments")
    .update({
      lesson_progress: progress,
      last_video_id: videoId,
      last_position_sec: Math.floor(sec),
      progress: pct,
      last_watched_at: at,
      ...(course.startedAt ? {} : { started_at: at }),
      ...(pct === 100 && !course.completedAt ? { completed_at: at } : {}),
    })
    .eq("id", course.enrollmentId);
  if (!video.durationSec && dur > 0) await db.from("class_videos").update({ duration_sec: Math.round(dur) }).eq("id", videoId);
  await milestones(course, pct, origin, remainingOf(course.videos, progress, course.wsDone));
  // 방금 완료돼서 열린 다음 강의는 영상 주소를 같이 보내준다 (플레이어가 새로고침 없이 이어서 재생)
  const next = done && !prev?.done ? withLocks(await getClassVideos(course.classId), progress, course.unlockAll, course.wsDone) : null;
  return { locked: false as const, pct, done, reach, videos: next };
}

/* ── 기존 워크시트(2000플랜 · 오토사장반) 연결 ── */

export type WorksheetSync = {
  /** 워크시트에서 이 회원을 구분하는 이메일 (묻지 않는다 — twokplan.worksheetIdentity). 위젯에 미리 넣는다 */
  email: string;
  /** 강의 id → 낸 워크시트 상태 */
  states: Record<string, WsState>;
  videos: CourseVideo[];
  pct: number;
  /** 2000플랜 DB 연결이 아직 안 됐으면 false (env 없음) */
  connected: boolean;
};

/**
 * 워크시트 제출 여부를 2000플랜 DB 에서 다시 확인해 잠금·진도에 반영한다 — 강의 화면을 열 때와 위젯에서 제출했을 때 부른다.
 * 2000플랜 위젯이 이메일을 확인할 수 있게 수강생 등록(만료일 동기화)도 여기서 한다.
 */
export async function refreshWorksheets(
  course: Course,
  profile: { id: string; name: string | null; email: string | null; shop: string | null },
  origin?: string,
): Promise<WorksheetSync> {
  const email = worksheetIdentity(profile);
  const all = await getClassVideos(course.classId);
  const linked = all.filter((v) => v.ws);
  const base = { email, states: {}, videos: course.videos, pct: pctOf(all, course.progress, course.wsDone), connected: twokplanConfigured() };
  if (!linked.length || !base.connected) return base;

  // 사이트 회원 표시 — 채점 서버가 메일 대신 사이트에 알리고(알림톡), 결과는 강의 화면에서 본다
  await markSiteMember(email, profile.id).catch((e) => console.error("[2000plan] site_members", (e as Error).message));
  if (linked.some((v) => v.ws!.source === "2000plan")) {
    await ensure2000User(email, profile.name, course.expiresAt, profile.shop).catch((e) => console.error("[2000plan] 등록 실패", (e as Error).message));
  }
  let byKey: Record<string, WsState>;
  try {
    byKey = await getWsStates(email, linked.map((v) => v.ws!));
  } catch (e) {
    console.error("[2000plan] 제출 확인 실패", (e as Error).message);
    return base;
  }
  const states: Record<string, WsState> = {};
  for (const v of linked) if (byKey[wsKey(v.ws!)]) states[v.id] = byKey[wsKey(v.ws!)];
  // 한 번 낸 워크시트는 다시 잠그지 않는다 (이메일을 바꿔도 이미 열린 강의는 그대로)
  const wsDone = [...new Set([...course.wsDone, ...Object.keys(states)])].filter((id) => linked.some((v) => v.id === id));
  const pct = pctOf(all, course.progress, wsDone);
  const changed = wsDone.length !== course.wsDone.length || wsDone.some((id) => !course.wsDone.includes(id));
  if (changed) {
    await getAdminSupabase()
      .from("enrollments")
      .update({ ws_done: wsDone, progress: pct, ...(pct === 100 && !course.completedAt ? { completed_at: new Date().toISOString() } : {}) })
      .eq("id", course.enrollmentId);
    await milestones(course, pct, origin, remainingOf(all, course.progress, wsDone));
  }
  return { email, states, videos: changed ? withLocks(all, course.progress, course.unlockAll, wsDone) : course.videos, pct, connected: true };
}
