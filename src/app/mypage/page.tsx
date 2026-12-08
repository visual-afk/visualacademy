import type { Metadata } from "next";
import SiteFooter from "@/components/site/SiteFooter";
import { pickTab } from "@/components/site/TabBar";
import { MY_TABS } from "@/data/mypage";
import { getProfile, getUser } from "@/lib/auth";
import { formatPhone } from "@/lib/format";
import { getMyPageData } from "@/lib/mypage";
import { getAdminSupabase } from "@/lib/supabase/admin";
import MyPageView, { type MyData, type MyInfo } from "./MyPageView";

export const metadata: Metadata = { title: "마이페이지" };

/** 마케팅 수신 동의 (0003) */
async function marketingOptIn(profileId: string): Promise<boolean> {
  const { data } = await getAdminSupabase().from("profiles").select("marketing_opt_in").eq("id", profileId).maybeSingle();
  return !!data?.marketing_opt_in;
}

export default async function MyPage({ searchParams }: PageProps<"/mypage">) {
  const tab = pickTab(MY_TABS, (await searchParams).tab);
  const user = await getUser();
  const profile = user ? await getProfile(user.id) : null;
  const me: MyInfo | undefined = profile
    ? {
        initial: (profile.name ?? "회").slice(0, 1),
        name: profile.name ?? "회원",
        grade: "정회원",
        email: profile.email ?? "",
        phone: profile.phone ? formatPhone(profile.phone) : "",
        shop: profile.shop ?? "",
        marketing: await marketingOptIn(profile.id),
        live: true,
      }
    : undefined;
  const data: MyData | undefined = profile ? await getMyPageData(profile.id) : undefined;
  return (
    <div className="site pg-mypage">
      <MyPageView tab={tab} me={me} data={data} />
      <SiteFooter />
    </div>
  );
}
