import { NextResponse, type NextRequest } from "next/server";
import { bad, guardAdmin } from "@/lib/adminApi";
import { CONTENT_IMAGE_PREFIX } from "@/lib/pageContent";
import { MAX_POPUP_IMAGE_BYTES, POPUP_IMAGE_PREFIX } from "@/lib/popups";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { IMAGE_BUCKET, IMAGE_TYPES, MAX_IMAGE_BYTES, type ImageSlot } from "@/lib/uploads";

/** 강의 이미지 { classId, slot } · 팝업 이미지 { kind: "popup" } · 디자인 모드 사진 { kind: "content" } */
type Body = { kind?: "class" | "popup" | "content"; classId?: number; slot?: ImageSlot; contentType: string; size: number };

/**
 * POST /api/admin/uploads — 이미지 1장 업로드용 서명 주소 발급.
 * 파일은 브라우저가 Supabase Storage 로 직접 올리고(서버 용량 제한 회피), 끝나면 publicUrl 을 콘텐츠 저장 API 에 넘긴다.
 */
export async function POST(request: NextRequest) {
  const denied = await guardAdmin();
  if (denied) return denied;
  const b = (await request.json().catch(() => null)) as Body | null;
  if (!b) return bad("요청 형식이 올바르지 않아요");
  const popup = b.kind === "popup";
  const content = b.kind === "content";
  if (!popup && !content && (!Number.isInteger(b.classId) || !["thumb", "banner", "detail"].includes(b.slot ?? ""))) return bad("요청 형식이 올바르지 않아요");
  const ext = IMAGE_TYPES[b.contentType];
  if (!ext) return bad("JPG · PNG · WEBP · GIF 이미지만 올릴 수 있어요");
  const max = popup ? MAX_POPUP_IMAGE_BYTES : MAX_IMAGE_BYTES;
  if (!(b.size > 0 && b.size <= max)) return bad(`이미지는 ${max / 1024 / 1024}MB 이하로 올려주세요`);

  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const path = popup
    ? `${POPUP_IMAGE_PREFIX}${stamp}.${ext}`
    : content
      ? `${CONTENT_IMAGE_PREFIX}${stamp}.${ext}`
      : `classes/${b.classId}/${b.slot}-${stamp}.${ext}`;
  const storage = getAdminSupabase().storage.from(IMAGE_BUCKET);
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error) return bad(`업로드 주소를 만들지 못했어요: ${error.message}`, 500);
  return NextResponse.json({ path, token: data.token, publicUrl: storage.getPublicUrl(path).data.publicUrl });
}
