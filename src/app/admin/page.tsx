import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getTodaySummary } from "@/lib/adminHome";
import Today from "./Today";
import "@/styles/pages/admin-ops.css";
import "@/styles/pages/admin-home.css";

export const metadata: Metadata = { title: "오늘 할 일" };

/* 관리자 첫 화면 = '오늘 할 일' (12.07). 예전 클래스 관리(매출 현황·강의 목록)는 /admin/classes */
export default async function AdminPage() {
  await connection();
  const summary = await getTodaySummary();
  return (
    <div className="admin-ui pg-ops pg-home">
      <AdminTopbar />
      <Today s={summary} />
    </div>
  );
}
