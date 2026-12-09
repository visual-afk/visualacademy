import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { FILE_BUCKET, MAX_FILE_BYTES } from "@/lib/courseFiles";
import { getAdminSupabase } from "@/lib/supabase/admin";

const ALLOWED = /\.(pdf|pptx?|docx?|xlsx?|hwpx?|zip|png|jpe?g)$/i;

/**
 * POST /api/admin/classes/:id/files { name, size } — 강의 자료 1개 업로드용 서명 주소 발급 (비공개 버킷 class-files).
 * 브라우저가 Storage 로 직접 올리고, 받은 path 를 영상 구성 저장(PUT …/videos)에 같이 넘긴다.
 */
export async function POST(request: NextRequest, { params }: RouteContext<"/api/admin/classes/[id]/files">) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const classId = Number((await params).id);
  const b = (await request.json().catch(() => null)) as { name?: string; size?: number } | null;
  const name = (b?.name ?? "").trim();
  if (!Number.isInteger(classId) || !name) return bad("요청 형식이 올바르지 않아요");
  if (!ALLOWED.test(name)) return bad("PDF · PPT · 워드 · 엑셀 · 한글 · ZIP · 이미지 파일만 올릴 수 있어요");
  if (!(Number(b?.size) > 0 && Number(b?.size) <= MAX_FILE_BYTES)) return bad(`자료는 ${MAX_FILE_BYTES / 1024 / 1024}MB 이하로 올려주세요`);

  // 저장 경로는 영문·숫자만 (한글 파일 이름은 화면용 name 으로 따로 둔다)
  const ext = name.split(".").pop()!.toLowerCase();
  const path = `classes/${classId}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { data, error } = await getAdminSupabase().storage.from(FILE_BUCKET).createSignedUploadUrl(path);
  if (error) return bad(`업로드 주소를 만들지 못했어요 (0020 SQL 로 class-files 버킷을 만들었는지 확인): ${error.message}`, 500);
  return NextResponse.json({ path, token: data.token });
}
