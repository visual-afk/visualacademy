import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getClassById } from "@/lib/api";
import { serviceRoleConfigured } from "@/lib/supabase/env";
import { getClassParts, getClassVideos, groupByPart } from "@/lib/vod";
import { vimeoConfigured } from "@/lib/vimeo";
import VideoEditor, { type EditPart } from "./VideoEditor";

export const metadata: Metadata = { title: "영상 구성" };

export default async function VideosPage({ params }: PageProps<"/admin/classes/[id]/videos">) {
  const c = await getClassById(Number((await params).id));
  if (!c || c.type !== "online") notFound();
  const [videos, parts] = serviceRoleConfigured() ? await Promise.all([getClassVideos(c.id), getClassParts(c.id)]) : [[], []];
  const initial: EditPart[] = groupByPart(parts, videos).map((g) => ({
    id: g.id || undefined,
    title: g.title,
    files: g.files,
    videos: g.videos.map((v) => ({
      id: v.id,
      title: v.title,
      url: `https://vimeo.com/${v.vimeoId}${v.vimeoHash ? `/${v.vimeoHash}` : ""}`,
      ws: v.ws?.source ?? "",
      wsPart: v.ws ? String(v.ws.part) : "",
      wsLecture: v.ws?.lecture != null ? String(v.ws.lecture) : "",
      files: v.files,
    })),
  }));
  return (
    <div className="admin-ui pg-videos">
      <AdminTopbar active="dashboard" />
      <VideoEditor classId={c.id} name={c.name} vimeoReady={vimeoConfigured()} initial={initial} />
    </div>
  );
}
