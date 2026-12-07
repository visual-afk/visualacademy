import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getOpsOrders } from "@/lib/adminOps";
import Applicants from "./Applicants";
import "@/styles/pages/admin-ops.css";

export const metadata: Metadata = { title: "신청자 목록" };

export default async function AllApplicantsPage() {
  await connection();
  const orders = await getOpsOrders();
  return (
    <div className="admin-ui pg-ops">
      <AdminTopbar />
      <Applicants initial={orders} />
    </div>
  );
}
