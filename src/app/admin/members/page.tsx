import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getMembers } from "@/lib/adminMisc";
import Members from "./Members";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "회원 관리" };

export default async function MembersPage() {
  await connection();
  const members = await getMembers();
  return (
    <div className="admin-ui pg-members">
      <AdminTopbar />
      <Members members={members} />
    </div>
  );
}
