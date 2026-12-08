import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { asFiles, FILE_BUCKET, type CourseFile } from "@/lib/courseFiles";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { parseVimeo } from "@/lib/vod";

type VideoIn = { id?: string; title: string; url: string; ws?: string; wsPart?: string | number; wsLecture?: string | number; part?: number; files?: unknown };
type PartIn = { id?: string; title?: string; files?: unknown };
/** parts 가 없으면 예전 요청 (PART·자료 없이 영상만) */
type Body = { videos: VideoIn[]; parts?: PartIn[] };

const UUID = /^[0-9a-f-]{36}$/i;

/** 붙일 워크시트 — 2000플랜은 파트(1~)·강(1~), 오토사장반은 파트(0~9) */
function parseWs(v: VideoIn): { ws_source: string | null; ws_part: number | null; ws_lecture: number | null } | string {
  if (!v.ws) return { ws_source: null, ws_part: null, ws_lecture: null };
  const part = Number(v.wsPart), lecture = Number(v.wsLecture);
  if (v.ws === "2000plan") {
    if (!(Number.isInteger(part) && part >= 1 && part <= 20) || !(Number.isInteger(lecture) && lecture >= 1 && lecture <= 30)) return "2000플랜 워크시트의 파트·강 번호를 확인해주세요";
    return { ws_source: "2000plan", ws_part: part, ws_lecture: lecture };
  }
  if (v.ws === "autoceo") {
    if (!(Number.isInteger(part) && part >= 0 && part <= 9) || String(v.wsPart ?? "") === "") return "오토사장반 워크시트의 파트 번호(0~9)를 확인해주세요";
    return { ws_source: "autoceo", ws_part: part, ws_lecture: null };
  }
  return "워크시트 종류를 확인해주세요";
}

/** 이 강의 폴더 안의 파일만 받는다 (다른 강의 자료 경로를 끼워 넣지 못하게) */
const ownFiles = (classId: number, v: unknown): CourseFile[] => asFiles(v).filter((f) => f.path.startsWith(`classes/${classId}/`));

/**
 * PUT /api/admin/classes/:id/videos — 영상 구성을 통째로 저장 (순서 = 배열 순서).
 * 기존 id 는 유지해 진도가 끊기지 않게 한다. parts 를 보내면 PART·자료까지 저장한다 (0020 SQL 필요).
 */
export async function PUT(request: NextRequest, { params }: RouteContext<"/api/admin/classes/[id]/videos">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const classId = Number((await params).id);
  const b = (await request.json().catch(() => null)) as Body | null;
  if (!Array.isArray(b?.videos)) return bad("요청 형식이 올바르지 않아요");
  let withParts = Array.isArray(b.parts);

  const parts = (b.parts ?? []).map((p, i) => ({
    id: p.id && UUID.test(p.id) ? p.id : crypto.randomUUID(),
    class_id: classId,
    sort_order: i,
    title: (p.title ?? "").trim().slice(0, 80),
    files: ownFiles(classId, p.files),
  }));

  const rows = [];
  for (const [i, v] of b.videos.entries()) {
    const title = (v.title ?? "").trim();
    const parsed = parseVimeo(v.url ?? "");
    if (!title) return bad(`${i + 1}번째 영상 제목을 입력해주세요`);
    if (!parsed) return bad(`${i + 1}번째 영상(${title})의 Vimeo 주소를 확인해주세요`);
    // 새 줄도 id 를 여기서 정한다 (bulk upsert 는 빠진 열을 null 로 채운다)
    const id = v.id && UUID.test(v.id) ? v.id : crypto.randomUUID();
    const ws = parseWs(v);
    if (typeof ws === "string") return bad(`${i + 1}번째 영상: ${ws}`);
    const extra = withParts ? { part_id: parts[Number(v.part)]?.id ?? null, files: ownFiles(classId, v.files) } : {};
    rows.push({ id, class_id: classId, sort_order: i, title, vimeo_id: parsed.id, vimeo_hash: parsed.hash, ...ws, ...extra });
  }
  if (withParts && parts.length > 1 && parts.some((p) => !p.title)) return bad("PART 제목을 모두 적어주세요");

  const db = getAdminSupabase();
  const { data: cls } = await db.from("classes").select("type").eq("id", classId).maybeSingle();
  if (!cls) return bad("클래스를 찾을 수 없어요", 404);
  if (cls.type !== "online") return bad("온라인 클래스만 강의 영상을 등록할 수 있어요");

  // 지우기 전에 지금 붙어 있는 자료 경로를 모아 둔다 (저장 후 빠진 파일은 버킷에서도 지운다)
  const before = new Set<string>();
  if (withParts) {
    const [{ data: oldV }, { data: oldP, error: pErr }] = await Promise.all([
      db.from("class_videos").select("files").eq("class_id", classId),
      db.from("class_parts").select("files").eq("class_id", classId),
    ]);
    if (pErr) {
      // 0020 SQL 전: PART·자료를 안 쓰는 저장(제목 없는 묶음 1개 이하, 자료 0개)은 예전처럼 영상만 저장한다
      const plain = parts.length <= 1 && parts.every((p) => !p.title && !p.files.length) && rows.every((r) => !("files" in r) || !(r.files as CourseFile[]).length);
      if (!plain) return bad("PART·자료 저장 준비가 아직 안 됐어요 — 0020 SQL(class_parts)을 먼저 실행해주세요", 500);
      withParts = false;
      parts.length = 0;
      for (const r of rows) {
        delete (r as { part_id?: unknown }).part_id;
        delete (r as { files?: unknown }).files;
      }
    }
    for (const r of [...(oldV ?? []), ...(oldP ?? [])]) for (const f of asFiles(r.files)) before.add(f.path);
  }

  // 영상 → PART 순서로 정리 (영상이 PART 를 가리키므로 PART 는 영상 저장 전에 만들고, 안 쓰는 PART 는 마지막에 지운다)
  if (withParts && parts.length) {
    const { error } = await db.from("class_parts").upsert(parts);
    if (error) return bad(`PART 를 저장하지 못했어요: ${error.message}`, 500);
  }
  const keep = rows.map((r) => r.id);
  const del = db.from("class_videos").delete().eq("class_id", classId);
  const { error: delErr } = keep.length ? await del.not("id", "in", `(${keep.join(",")})`) : await del;
  if (delErr) return bad(`저장하지 못했어요: ${delErr.message}`, 500);
  if (rows.length) {
    const { error } = await db.from("class_videos").upsert(rows);
    if (error) return bad(`저장하지 못했어요: ${error.message}`, 500);
  }
  if (withParts) {
    const delP = db.from("class_parts").delete().eq("class_id", classId);
    const { error } = parts.length ? await delP.not("id", "in", `(${parts.map((p) => p.id).join(",")})`) : await delP;
    if (error) return bad(`안 쓰는 PART 를 지우지 못했어요: ${error.message}`, 500);
    const now = new Set([...parts.flatMap((p) => p.files), ...rows.flatMap((r) => ("files" in r ? (r.files as CourseFile[]) : []))].map((f) => f.path));
    const gone = [...before].filter((p) => !now.has(p));
    if (gone.length) await db.storage.from(FILE_BUCKET).remove(gone).catch(() => null);
  }
  return NextResponse.json({ ok: true });
}
