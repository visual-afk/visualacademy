import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getUser } from "@/lib/auth";
import { MAX_REVIEW_IMAGE_BYTES, REVIEW_IMAGE_PREFIX } from "@/lib/reviews";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { IMAGE_BUCKET, IMAGE_TYPES } from "@/lib/uploads";

/** POST /api/me/reviews/upload { contentType, size } — 구매평 사진 1장 업로드용 서명 주소 (내 폴더에만) */
export async function POST(request: NextRequest) {
  const user = await getUser();
  const profile = user ? await getProfile(user.id) : null;
  if (!profile) return NextResponse.json({ error: "로그인이 필요해요" }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { contentType?: string; size?: number } | null;
  const ext = IMAGE_TYPES[b?.contentType ?? ""];
  if (!ext || ext === "gif") return NextResponse.json({ error: "JPG · PNG · WEBP 사진만 올릴 수 있어요" }, { status: 400 });
  if (!(Number(b?.size) > 0 && Number(b?.size) <= MAX_REVIEW_IMAGE_BYTES)) return NextResponse.json({ error: "사진은 5MB 이하로 올려 주세요" }, { status: 400 });
  const path = `${REVIEW_IMAGE_PREFIX}${profile.id}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const storage = getAdminSupabase().storage.from(IMAGE_BUCKET);
  const { data, error } = await storage.createSignedUploadUrl(path);
  if (error) return NextResponse.json({ error: "업로드 주소를 만들지 못했어요" }, { status: 500 });
  return NextResponse.json({ path, token: data.token, publicUrl: storage.getPublicUrl(path).data.publicUrl });
}
