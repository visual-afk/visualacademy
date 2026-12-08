import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getClasses } from "@/lib/api";
import { popupForm, type PopupForm } from "@/lib/popups";
import { listPopups } from "@/lib/popupsServer";
import Popups from "./Popups";
import "@/styles/pages/admin-ops.css";
import "@/styles/pages/admin-popup.css";

export const metadata: Metadata = { title: "팝업 · 프로모션" };

/** 지금 시각(ms) — 팝업 상태(노출 중·예약·종료) 계산의 첫 기준값 */
const nowMs = () => Date.now();

/** 팝업 · 프로모션 — popups 테이블에서 목록을 읽고, 저장은 /api/admin/popups */
export default async function PopupsPage() {
  await connection(); // 강의 목록 · 현재 시각을 요청 때마다 읽게
  const classes = await getClasses({ includeDraft: true });
  const courses = classes.map((c) => ({ id: c.id, name: c.name }));
  let initial: PopupForm[] = [];
  let loadError = "";
  try {
    initial = (await listPopups()).map(popupForm);
  } catch (e) {
    loadError = (e as Error).message;
  }
  return (
    <div className="admin-ui pg-ops pg-popup">
      <AdminTopbar />
      <Popups courses={courses} initialNow={nowMs()} initial={initial} loadError={loadError} />
    </div>
  );
}
