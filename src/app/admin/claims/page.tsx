import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getClaims } from "@/lib/adminOps";
import Claims from "./Claims";
import "@/styles/pages/admin-ops.css";

export const metadata: Metadata = { title: "환불·취소 처리" };

export default async function ClaimsPage() {
  await connection();
  const claims = await getClaims();
  return (
    <div className="admin-ui pg-ops">
      <AdminTopbar />
      <Claims initial={claims} />
    </div>
  );
}
