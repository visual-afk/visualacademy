import type { Metadata } from "next";
import AdminTopbar from "@/components/admin/AdminTopbar";
import type { DEF_LIST } from "@/data/siteContent";
import { getPublishedContent } from "@/lib/pageContentServer";
import ClassForm from "../ClassForm";

export const metadata: Metadata = { title: "새 클래스 등록" };

export default async function NewClassPage() {
  const L = await getPublishedContent<typeof DEF_LIST>("list");
  return (
    <div className="admin-ui pg-class-form">
      <AdminTopbar active="dashboard" />
      <ClassForm mode="basic" listRoadOn={L.visible.roadmap === true} />
    </div>
  );
}