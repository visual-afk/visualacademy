import { NextResponse, type NextRequest } from "next/server";
import { getProfile, getUser } from "@/lib/auth";
import { isRestricted, RESTRICTED_MSG } from "@/lib/restrictions";
import { IMAGE_BUCKET } from "@/lib/uploads";
import {
  addPoints, getOrderForReview, REVIEW_BODY_MAX, REVIEW_BODY_MIN, REVIEW_IMAGE_PREFIX, REVIEW_MAX_IMAGES, REVIEW_POINTS, reviewable, reviewDisplayName,
} from "@/lib/reviews";
import { getAdminSupabase } from "@/lib/supabase/admin";

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * POST /api/me/reviews { orderId, rating, body, images } — 구매평 작성 (주문 1건에 1개) + 적립금 지급.
 * 사진은 /api/me/reviews/upload 로 먼저 올린 내 폴더(reviews/<회원id>/) 주소만 받는다.
 */
export async function POST(request: NextRequest) {
  const user = await getUser();
  const profile = user ? await getProfile(user.id) : null;
  if (!profile) return err("로그인이 필요해요", 401);
  if (await isRestricted(profile.id, "write")) return err(RESTRICTED_MSG.write, 403);
  const b = (await request.json().catch(() => null)) as { orderId?: string; rating?: number; body?: string; images?: string[] } | null;
  if (!b?.orderId) return err("요청 형식이 올바르지 않아요");
  const rating = Number(b.rating);
  const body = String(b.body ?? "").trim();
  if (!(Number.isInteger(rating) && rating >= 1 && rating <= 5)) return err("별점을 골라 주세요");
  if (body.length < REVIEW_BODY_MIN) return err(`구매평은 ${REVIEW_BODY_MIN}자 이상 적어 주세요`);
  if (body.length > REVIEW_BODY_MAX) return err(`구매평은 ${REVIEW_BODY_MAX}자 이내로 적어 주세요`);
  const mine = `/storage/v1/object/public/${IMAGE_BUCKET}/${REVIEW_IMAGE_PREFIX}${profile.id}/`;
  const images = (Array.isArray(b.images) ? b.images : []).map(String).filter(Boolean);
  if (images.length > REVIEW_MAX_IMAGES) return err(`사진은 ${REVIEW_MAX_IMAGES}장까지 올릴 수 있어요`);
  if (images.some((u) => !u.startsWith(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "-") || !u.includes(mine))) return err("사진을 다시 올려 주세요");

  const order = await getOrderForReview(b.orderId, profile.id);
  if (!order) return err("신청 내역을 찾을 수 없어요", 404);
  if (!(await reviewable(order))) return err("수업을 들은 뒤에 구매평을 남길 수 있어요", 409);

  const db = getAdminSupabase();
  const { data: review, error } = await db
    .from("reviews")
    .insert({ class_id: order.class_id, profile_id: profile.id, order_id: order.id, rating, body, images, display_name: reviewDisplayName(profile.name) })
    .select("id")
    .single();
  if (error) return err(error.code === "23505" ? "이 수업은 이미 구매평을 남기셨어요" : "저장하지 못했어요. 잠시 후 다시 시도해주세요.", error.code === "23505" ? 409 : 500);

  const points = images.length ? REVIEW_POINTS.photo : REVIEW_POINTS.text;
  let balance: number | null = null;
  try {
    balance = await addPoints({ profileId: profile.id, delta: points, reason: images.length ? "포토 구매평 적립" : "구매평 적립", actor: "system", orderId: order.id, reviewId: review.id });
  } catch {
    /* 적립이 실패해도 구매평은 남긴다 — 관리자 회원 관리에서 직접 지급 */
  }
  return NextResponse.json({ ok: true, points: balance == null ? 0 : points, balance });
}
