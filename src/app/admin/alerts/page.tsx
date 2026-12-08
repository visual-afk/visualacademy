import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getAlertGroups } from "@/lib/adminOps";
import Alerts from "./Alerts";
import "@/styles/pages/admin-ops.css";

export const metadata: Metadata = { title: "개설 알림" };

export default async function AlertsPage() {
  await connection();
  const groups = await getAlertGroups();
  return (
    <div className="admin-ui pg-ops">
      <AdminTopbar />
      <Alerts initial={groups} />
    </div>
  );
}
