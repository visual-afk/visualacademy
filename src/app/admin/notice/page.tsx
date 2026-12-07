import type { Metadata } from "next";
import Link from "next/link";
import AdminTopbar from "@/components/admin/AdminTopbar";
import { ROUTES } from "@/data/site";
import { MUST_PREP_EMPTY, MUST_REFUND_SUMMARY, MUST_WAY, MUST_WAY_NOTE, mustRefundLines } from "@/lib/mustNotice";
import "@/styles/pages/admin-misc.css";

export const metadata: Metadata = { title: "필수 안내" };

/*
 * 필수 안내 — 지금 사이트(클래스 상세 '꼭 확인해 주세요')가 실제로 쓰는 값을 보여 주기만 한다.
 * 모든 강의 구매창이 함께 읽는 공용 저장소가 아직 없어서(디자인 모드는 이 브라우저 localStorage 에만 저장) 고칠 수 없게 막아 둔다.
 */
export default function NoticePage() {
  const refund = mustRefundLines("offline").join("\n");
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

        <div className="am-card">
          <div className="am-field">
            <label htmlFor="mWay">오시는 길</label>
            <textarea className="am-inp" id="mWay" readOnly defaultValue={MUST_WAY} />
            <div className="am-src">
              지금 모든 오프라인 강의에 이 주소가 나와요. 강의 장소가 본원이 아니면 강의에 적힌 장소 이름이 대신 나오고, “{MUST_WAY_NOTE}” 문구가 함께 붙어요.
            </div>
          </div>
          <div className="am-field">
            <label htmlFor="mPrep">준비물 <span className="am-tiny">강의마다 다르면 강의 등록에서 따로 적어요</span></label>
            <textarea className="am-inp" id="mPrep" readOnly defaultValue="" placeholder="공통 준비물을 적어요" />
            <div className="am-src">
              지금은 공통 준비물이 없고, 강의마다 ‘강의 콘텐츠’에서 적은 준비물이 나와요. 비어 있으면 “{MUST_PREP_EMPTY}”가 나와요.
            </div>
          </div>
          <div className="am-field">
            <label htmlFor="mRef">환불 규정</label>
            <textarea className="am-inp" id="mRef" readOnly defaultValue={refund} style={{ minHeight: 120 }} />
            <div className="am-hint">환불 계산 화면과 같은 기준이에요.</div>
            <div className="am-src">
              강의 상세 ‘꼭 확인해 주세요’에는 “{MUST_REFUND_SUMMARY.offline}”로 나와요. 온라인 강의는 “{MUST_REFUND_SUMMARY.online}”
            </div>
          </div>
          <button type="button" className="btn btn-mint" disabled>저장</button>
          <div className="am-reason">
            지금은 보기만 할 수 있어요. 모든 강의 구매창이 같이 읽는 저장소가 아직 없어서, 여기서 고쳐도 고객 화면에 반영되지 않아요. 백엔드 연결 후 사용할 수 있어요.
          </div>
        </div>
      </div>
    </div>
  );
}
