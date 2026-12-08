import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getManualGroups, getMembers } from "@/lib/adminMisc";
import Members from "./Members";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "회원 관리" };

export default async function MembersPage() {
  await connection();
  const [members, groups] = await Promise.all([getMembers(), getManualGroups()]);
  return (
    <div className="admin-ui pg-members">
      <AdminTopbar />
      <Members members={members} groups={groups} />
    </div>
  );
}
