/* 구매평 + 적립금 — 서버 전용 (서비스 롤) */
import { maskName } from "./classAsks";
import { getAdminSupabase } from "./supabase/admin";
import type { Review } from "./types";

/** 구매평 적립금 — 글 1,000원 / 사진 포함 1,500원 (backend-todo 마이페이지 12.04) */
export const REVIEW_POINTS = { text: 1000, photo: 1500 } as const;
export const REVIEW_BODY_MIN = 10;
export const REVIEW_BODY_MAX = 1000;
export const REVIEW_MAX_IMAGES = 3;
export const REVIEW_IMAGE_PREFIX = "reviews/";
export const MAX_REVIEW_IMAGE_BYTES = 5 * 1024 * 1024;

const kstDay = (iso: string) => new Date(Date.parse(iso) + 9 * 3600 * 1000).toISOString().slice(0, 10);
const kstToday = () => kstDay(new Date().toISOString());

type OrderForReview = {
  id: string; profile_id: string; class_id: number; status: string; session_date: string | null;
  classes: { type: string; date: string | null } | null;
};

/**
 * 구매평을 쓸 수 있는 주문인지 — 수업을 들은 뒤에만.
 * 오프라인: 수강완료이거나, 수강확정이고 수업일(고른 날짜 또는 개강일)이 오늘 이전 / 온라인: 영상을 재생한 수강권이 있으면
 */
export async function reviewable(o: OrderForReview): Promise<boolean> {
  if (!["수강확정", "수강완료"].includes(o.status)) return false;
  if (o.classes?.type === "online") {
    const { data } = await getAdminSupabase()
      .from("enrollments")
      .select("started_at")
      .eq("profile_id", o.profile_id)
      .eq("class_id", o.class_id)
      .maybeSingle();
    return Boolean(data?.started_at);
  }
  if (o.status === "수강완료") return true;
  const day = o.session_date ?? o.classes?.date;
  return Boolean(day && day < kstToday());
}

export async function getOrderForReview(orderId: string, profileId: string): Promise<OrderForReview | null> {
  const { data } = await getAdminSupabase()
    .from("orders")
    .select("id, profile_id, class_id, status, session_date, classes(type, date)")
    .eq("id", orderId)
    .eq("profile_id", profileId)
    .maybeSingle();
  return (data as unknown as OrderForReview | null) ?? null;
}

/** 회원의 적립금 잔액 */
export async function pointBalance(profileId: string): Promise<number> {
  const { data } = await getAdminSupabase().from("profile_points").select("balance").eq("profile_id", profileId).maybeSingle();
  return data?.balance ?? 0;
}

/** 적립·차감 (잔액보다 많이 차감하면 에러 'insufficient_points') */
export async function addPoints(p: { profileId: string; delta: number; reason: string; actor: string; orderId?: string | null; reviewId?: string | null }) {
  const { data, error } = await getAdminSupabase().rpc("add_points", {
    p_profile: p.profileId, p_delta: p.delta, p_reason: p.reason, p_actor: p.actor, p_order: p.orderId ?? null, p_review: p.reviewId ?? null,
  });
  if (error) throw new Error(error.message.includes("insufficient_points") ? "적립금 잔액보다 많이 차감할 수 없어요" : error.message);
  return data as number;
}

/** 강의 상세에 보여줄 구매평 (숨김 제외, 최근 순) */
export async function classReviews(classId: number): Promise<Review[]> {
  const { data } = await getAdminSupabase()
    .from("reviews")
    .select("display_name, body, rating, images, created_at")
    .eq("class_id", classId)
    .eq("hidden", false)
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((r) => ({
    name: r.display_name as string,
    text: r.body as string,
    rating: r.rating as number,
    date: kstDay(r.created_at as string),
    ...((r.images as string[])?.length ? { images: r.images as string[] } : {}),
  }));
}

export const reviewDisplayName = (name: string | null) => maskName(name ?? "");
