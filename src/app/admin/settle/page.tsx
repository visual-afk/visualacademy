import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getSettleRows } from "@/lib/adminMisc";
import { todayKst } from "@/lib/pricing";
import Settle from "./Settle";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "정산" };

export default async function SettlePage() {
  await connection();
  const rows = await getSettleRows();
  return (
    <div className="admin-ui pg-settle">
      <AdminTopbar />
      <Settle rows={rows} today={todayKst()} />
    </div>
  );
}
