import type { Metadata } from "next";
import { connection } from "next/server";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getClasses } from "@/lib/api";
import { getMustNotice } from "@/lib/mustNoticeServer";
import BuyPreview from "./BuyPreview";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "고객 구매창 미리보기" };

export default async function BuyPreviewPage() {
  await connection();
  const [classes, must] = await Promise.all([getClasses({ includeDraft: true }), getMustNotice()]);
  return (
    <div className="admin-ui pg-buy-preview">
      <AdminTopbar />
      <BuyPreview classes={classes} must={must} />
    </div>
  );
}
