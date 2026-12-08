import type { Metadata } from "next";
import { connection } from "next/server";
import Link from "next/link";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { ROUTES } from "@/data/site";
import { getMustNotice } from "@/lib/mustNoticeServer";
import NoticeForm from "./NoticeForm";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "필수 안내" };

/* 필수 안내 — 저장하면 모든 강의 상세 '꼭 확인해 주세요'와 구매창 미리보기에 바로 나온다 (site_settings 'must_notice') */
export default async function NoticePage() {
  await connection();
  const must = await getMustNotice();
  return (
    <div className="admin-ui pg-notice">
      <AdminTopbar />
      <div className="wrap am-page">
        <div className="page-head">
          <div>
            <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 사이트</p>
            <h1>필수 안내</h1>
            <p>고객에게 꼭 보여야 하는 세 가지예요. 여기서 고치면 모든 강의 구매창에 같이 나와요.</p>
          </div>
        </div>
        <NoticeForm initial={must} />
      </div>
    </div>
  );
}
