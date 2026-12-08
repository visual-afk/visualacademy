import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getClasses } from "@/lib/api";
import Popups from "./Popups";
import "@/styles/pages/admin-ops.css";
import "@/styles/pages/admin-popup.css";

export const metadata: Metadata = { title: "팝업 · 프로모션" };

/** 지금 시각(ms) — 팝업 상태(노출 중·예약·종료) 계산의 첫 기준값 */
const nowMs = () => Date.now();

/** 팝업 · 프로모션 — 팝업 테이블·API가 아직 없어서 등록 화면과 미리보기만 동작 (저장은 "준비 중" 안내) */
export default async function PopupsPage() {
  await connection(); // 강의 목록 · 현재 시각을 요청 때마다 읽게
  const classes = await getClasses({ includeDraft: true });
  const courses = classes.map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="admin-ui pg-ops pg-popup">
      <AdminTopbar />
      <Popups courses={courses} initialNow={nowMs()} />
    </div>
  );
}
