import type { Metadata } from "next";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getInquiries } from "@/lib/api";
import { getSetting, INQUIRY_NOTIFY_DEFAULT, INQUIRY_NOTIFY_KEY } from "@/lib/settings";
import Inquiries from "./Inquiries";

export const metadata: Metadata = { title: "문의함" };

export default async function InquiriesPage() {
  const [inquiries, notify] = await Promise.all([getInquiries(), getSetting(INQUIRY_NOTIFY_KEY, INQUIRY_NOTIFY_DEFAULT)]);
  return (
    <div className="admin-ui pg-inquiries">
      <AdminTopbar active="inquiries" />
      <Inquiries initial={inquiries} notify={notify} />
    </div>
  );
}
