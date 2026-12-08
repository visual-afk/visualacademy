import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import SiteFooter from "@/components/site/SiteFooter";
import SiteHeader from "@/components/site/SiteHeader";
import { DEF_LIST } from "@/data/siteContent";
import { getClasses } from "@/lib/api";
import { getPublishedContent } from "@/lib/pageContentServer";
import ClassList from "./ClassList";

/* 메뉴 "온라인 강의" = /classes?cat=온라인 — 같은 페이지에서 온라인 강의 카드만 보여준다 (12.08) */
const isOnlinePage = (cat: string | string[] | undefined) => cat === "온라인";

export async function generateMetadata({ searchParams }: PageProps<"/classes">): Promise<Metadata> {
  const { cat } = await searchParams;
  return { title: isOnlinePage(cat) ? "온라인 강의" : "클래스" };
}

export default async function ClassesPage({ searchParams }: PageProps<"/classes">) {
  await connection();
  const { cat } = await searchParams;
  const online = isOnlinePage(cat);
  /* 디자인 모드 "4단계 로드맵" 스위치 — 클래스 목록(visible.roadmap) · 온라인 강의(onlineRoad) 게시본 */
  const [L, classes] = await Promise.all([getPublishedContent<typeof DEF_LIST>("list"), getClasses()]);
  return (
    <div className="site pg-classes">
      <SiteHeader active={online ? "online" : "classes"} />
      <Suspense>
        <ClassList classes={classes} roadOn={online ? L.onlineRoad === true : L.visible.roadmap === true} onlineOnly={online} />
      </Suspense>
      <SiteFooter />
    </div>
  );
}
