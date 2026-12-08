"use client";

import Link from "next/link";
import { useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import type { InquiryNotify } from "@/lib/settings";
import type { Inquiry, InquiryStatus, InquiryTopic, InquiryType } from "@/lib/types";

const TYPES: InquiryType[] = ["가맹 개설 문의", "교육 제휴 문의", "기업 단체 교육 문의", "기타"];
const ST: Record<InquiryStatus, string> = { new: "신규", prog: "확인중", done: "완료" };
const ST_KEYS = Object.keys(ST) as InquiryStatus[];
/** 강의 문의 주제 (12.08) — 고객 화면 ClassDetailView 의 주제 버튼과 같은 값 */
const TOPICS: InquiryTopic[] = ["수업 내용", "일정·장소", "결제·환불", "준비물", "기타"];
/** 어디서 들어온 문의인지 — 강의 문의는 강의 이름, 나머지는 들어온 곳 (source 가 없으면 지금 폼인 제휴·가맹) */
const fromLabel = (d: Inquiry) =>
  d.source === "class" ? d.className || "강의 문의" : d.source === "kakao" ? "카카오톡 채널" : "제휴·가맹";
/** 이 폭 이하에서는 상세 패널이 아래에서 올라오는 시트로 바뀐다 (CSS 와 같은 값) */
const SHEET_MQ = "(max-width: 1000px)";

const csvCell = (v: string) => `"${v.replace(/"/g, '""')}"`;

async function send<T = unknown>(url: string, method: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "저장하지 못했어요. 잠시 후 다시 시도해주세요.");
  return data as T;
}

export default function Inquiries({ initial, notify }: { initial: Inquiry[]; notify: InquiryNotify }) {
  const [items, setItems] = useState<Inquiry[]>(() => initial.map((d) => ({ ...d })));
  const [sel, setSel] = useState<string | null>(null);
  const [fType, setFType] = useState<InquiryType | "all">("all");
  const [fSt, setFSt] = useState<InquiryStatus | "all">("all");
  const [fCls, setFCls] = useState("");
  const [fTopic, setFTopic] = useState<InquiryTopic | "">("");
  const [q, setQ] = useState("");
  const [memo, setMemo] = useState("");
  const [reply, setReply] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [noti, setNoti] = useState<InquiryNotify>(notify);
  const { toast, showToast } = useToast();

  const query = q.trim();
  const list = items.filter(
    (d) =>
      (fType === "all" || d.type === fType) &&
      (fSt === "all" || d.status === fSt) &&
      (!fCls || (d.source === "class" && d.className === fCls)) &&
      (!fTopic || d.topic === fTopic) &&
      (!query || (d.name + d.shop + d.body + d.phone + (d.className ?? "")).includes(query)),
  );
  /* 강의로 모아 보기 — 실제로 문의가 들어온 강의만 고를 수 있다 */
  const clsNames = [...new Set(items.flatMap((d) => (d.source === "class" && d.className ? [d.className] : [])))];
  const count = (k: InquiryStatus) => items.filter((d) => d.status === k).length;
  const cur = items.find((d) => d.id === sel) ?? null;

  const patch = (id: string, change: Partial<Inquiry>) => setItems((xs) => xs.map((d) => (d.id === id ? { ...d, ...change } : d)));

  /** 서버에 먼저 저장하고, 성공하면 화면에 반영 */
  const save = async (id: string, change: { status?: InquiryStatus; memo?: string; reply?: string }, done?: string) => {
    try {
      const { inquiry } = await send<{ inquiry: { status: InquiryStatus; memo: string | null; reply: string | null; replied_at: string | null } }>(
        `/api/admin/inquiries/${id}`, "PATCH", change,
      );
      patch(id, {
        status: inquiry.status,
        memo: inquiry.memo ?? "",
        reply: inquiry.reply ?? undefined,
        repliedAt: inquiry.replied_at ? new Date(Date.parse(inquiry.replied_at) + 9 * 3600 * 1000).toISOString().slice(0, 16).replace("T", " ") : undefined,
      });
      if (done) showToast(done);
    } catch (e) {
      showToast((e as Error).message);
    }
  };

  const pick = (d: Inquiry) => {
    setSel(d.id);
    setMemo(d.memo);
    setReply(d.reply ?? "");
    // 신규 문의를 열면 '확인중'으로
    if (d.status === "new") void save(d.id, { status: "prog" });
    if (window.matchMedia(SHEET_MQ).matches) setSheetOpen(true);
  };

  const setStatus = (id: string, status: InquiryStatus) => save(id, { status }, `상태를 "${ST[status]}"로 바꿨어요`);
  const saveMemo = (id: string) => save(id, { memo }, "메모를 저장했어요");
  const saveReply = (id: string) => save(id, { reply }, reply.trim() ? "답변을 등록했어요 · 강의 상세에 바로 보여요" : "답변을 지웠어요");

  const saveNoti = async (change: Partial<InquiryNotify>) => {
    const prev = noti;
    setNoti({ ...noti, ...change });
    try {
      setNoti(await send<InquiryNotify>("/api/admin/inquiries/notify-settings", "PUT", { ...prev, ...change }));
      showToast("설정을 저장했어요");
    } catch (e) {
      setNoti(prev);
      showToast((e as Error).message);
    }
  };

  const exportCsv = () => {
    const rows = [
      ["접수일", "상태", "강의·구분", "문의 주제", "유형", "이름", "매장·소속", "연락처", "문의 내용", "메모"],
      ...list.map((d) => [d.date, ST[d.status], fromLabel(d), d.topic ?? "", d.type, d.name, d.shop, d.phone, d.body.replace(/\n/g, " "), d.memo]),
    ];
    const csv = "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "문의함.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("내보냈어요");
  };

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 문의함</p>
          <h1>문의함</h1>
          <p>홈페이지 &quot;제휴 문의&quot; 폼과 강의 상세의 &quot;강의 문의&quot;가 여기에 모여요. 줄마다 어디서 들어온 문의인지 보이고, 상태를 바꾸고 담당자 메모를 남길 수 있어요. 강의 문의에 답변을 달면 강의 상세에 바로 보여요.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={exportCsv}>엑셀(CSV)로 내보내기</button>
      </div>

      <div className="summary">
        <div className="sitem st-new"><p className="sn">{count("new")}</p><p className="sl">새로 들어온 문의</p></div>
        <div className="sitem st-prog"><p className="sn">{count("prog")}</p><p className="sl">확인 중</p></div>
        <div className="sitem st-done"><p className="sn">{count("done")}</p><p className="sl">답변 완료</p></div>
        <div className="sitem"><p className="sn">{items.length}</p><p className="sl">전체 문의</p></div>
      </div>

      <div className="toolbar">
        <div className="chips">
          {(["all", ...TYPES] as const).map((t) => (
            <button key={t} type="button" className={`chip${t === fType ? " on" : ""}`} onClick={() => setFType(t)}>
              {t === "all" ? "전체" : t}
              <em>{t === "all" ? items.length : items.filter((d) => d.type === t).length}</em>
            </button>
          ))}
        </div>
        <input className="search" type="search" placeholder="이름·매장·강의·내용 검색" value={q} onChange={(e) => setQ(e.target.value)} aria-label="문의 검색" />
      </div>
      <div className="toolbar st-row">
        <div className="chips">
          {(["all", ...ST_KEYS] as const).map((k) => (
            <button key={k} type="button" className={`chip${k === fSt ? " on" : ""}`} onClick={() => setFSt(k)}>
              {k === "all" ? "모든 상태" : ST[k]}
            </button>
          ))}
        </div>
      </div>
      {/* 강의·문의 주제로 모아 보기 (12.08) — 문의가 들어온 강의만 고를 수 있다 */}
      <div className="toolbar more-row">
        <select value={fCls} onChange={(e) => setFCls(e.target.value)} aria-label="강의로 모아 보기">
          <option value="">강의 전체</option>
          {clsNames.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <select value={fTopic} onChange={(e) => setFTopic(e.target.value as InquiryTopic | "")} aria-label="문의 주제로 모아 보기">
          <option value="">문의 주제 전체</option>
          {TOPICS.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      <div className="layout">
        <div className="list">
          <div className="row head" aria-hidden>
            <span>상태</span><span>문의자</span><span>문의 내용</span><span className="ta-r">접수일</span>
          </div>
          {list.length ? (
            list.map((d) => (
              <button key={d.id} type="button" className={`row${d.id === sel ? " sel" : ""}`} onClick={() => pick(d)}>
                <span className="r-st"><span className={`badge b-${d.status}`}>{ST[d.status]}</span></span>
                <span className="r-who"><b>{d.name}</b><span>{d.shop}</span></span>
                <span className="r-msg">
                  <span className="r-txt">{d.source !== "class" && <span className="ty">{d.type}</span>}{d.body.replace(/\n/g, " ")}</span>
                  {/* 어디서 들어왔는지 (12.08) — 강의 이름표(검정) · 주제 · 문의자 */}
                  <span className="ask-from">
                    <span className={`from-chip${d.source === "class" ? " ink" : ""}`}>{fromLabel(d)}</span>
                    {d.topic && <span className="from-chip">{d.topic}</span>}
                    <span className="who">{d.name}</span>
                  </span>
                </span>
                <span className="r-date">{d.date.slice(5, 10).replace("-", "/")}<br />{d.date.slice(11)}</span>
              </button>
            ))
          ) : (
            <div className="empty">조건에 맞는 문의가 없어요</div>
          )}
        </div>

        <aside className={`panel${sheetOpen ? " open" : ""}`} aria-label="문의 상세">
          {cur ? (
            <>
              <button type="button" className="pclose" onClick={() => setSheetOpen(false)} aria-label="닫기">×</button>
              <h2>{cur.name} <span className={`badge b-${cur.status}`}>{ST[cur.status]}</span></h2>
              <p className="sub">{cur.date} 접수</p>
              <dl className="kv">
                <dt>{cur.source === "class" ? "문의한 강의" : "들어온 곳"}</dt><dd><b>{fromLabel(cur)}</b></dd>
                {cur.topic && <><dt>문의 주제</dt><dd>{cur.topic}</dd></>}
                {cur.source === "class" ? (
                  <><dt>공개 여부</dt><dd>{cur.isPrivate ? "비공개" : "공개"}</dd></>
                ) : (
                  <><dt>문의 유형</dt><dd>{cur.type}</dd><dt>매장·소속</dt><dd>{cur.shop}</dd></>
                )}
                <dt>연락처</dt><dd><a href={`tel:${cur.phone}`}>{cur.phone}</a></dd>
              </dl>
              <p className="lbl">문의 내용</p>
              <p className="msg">{cur.body}</p>
              {cur.source === "class" && (
                <>
                  <label className="lbl" htmlFor="inq-reply">답변 (강의 상세에 보여요{cur.isPrivate ? " · 비공개 문의라 문의한 분에게만" : ""})</label>
                  <textarea id="inq-reply" placeholder="고객에게 보일 답변을 적어 주세요" value={reply} onChange={(e) => setReply(e.target.value)} />
                  {cur.repliedAt && <p className="sub">{cur.repliedAt} 답변</p>}
                  <div className="pact">
                    <button type="button" className="btn btn-mint" onClick={() => saveReply(cur.id)}>{cur.reply ? "답변 수정" : "답변 등록"}</button>
                  </div>
                </>
              )}
              <p className="lbl">처리 상태</p>
              <div className="stbtns">
                {ST_KEYS.map((k) => (
                  <button key={k} type="button" className={`${k}${cur.status === k ? " on" : ""}`} onClick={() => setStatus(cur.id, k)}>{ST[k]}</button>
                ))}
              </div>
              <label className="lbl" htmlFor="inq-memo">담당자 메모 (고객에게는 보이지 않아요)</label>
              <textarea id="inq-memo" placeholder="통화 내용, 다음 할 일 등을 적어두세요" value={memo} onChange={(e) => setMemo(e.target.value)} />
              <div className="pact">
                <a className="btn btn-ghost" href={`tel:${cur.phone}`}>전화하기</a>
                <button type="button" className="btn btn-mint" onClick={() => saveMemo(cur.id)}>메모 저장</button>
              </div>
              <div className="log">
                <span>· {cur.date} 문의 접수</span>
                {cur.status !== "new" && <span>· 담당자가 확인했어요</span>}
                {cur.status === "done" && <span>· 답변 완료로 처리됐어요</span>}
              </div>
            </>
          ) : (
            <div className="pempty">왼쪽에서 문의를 선택하면<br />내용과 처리 상태가 여기에 나와요</div>
          )}
        </aside>
      </div>
      <div className={`scrim${sheetOpen ? " on" : ""}`} onClick={() => setSheetOpen(false)} aria-hidden />

      <div className="noti">
        <h2>새 문의 알림 설정</h2>
        <p className="sub">새 문의가 들어오면 본사 채팅방으로 바로 알려드려요. 이메일·알림톡 받는 곳은 여기서 저장해 두면 발송이 연결될 때 그대로 써요.</p>
        <div className="ngrid">
          <div>
            <div className="nrow">
              <div><b>이메일 알림</b><span>문의가 올 때마다 메일로 받아요</span></div>
              <label className="sw"><input type="checkbox" checked={noti.email} onChange={(e) => saveNoti({ email: e.target.checked })} aria-label="이메일 알림" /><i /></label>
            </div>
            <div className="nfield">
              <label htmlFor="noti-emails">받는 이메일 (쉼표로 여러 명)</label>
              <input id="noti-emails" type="text" defaultValue={noti.emails} placeholder="예) team@example.com, staff@example.com" onBlur={(e) => e.target.value !== noti.emails && saveNoti({ emails: e.target.value })} />
            </div>
          </div>
          <div>
            <div className="nrow">
              <div><b>카카오 알림톡</b><span>담당자 휴대폰으로 받아요</span></div>
              <label className="sw"><input type="checkbox" checked={noti.kakao} onChange={(e) => saveNoti({ kakao: e.target.checked })} aria-label="카카오 알림톡" /><i /></label>
            </div>
            <div className="nfield">
              <label htmlFor="noti-phone">받는 연락처</label>
              <input id="noti-phone" type="text" defaultValue={noti.phone} placeholder="010-0000-0000" onBlur={(e) => e.target.value !== noti.phone && saveNoti({ phone: e.target.value })} />
            </div>
          </div>
        </div>
      </div>
      {toast}
    </div>
  );
}
