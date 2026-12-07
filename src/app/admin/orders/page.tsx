import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getOpsOrders } from "@/lib/adminOps";
import { kstToday } from "@/lib/opsStatus";
import Orders from "./Orders";
import "@/styles/pages/admin-ops.css";

export const metadata: Metadata = { title: "수강 관리" };

export default async function OrdersPage() {
  await connection();
  const orders = await getOpsOrders();
  return (
    <div className="admin-ui pg-ops">
      <AdminTopbar />
      <Orders initial={orders} today={kstToday()} />
    </div>
  );
}
