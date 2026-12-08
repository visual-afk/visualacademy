"use client";

import Link from "next/link";
import { useState } from "react";
import { ROUTES } from "@/data/site";
import { fullDate, optionWon, priceLabel, won } from "@/lib/format";
import { mustNoticeFor, type MustSettings } from "@/lib/mustNotice";
import { earlyActive, optionCompare, optionPrice } from "@/lib/pricing";
import { computeStatus, ctaLabel } from "@/lib/status";
import type { AcademyClass } from "@/lib/types";

/*
 * 고객 구매창 미리보기 — 실제 강의 데이터로 고객이 고르는 날짜·옵션·금액과 필수 안내를 그대로 보여 준다.
 * 결제 API 는 부르지 않는다 (결제 버튼은 항상 막혀 있음). 실제 화면은 '실제 신청 화면 열기'로 새 탭에서 확인.
 */

const CLOSED = ["종료", "마감", "품절", "개설대기", "개설예정"];

export default function BuyPreview({ classes, must }: { classes: AcademyClass[]; must: MustSettings }) {
  const [slug, setSlug] = useState(classes.find((c) => !c.draft)?.slug ?? classes[0]?.slug ?? "");
  const [picked, setPicked] = useState(false);
  const [optIdx, setOptIdx] = useState(0);
  const [open, setOpen] = useState<Record<string, boolean>>({ 0: true });

  const c = classes.find((x) => x.slug === slug);
  const choose = (s: string) => {
    setSlug(s);
    setPicked(false);
    setOptIdx(0);
  };

  return (
    <div className="wrap am-page">
      <div className="page-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 사이트</p>
          <h1>고객 구매창</h1>
          <p>고객이 날짜를 고르고 구매하는 화면과, 꼭 올려야 하는 안내예요.</p>
        </div>
      </div>

      <div className="am-pick">
        <select className="am-inp sm" aria-label="미리 볼 강의" value={slug} onChange={(e) => choose(e.target.value)} disabled={!classes.length}>
          {classes.length ? (
            classes.map((x) => (
              <option key={x.slug} value={x.slug}>
                {x.name}{x.draft ? " (임시저장)" : x.saleStatus === "hidden" ? " (숨김)" : ""}
              </option>
            ))
          ) : (
            <option value="">올려진 강의가 아직 없어요</option>
          )}
        </select>
        {c && !c.draft && (
          <a className="am-link" href={ROUTES.checkout(c.slug)} target="_blank" rel="noopener noreferrer">실제 신청 화면 열기 ↗</a>
        )}
        {c?.draft && <span className="am-chip amber">임시저장 강의는 고객 화면에 없어서 실제 신청 화면을 열 수 없어요</span>}
      </div>

      {!c ? (
        <div className="am-card">
          <div className="am-empty"><b>미리 볼 강의가 없어요</b>강의 목록에서 강의를 등록하면 여기서 고객 구매창을 미리 볼 수 있어요.</div>
        </div>
      ) : (
        <Preview key={c.slug} c={c} must={must} picked={picked} setPicked={setPicked} optIdx={optIdx} setOptIdx={setOptIdx} open={open} setOpen={setOpen} />
      )}
    </div>
  );
}

function Preview({
  c, must, picked, setPicked, optIdx, setOptIdx, open, setOpen,
}: {
  c: AcademyClass;
  must: MustSettings;
  picked: boolean;
  setPicked: (v: boolean) => void;
  optIdx: number;
  setOptIdx: (v: number) => void;
  open: Record<string, boolean>;
  setOpen: (f: (o: Record<string, boolean>) => Record<string, boolean>) => void;
}) {
  const status = computeStatus(c);
  const online = c.type === "online";
  const multi = !!c.options && c.options.length > 1;
  const option = c.options?.[optIdx];
  const price = option ? optionPrice(option) : c.price;
  /* 날짜를 고를 필요가 있는 강의 = 개강일이 있는 오프라인 강의 */
  const needDate = !online && !!c.date;
  const ready = online || !needDate || picked;
  const closed = CLOSED.includes(status);
  const notice = mustNoticeFor(c, must);

  const dateText = online ? `결제일로부터 ${c.months ?? "-"}개월` : c.date ? `${fullDate(c.date)}${c.time ? ` ${c.time}` : ""}` : "신청 후 안내";
  const btnText = closed ? ctaLabel(c, status) : !ready ? "날짜를 먼저 골라주세요" : `${price === 0 ? "무료로 신청하기" : "결제하기"} (미리보기)`;

  return (
    <div className="am-grid-main">
      <div className="am-card">
        {online ? (
          <>
            <div className="am-lbl">수강 기간</div>
            <div className="am-opt on" aria-disabled="true"><span className="l">결제일로부터 {c.months ?? "-"}개월</span><span className="r">날짜를 고르지 않아요</span></div>
          </>
        ) : c.date ? (
          <>
            <div className="am-lbl">수업 날짜를 골라주세요</div>
            <button type="button" className={`am-opt${picked ? " on" : ""}`} aria-pressed={picked} onClick={() => setPicked(!picked)}>
              <span className="l">{fullDate(c.date)}</span>
              <span className="r">{[c.time, c.place, status].filter(Boolean).join(" · ")}</span>
            </button>
          </>
        ) : (
          <>
            <div className="am-lbl">수업 날짜를 골라주세요</div>
            <div className="am-empty" style={{ padding: 24 }}>
              <b>선택할 날짜가 아직 없어요</b>
              {multi ? "이 강의는 날짜 대신 아래 옵션을 고르고, 일정은 신청 후 안내해요." : "강의 등록에서 수업 날짜를 넣으면 여기에 보여요."}
            </div>
          </>
        )}

        {multi && (
          <div style={{ marginTop: 18 }} role="radiogroup" aria-label="수강 옵션">
            <div className="am-lbl">수강 옵션을 골라주세요</div>
            {c.options!.map((o, i) => {
              const before = optionCompare(o);
              return (
                <button key={o.label} type="button" role="radio" aria-checked={i === optIdx} className={`am-opt${i === optIdx ? " on" : ""}`} onClick={() => setOptIdx(i)}>
                  <span className="l">{o.label}{earlyActive(o) && <span className="am-tiny"> · 얼리버드 ~{o.earlyUntil!.slice(5).replace("-", "/")}</span>}</span>
                  <span className="r">{before && <s>{won(before)}</s>}<b>{optionWon(c, optionPrice(o))}</b></span>
                </button>
              );
            })}
          </div>
        )}

        <div className="am-result" style={{ marginTop: 18 }}>
          <div className="am-line"><span>{online ? "수강 기간" : "선택한 날짜"}</span><b>{online || !needDate || picked ? dateText : "-"}</b></div>
          {option && <div className="am-line"><span>옵션</span><b>{option.label}</b></div>}
          <div className="am-line"><span>결제금액</span><b>{ready ? (price == null ? priceLabel(c) : optionWon(c, price)) : "-"}</b></div>
        </div>
        <button type="button" className="btn am-buybtn" disabled>{btnText}</button>
        <div className="am-reason">미리보기 화면이라 결제 버튼은 누를 수 없어요. 실제로 확인하려면 위의 ‘실제 신청 화면 열기’를 눌러요.</div>
        <div className="am-hint am-center">결제하면 수강이 확정돼요. 강의 전 취소 시 환불 규정이 적용돼요.</div>
      </div>

      <div className="am-card">
        <h2>필수 안내</h2>
        {notice.map((n, i) => (
          <div key={n.label} className={`am-acc${open[i] ? " open" : ""}`}>
            <button type="button" aria-expanded={!!open[i]} onClick={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}>
              {n.label} <span className="arr" aria-hidden>⌄</span>
            </button>
            {open[i] && (
              <div className="body">
                {n.body}
                {n.note && <small>{n.note}</small>}
              </div>
            )}
          </div>
        ))}
        <p className="am-hint">강의 상세 화면 ‘꼭 확인해 주세요’와 같은 내용이에요. 공통 문구는 필수 안내 화면에서 볼 수 있어요.</p>
      </div>
    </div>
  );
}
