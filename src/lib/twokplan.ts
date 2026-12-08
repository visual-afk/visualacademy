import "server-only";
import { createClient } from "@supabase/supabase-js";

/*
 * 기존 워크시트 시스템 연결 (서버 전용) — 2000플랜 · 오토사장반은 별도 Supabase 프로젝트에 있다
 * (worksheet-grader/: 위젯 → Cloudflare Workers → Supabase → Claude 채점).
 * 여기선 ① 수강생을 2000플랜 users 에 등록(만료일 동기화) ② 제출 여부·채점 결과 확인 ③ site_members 등록을 한다.
 * 두 시스템 모두 이메일로 사람을 구분한다 — 사이트 회원은 이메일을 묻지 않고 worksheetIdentity 로 정한다.
 * site_members 에 있는 주소로는 채점 서버가 메일을 보내지 않고, 채점이 끝나면 /api/worksheets/scored 로 알려 알림톡이 나간다.
 * env: TWOKPLAN_SUPABASE_URL · TWOKPLAN_SUPABASE_SERVICE_KEY
 */

export type WsSource = "2000plan" | "autoceo";
export type WsLink = { source: WsSource; part: number; lecture: number | null };
/** grading = 제출했고 채점 중, scored = 결과 메일까지 나감 */
export type WsState = { status: "grading" | "scored"; at: string };

/** 2000플랜 users.expires_at 은 비울 수 없어서 무제한 수강권은 먼 미래로 둔다 */
const FOREVER = "2099-12-31T14:59:59.000Z";

export const twokplanConfigured = () => Boolean(process.env.TWOKPLAN_SUPABASE_URL && process.env.TWOKPLAN_SUPABASE_SERVICE_KEY);

function db() {
  return createClient(process.env.TWOKPLAN_SUPABASE_URL!, process.env.TWOKPLAN_SUPABASE_SERVICE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export const wsKey = (l: WsLink) => (l.source === "2000plan" ? `2000plan:${l.part}-${l.lecture ?? 0}` : `autoceo:${l.part}`);

/** 워커와 같은 기준 — 눈에 안 보이는 문자 제거 · 소문자 */
export const cleanEmail = (raw: string) => raw.replace(/[​-‍﻿⁠￼� \s]/g, "").toLowerCase();
export const validEmail = (e: string) => /^[\x21-\x7E]+@[\x21-\x7E]+\.[\x21-\x7E]+$/.test(e);

/** 이메일 없는 회원에게 붙이는 이름표 주소의 도메인 — 메일이 가는 곳이 아니다 (채점 서버 lib/site.ts 도 이 도메인은 보내지 않는다) */
export const SITE_EMAIL_DOMAIN = "site.visualacademy.co.kr";

/**
 * 워크시트에서 이 회원을 구분할 이메일 — 따로 묻지 않는다.
 * 회원 이메일(아임웹 이전 회원이면 그때 쓰던 것이라 지난 제출이 이어진다)을 쓰고, 없으면 회원 번호로 이름표 주소를 만든다.
 */
export function worksheetIdentity(p: { id: string; email: string | null; worksheetEmail?: string | null }): string {
  const raw = p.worksheetEmail || p.email;
  const e = raw ? cleanEmail(raw) : "";
  return validEmail(e) ? e : `p-${p.id}@${SITE_EMAIL_DOMAIN}`;
}

/** 이 이메일은 사이트 회원 — 채점 서버가 메일 대신 사이트에 알린다 */
export async function markSiteMember(email: string, profileId: string) {
  const { error } = await db().from("site_members").upsert({ email, profile_id: profileId }, { onConflict: "email" });
  if (error) throw new Error(`site_members 등록 실패: ${error.message}`);
}

/** 이메일 → 사이트 회원 profile id (없으면 아임웹 등 다른 곳에서 낸 것) */
export async function siteMemberProfile(email: string): Promise<string | null> {
  const { data } = await db().from("site_members").select("profile_id").eq("email", email.toLowerCase()).maybeSingle();
  return (data?.profile_id as string | undefined) ?? null;
}

export type ScoredSubmission = { source: WsSource; id: string; email: string; part: number; lecture: number | null; scoredAt: string | null };

/** 채점이 끝난 제출 하나 (웹훅이 보낸 id 를 그대로 믿지 않고 DB 에서 다시 읽는다) */
export async function getScoredSubmission(source: WsSource, id: string): Promise<ScoredSubmission | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  if (source === "autoceo") {
    const { data } = await db().from("autoceo_submissions").select("id, email, part_number, status, scored_at").eq("id", id).maybeSingle();
    if (!data || data.status !== "scored") return null;
    return { source, id, email: cleanEmail(String(data.email)), part: data.part_number, lecture: null, scoredAt: data.scored_at };
  }
  const { data } = await db().from("submissions").select("id, part, lecture, status, scored_at, users(email)").eq("id", id).maybeSingle();
  const email = (data?.users as unknown as { email?: string } | null)?.email;
  if (!data || data.status !== "scored" || !email) return null;
  return { source, id, email: cleanEmail(email), part: data.part, lecture: data.lecture, scoredAt: data.scored_at };
}

/** 최근 채점 끝난 사이트 회원 제출 (cron 이 알림톡을 놓친 것을 다시 보낸다) */
export async function recentSiteScored(sinceIso: string): Promise<ScoredSubmission[]> {
  const { data: members } = await db().from("site_members").select("email");
  const emails = (members ?? []).map((m) => String(m.email));
  if (!emails.length) return [];
  const out: ScoredSubmission[] = [];
  const { data: auto } = await db().from("autoceo_submissions").select("id, email, part_number, scored_at").eq("status", "scored").gte("scored_at", sinceIso).in("email", emails);
  for (const r of auto ?? []) out.push({ source: "autoceo", id: r.id, email: String(r.email), part: r.part_number, lecture: null, scoredAt: r.scored_at });
  const { data: users } = await db().from("users").select("id, email").in("email", emails);
  const byId = new Map((users ?? []).map((u) => [u.id as string, String(u.email).toLowerCase()]));
  if (byId.size) {
    const { data: subs } = await db().from("submissions").select("id, user_id, part, lecture, scored_at").eq("status", "scored").gte("scored_at", sinceIso).in("user_id", [...byId.keys()]);
    for (const r of subs ?? []) out.push({ source: "2000plan", id: r.id, email: byId.get(r.user_id)!, part: r.part, lecture: r.lecture, scoredAt: r.scored_at });
  }
  return out;
}

/** 이 워크시트의 가장 최근 채점 결과 (채점 서버가 만든 결과 HTML 그대로) */
export async function getWsResult(email: string, link: WsLink): Promise<{ html: string; at: string } | null> {
  if (link.source === "autoceo") {
    const { data } = await db().from("autoceo_submissions").select("email_html, scored_at").eq("email", email).eq("part_number", link.part).eq("status", "scored").not("email_html", "is", null).order("scored_at", { ascending: false }).limit(1).maybeSingle();
    return data?.email_html ? { html: data.email_html, at: data.scored_at } : null;
  }
  const u = await findUser(email);
  if (!u) return null;
  const { data } = await db().from("submissions").select("email_html, scored_at").eq("user_id", u.id).eq("part", link.part).eq("lecture", link.lecture ?? 0).eq("status", "scored").not("email_html", "is", null).order("scored_at", { ascending: false }).limit(1).maybeSingle();
  return data?.email_html ? { html: data.email_html, at: data.scored_at } : null;
}

async function findUser(email: string) {
  // 워커 getUserByEmail 과 같이 대소문자 무시 — ilike 의 _ % 는 와일드카드라 결과에서 한 번 더 정확히 고른다
  const { data } = await db().from("users").select("id, email, name, salon_name, expires_at").ilike("email", email).limit(20);
  return (data ?? []).find((u) => String(u.email).toLowerCase() === email) ?? null;
}

/**
 * 2000플랜 수강생 등록 — 위젯의 /verify 가 users 행과 만료일을 본다.
 * 이미 있으면 만료일은 늦은 쪽으로만 맞춘다 (아임웹에서 따로 산 기간을 줄이지 않게).
 */
export async function ensure2000User(email: string, name: string | null, expiresAt: string | null, salon: string | null = null) {
  const exp = expiresAt ?? FOREVER;
  const u = await findUser(email);
  if (!u) {
    const { error } = await db().from("users").insert({ email, name: name || null, salon_name: salon || null, type: "individual", expires_at: exp });
    if (error) throw new Error(`2000플랜 수강생 등록 실패: ${error.message}`);
    return;
  }
  const patch: Record<string, string> = {};
  if (new Date(exp) > new Date(u.expires_at)) patch.expires_at = exp;
  if (!u.name && name) patch.name = name;
  if (!u.salon_name && salon) patch.salon_name = salon;
  if (Object.keys(patch).length) await db().from("users").update(patch).eq("id", u.id);
}

/** 이 이메일로 낸 워크시트 { [wsKey]: 상태 } — 채점 실패(error) 건은 안 낸 것으로 본다 */
export async function getWsStates(email: string, links: WsLink[]): Promise<Record<string, WsState>> {
  const out: Record<string, WsState> = {};
  const put = (key: string, status: string, at: string) => {
    const s: WsState = { status: status === "scored" ? "scored" : "grading", at };
    // 여러 번 냈으면 채점 끝난 것 > 최근 것
    const prev = out[key];
    if (!prev || (s.status === "scored" && prev.status !== "scored") || (s.status === prev.status && at > prev.at)) out[key] = s;
  };
  const plan = links.filter((l) => l.source === "2000plan");
  const auto = links.filter((l) => l.source === "autoceo");
  const [user, autoRows] = await Promise.all([
    plan.length ? findUser(email) : null,
    auto.length
      ? db().from("autoceo_submissions").select("part_number, status, created_at").eq("email", email).in("status", ["pending", "scored"])
      : null,
  ]);
  if (user) {
    const { data } = await db().from("submissions").select("part, lecture, status, submitted_at").eq("user_id", user.id).in("status", ["pending", "scored"]);
    for (const r of data ?? []) put(`2000plan:${r.part}-${r.lecture}`, r.status, r.submitted_at);
  }
  for (const r of autoRows?.data ?? []) put(`autoceo:${r.part_number}`, r.status, r.created_at);
  return out;
}

/** 관리자 수강생 화면 — 여러 사람의 낸 워크시트 키를 한 번에 { [email]: Set<wsKey> } */
export async function getWsKeysByEmails(emails: string[], links: WsLink[]): Promise<Record<string, Set<string>>> {
  const out: Record<string, Set<string>> = {};
  const add = (email: string, key: string) => (out[email] ??= new Set()).add(key);
  if (!emails.length || !links.length) return out;
  if (links.some((l) => l.source === "autoceo")) {
    const { data } = await db().from("autoceo_submissions").select("email, part_number").in("email", emails).in("status", ["pending", "scored"]);
    for (const r of data ?? []) add(r.email, `autoceo:${r.part_number}`);
  }
  if (links.some((l) => l.source === "2000plan")) {
    // users.email 은 대소문자가 섞여 있을 수 있어 소문자 비교로 고른다
    const { data: users } = await db().from("users").select("id, email").or(emails.map((e) => `email.ilike."${e}"`).join(","));
    const byId = new Map((users ?? []).filter((u) => emails.includes(String(u.email).toLowerCase())).map((u) => [u.id, String(u.email).toLowerCase()]));
    if (byId.size) {
      const { data } = await db().from("submissions").select("user_id, part, lecture").in("user_id", [...byId.keys()]).in("status", ["pending", "scored"]);
      for (const r of data ?? []) add(byId.get(r.user_id)!, `2000plan:${r.part}-${r.lecture}`);
    }
  }
  return out;
}
