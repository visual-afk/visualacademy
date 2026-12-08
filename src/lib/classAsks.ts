/* 강의 문의 (강의 상세 → '강의 문의' 탭) — 서버 전용. inquiries 테이블의 source='class' 행 */
import { getAdminSupabase } from "./supabase/admin";
import type { InquiryTopic } from "./types";

export const ASK_TOPICS: InquiryTopic[] = ["수업 내용", "일정·장소", "결제·환불", "준비물", "기타"];
export const ASK_NAME_MAX = 20;
export const ASK_BODY_MAX = 1000;

/** 고객 화면에 내려보내는 문의 한 건 — 남의 비공개 문의는 내용·답변을 아예 넣지 않는다 */
export type PublicAsk = {
  id: string;
  date: string; // YYYY.MM.DD (KST)
  name: string; // 김○○
  topic: InquiryTopic | null;
  isPrivate: boolean;
  mine: boolean;
  answered: boolean;
  body: string | null; // null = "비공개 문의입니다"
  reply: string | null;
  repliedAt: string | null;
};

/** 김민지 → 김○○, 홍길 → 홍○, 한 글자는 그대로 + ○ */
export function maskName(name: string): string {
  const n = name.trim();
  if (!n) return "고객";
  return n[0] + "○".repeat(Math.max(1, Math.min(n.length - 1, 3)));
}

const kstDate = (iso: string) => new Date(Date.parse(iso) + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, ".");

type Row = {
  id: string;
  created_at: string;
  topic: InquiryTopic | null;
  is_private: boolean;
  profile_id: string | null;
  reply: string | null;
  replied_at: string | null;
  payload: { name?: string; body?: string } | null;
};

/** 이 강의의 문의 목록 (최근 순, 최대 50건) */
export async function listClassAsks(classId: number, viewerProfileId: string | null): Promise<PublicAsk[]> {
  const { data, error } = await getAdminSupabase()
    .from("inquiries")
    .select("id, created_at, topic, is_private, profile_id, reply, replied_at, payload")
    .eq("source", "class")
    .eq("class_id", classId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return ((data ?? []) as Row[]).map((r) => {
    const mine = !!viewerProfileId && r.profile_id === viewerProfileId;
    const open = !r.is_private || mine;
    return {
      id: r.id,
      date: kstDate(r.created_at),
      name: maskName(r.payload?.name ?? ""),
      topic: r.topic,
      isPrivate: r.is_private,
      mine,
      answered: !!r.reply,
      body: open ? (r.payload?.body ?? "") : null,
      reply: open ? r.reply : null,
      repliedAt: open && r.replied_at ? kstDate(r.replied_at) : null,
    };
  });
}
