import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getClasses } from "@/lib/api";
import Dashboard from "../Dashboard";

export const metadata: Metadata = { title: "클래스 관리" };

/* 강의 목록 메뉴 — 예전 관리자 첫 화면(클래스 관리: 매출 현황 + 강의 목록)을 그대로 옮겨 왔다. 관리자 첫 화면은 '오늘 할 일'(12.07) */
export default async function AdminClassesPage() {
  await connection();
  const classes = await getClasses({ includeDraft: true });
  return (
    <div className="admin-ui pg-dashboard">
      <AdminTopbar active="dashboard" />
      <Dashboard initial={classes} />
    </div>
  );
}
