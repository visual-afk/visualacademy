import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getOpsOrders } from "@/lib/adminOps";
import { kstToday } from "@/lib/opsStatus";
import Orders from "./Orders";
import "@/styles/pages/admin-ops.css";

export const metadata: Metadata = { title: "수강 관리" };

/** ?type=offline|online&stat=all|wait|done|refund — 관리자 홈 카드에서 바로 그 목록으로 */
export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  await connection();
  const q = await searchParams;
  const type = q.type === "online" ? "online" : "offline";
  const stat = ["wait", "done", "refund"].includes(String(q.stat)) ? (String(q.stat) as "wait" | "done" | "refund") : "all";
  const orders = await getOpsOrders();
  return (
    <div className="admin-ui pg-ops">
      <AdminTopbar />
      <Orders initial={orders} today={kstToday()} initialType={type} initialStat={stat} />
    </div>
  );
}
