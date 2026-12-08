import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AdminTopbar from "@/components/admin/AdminTopbar";
import type { DEF_LIST } from "@/data/siteContent";
import { getClassById } from "@/lib/api";
import { getPublishedContent } from "@/lib/pageContentServer";
import ClassForm from "../../ClassForm";

export async function generateMetadata({ params }: PageProps<"/admin/classes/[id]/edit">): Promise<Metadata> {
  const c = await getClassById(Number((await params).id));
  return { title: c ? `${c.name} 편집` : "클래스 편집" };
}

export default async function EditClassPage({ params }: PageProps<"/admin/classes/[id]/edit">) {
  const [c, L] = await Promise.all([getClassById(Number((await params).id)), getPublishedContent<typeof DEF_LIST>("list")]);
  if (!c) notFound();
  return (
    <div className="admin-ui pg-class-form">
      <AdminTopbar active="dashboard" />
      <ClassForm mode="basic" src={c} listRoadOn={L.visible.roadmap === true} />
    </div>
  );
}