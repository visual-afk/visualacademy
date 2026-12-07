import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { todayKst } from "@/lib/pricing";
import RefundCalc from "./RefundCalc";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "환불 계산" };

/** 환불 계산 — 서버 데이터 없이 브라우저에서만 계산 (오프라인 환불 규정) */
export default async function RefundCalcPage() {
  await connection(); // 취소일 기본값 = 오늘 (빌드 때 날짜로 굳지 않게)
  return (
    <div className="admin-ui pg-refund-calc">
      <AdminTopbar />
      <RefundCalc today={todayKst()} />
    </div>
  );
}
