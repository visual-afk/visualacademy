import type { Metadata } from "next";
import { connection } from "next/server";
import { getAdminContent } from "@/lib/pageContentServer";
import DesignLoader from "./DesignLoader";

export const metadata: Metadata = { title: "디자인 모드 — 페이지 관리" };

export default async function DesignPage() {
  await connection();
  const server = await getAdminContent();
  return (
    <div className="admin-ui pg-design">
      <DesignLoader server={server} />
    </div>
  );
}
