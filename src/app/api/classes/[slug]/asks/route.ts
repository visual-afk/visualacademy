import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { getClass } from "@/lib/api";
import { getProfile, getUser } from "@/lib/auth";
import { ASK_BODY_MAX, ASK_NAME_MAX, ASK_TOPICS, listClassAsks } from "@/lib/classAsks";
import { notifyHq } from "@/lib/notify";
import { isRestricted, RESTRICTED_MSG } from "@/lib/restrictions";
import { getAdminSupabase } from "@/lib/supabase/admin";
import { serviceRoleConfigured } from "@/lib/supabase/env";
import type { InquiryTopic } from "@/lib/types";

type Ctx = RouteContext<"/api/classes/[slug]/asks">;
const err = (error: string, status = 400) => NextResponse.json({ error }, { status });

async function viewer() {
  const user = await getUser().catch(() => null);
  return user ? await getProfile(user.id) : null;
}

/** GET /api/classes/:slug/asks — 공개 문의 + 내 비공개 문의 (남의 비공개는 내용 없이, 이름은 가려서) */
export async function GET(_: NextRequest, { params }: Ctx) {
  if (!serviceRoleConfigured()) return NextResponse.json({ asks: [] });
  const c = await getClass((await params).slug);
  if (!c) return err("클래스를 찾을 수 없어요", 404);
  const me = await viewer();
  try {
    return NextResponse.json({ asks: await listClassAsks(c.id, me?.id ?? null), loggedIn: !!me });
  } catch {
    return err("문의를 불러오지 못했어요", 500);
  }
}

/**
 * POST /api/classes/:slug/asks { topic, name, body, isPrivate, website } — 강의 문의 등록 (로그인 없이 가능, 비공개는 로그인 필요).
 * 도배 막기: 숨은 칸(website) · 같은 사람(IP 또는 회원) 1분 3건 / 하루 20건 · 같은 내용 하루 1번
 */
export async function POST(request: NextRequest, { params }: Ctx) {
  if (!serviceRoleConfigured()) return err("아직 문의를 받을 수 없어요", 503);
  const c = await getClass((await params).slug);
  if (!c) return err("클래스를 찾을 수 없어요", 404);
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return err("요청 형식이 올바르지 않아요");
  if (b.website) return NextResponse.json({ ok: true }); // 사람 눈에 안 보이는 칸 → 봇으로 보고 조용히 성공 처리

  const topic = ASK_TOPICS.find((t) => t === b.topic) as InquiryTopic | undefined;
  const body = String(b.body ?? "").trim();
  const isPrivate = b.isPrivate === true;
  if (!topic) return err("문의 주제를 골라 주세요");
  if (body.length < 2) return err("문의 내용을 입력해 주세요");
  if (body.length > ASK_BODY_MAX) return err(`문의 내용은 ${ASK_BODY_MAX}자 이내로 적어 주세요`);

  const me = await viewer();
  if (me && (await isRestricted(me.id, "write"))) return err(RESTRICTED_MSG.write, 403);
  if (isPrivate && !me) return err("비공개 문의는 로그인 후 남길 수 있어요. 답변도 로그인하면 볼 수 있어요.", 401);
  const name = (String(b.name ?? "").trim() || me?.name || "").slice(0, ASK_NAME_MAX);
  if (!name) return err("이름을 입력해 주세요");

  const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  const who = me ? `p:${me.id}` : `ip:${createHash("sha256").update(ip).digest("hex").slice(0, 16)}`;
  const db = getAdminSupabase();
  const since = (ms: number) => new Date(Date.now() - ms).toISOString();
  const recent = await db
    .from("inquiries")
    .select("created_at, payload")
    .eq("source", "class")
    .eq("payload->>who", who)
    .gte("created_at", since(86400000));
  const rows = (recent.data ?? []) as { created_at: string; payload: { body?: string } | null }[];
  if (rows.filter((r) => Date.parse(r.created_at) > Date.now() - 60000).length >= 3) return err("잠시 후 다시 남겨 주세요", 429);
  if (rows.length >= 20) return err("오늘은 더 남길 수 없어요. 카카오채널로 문의해 주세요.", 429);
  if (rows.some((r) => (r.payload?.body ?? "").trim() === body)) return err("같은 내용의 문의를 이미 남기셨어요", 409);

  const { error } = await db.from("inquiries").insert({
    kind: "class",
    source: "class",
    class_id: c.id,
    topic,
    is_private: isPrivate,
    profile_id: me?.id ?? null,
    payload: { name, body, phone: me?.phone ?? "", shop: me?.shop ?? "", class_name: c.name, who },
  });
  if (error) return err("접수하지 못했어요. 잠시 후 다시 시도해주세요.", 500);
  await notifyHq(`❓ 강의 문의 · ${c.name} · ${topic}${isPrivate ? " (비공개)" : ""}\n${name}${me?.phone ? ` · ${me.phone}` : ""}\n${body.slice(0, 300)}`);
  return NextResponse.json({ ok: true });
}
