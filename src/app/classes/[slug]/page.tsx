import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader from "@/components/site/SiteHeader";
import { getClass, getClassDetail, getInstructors } from "@/lib/api";
import { getProfile, getUser } from "@/lib/auth";
import { pickInstructor } from "@/lib/classes";
import { getMustNotice } from "@/lib/mustNoticeServer";
import { classReviews } from "@/lib/reviews";
import { serviceRoleConfigured } from "@/lib/supabase/env";
import { getAdminSupabase } from "@/lib/supabase/admin";
import ClassDetailView from "./ClassDetailView";

/** 로그인한 회원 id — 비공개 클래스(class_access)는 허용된 회원에게만 열린다 */
async function viewerId() {
  const user = await getUser();
  return user ? ((await getProfile(user.id))?.id ?? null) : null;
}

export async function generateMetadata({ params }: PageProps<"/classes/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const c = await getClass(slug, await viewerId());
  return { title: c ? c.name : "클래스" };
}

export default async function ClassDetailPage({ params }: PageProps<"/classes/[slug]">) {
  await connection();
  const { slug } = await params;
  const viewer = await getUser();
  const me = viewer ? await getProfile(viewer.id) : null;
  const found = await getClass(slug, me?.id);
  if (!found) notFound();
  // 마이페이지에서 남긴 구매평을 아임웹에서 옮겨 온 구매평 앞에 (최근 순)
  const fresh = serviceRoleConfigured() ? await classReviews(found.id).catch(() => []) : [];
  const base = getClassDetail(found);
  const c = fresh.length ? { ...found, detail: { ...base, reviews: [...fresh, ...base.reviews] } } : found;
  const inst = pickInstructor(await getInstructors(), getClassDetail(c).instructorId);
  if (!inst) notFound();

  // 이미 개설 알림을 신청한 회원이면 버튼을 '알림 신청 완료'로 보여준다
  let waitlisted = false;
  if (c.type === "waitlist" || c.type === "upcoming") {
    const p = me;
    if (p?.phone) {
      const { count } = await getAdminSupabase().from("waitlist_alerts").select("id", { count: "exact", head: true }).eq("class_id", c.id).eq("phone", p.phone);
      waitlisted = Boolean(count);
    }
  }

  return (
    <div className="site pg-detail">
      <SiteHeader active={c.cat === "온라인" ? "online" : "classes"} />
      <ClassDetailView c={c} inst={inst} waitlisted={waitlisted} must={await getMustNotice()} />
      <SiteFooter />
    </div>
  );
}
