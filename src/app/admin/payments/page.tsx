import type { Metadata } from "next";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { getPayments } from "@/lib/api";
import Payments, { type PaymentsFocus } from "./Payments";

export const metadata: Metadata = { title: "결제 관리" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function PaymentsPage({ searchParams }: PageProps<"/admin/payments">) {
  const sp = await searchParams;
  const q = one(sp.q)?.trim();
  const amt = Number(one(sp.amt));
  const focus: PaymentsFocus | undefined = q ? { q, refund: one(sp.refund) === "1", ...(Number.isFinite(amt) && amt > 0 ? { amount: amt } : {}) } : undefined;
  const payments = await getPayments();
  return (
    <div className="admin-ui pg-payments">
      <AdminTopbar active="payments" />
      <Payments initial={payments} focus={focus} key={q ?? ""} />
    </div>
  );
}
