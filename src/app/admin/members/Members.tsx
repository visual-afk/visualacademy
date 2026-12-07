"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ROUTES } from "@/data/site";
import type { Member, MemberOrder } from "@/lib/adminMisc";
import { formatPhone } from "@/lib/format";

/*
 * 회원 관리 — 가입 회원(profiles) · 수강·결제 내역(orders) · 강의 그룹(온라인 수강권한 enrollments)은 실제 데이터로 읽기만.
 * 포인트 · 이용 제한 · 직접 그룹 · 관리자 메모는 DB 에 없어서 자리만 두고 막아 둔다 (이유를 화면에 적음).
 */

const BACKEND = "백엔드 연결 후 사용할 수 있어요.";
const LIMS: [string, string][] = [
  ["로그인 차단", "로그인 자체가 안 돼요"],
  ["수강 신청 제한", "새 수업 신청·결제가 안 돼요"],
  ["후기·문의 작성 제한", "후기와 문의 글을 쓸 수 없어요"],
  ["온라인 시청 제한", "이미 산 온라인 강의도 볼 수 없어요"],
];
const BOUGHT = ["수강확정", "수강완료", "취소신청"];
const STATUS_CHIP: Record<string, [string, string]> = {
  입금대기: ["입금대기", "amber"],
  수강확정: ["수강확정", "amber"],
  수강완료: ["수강완료", "mint"],
  취소신청: ["취소신청", "red"],
  신청취소: ["신청취소", "red"],
};

const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const dot = (d: string) => d.replace(/-/g, ".");
const phoneOf = (p: string) => (p ? formatPhone(p) : "-");

function bought(m: Member) {
  const l = m.orders.filter((o) => BOUGHT.includes(o.status));
  return { n: l.length, sum: l.reduce((s, o) => s + o.amount - o.refunded, 0) };
}
const activeGroups = (m: Member) => [...new Set(m.groups.filter((g) => !g.ended).map((g) => g.name))];

function orderChip(o: MemberOrder): [string, string] {
  if (o.status === "신청취소" && o.refunded > 0) return ["환불완료", "red"];
  return STATUS_CHIP[o.status] ?? [o.status, ""];
}

/** 브라우저 내려받기 — UTF-8 BOM 을 붙여 엑셀에서 한글이 깨지지 않게 */
function downloadCsv(name: string, rows: (string | number)[][]) {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(["﻿" + rows.map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Members({ members }: { members: Member[] }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"join" | "buy">("join");
  const [group, setGroup] = useState(""); // "" 전체 · "__none" 그룹 없음 · 강의 그룹 이름
  const [sel, setSel] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const autoNames = [...new Set(members.flatMap((m) => m.groups.map((g) => g.name)))].sort();
  const noneCount = members.filter((m) => !activeGroups(m).length).length;

  const query = q.trim().toLowerCase();
  const qDigits = query.replace(/\D/g, "");
  const list = members
    .filter((m) => {
      const ag = activeGroups(m);
      if (group === "__none" ? ag.length > 0 : group && !ag.includes(group)) return false;
      if (!query) return true;
      if (`${m.name} ${m.email} ${m.shop}`.toLowerCase().includes(query)) return true;
      return qDigits.length >= 3 && m.phone.replace(/\D/g, "").includes(qDigits);
    })
    .sort((a, b) => (sort === "buy" ? bought(b).n - bought(a).n || b.joined.localeCompare(a.joined) : b.joined.localeCompare(a.joined)));

  const m = members.find((x) => x.id === sel);

  const pick = (id: string) => {
    setSel(id);
    if (window.innerWidth <= 1000) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const exportCsv = () => {
    const rows: (string | number)[][] = [["이름", "연락처", "이메일", "매장", "가입일", "그룹", "구매 건수", "구매 금액"]];
    list.forEach((x) => {
      const b = bought(x);
      rows.push([x.name, phoneOf(x.phone), x.email, x.shop, x.joined, activeGroups(x).join(" / "), b.n, b.sum]);
    });
    downloadCsv("회원목록.csv", rows);
  };

  const gn = (key: string, label: string, count: number, extra = "") => (
    <button key={key || "all"} type="button" className={`am-gn${group === key ? " on" : ""}${extra}`} aria-pressed={group === key} onClick={() => setGroup(key)}>
      <span>{label}</span><b>{count}</b>
    </button>
  );

  return (
    <div className="wrap am-page">
      <div className="page-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 회원</p>
          <h1>회원 관리</h1>
          <p>가입한 회원을 찾아서 포인트를 주거나 빼고, 이용을 제한할 수 있어요.</p>
        </div>
      </div>

      <div className="am-mini">
        <div className="m"><b>{members.length.toLocaleString("ko-KR")}</b><span>전체 회원</span></div>
        <div className="m off"><b>-</b><span>이용 제한 중 · 백엔드 연결 후</span></div>
        <div className="m off"><b>-</b><span>포인트 잔액 합계 · 백엔드 연결 후</span></div>
      </div>

      <div className="am-toolbar">
        <div className="am-mfilters">
          <input className="search" placeholder="이름·연락처·이메일 검색" aria-label="회원 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg" role="group" aria-label="상태">
            <button type="button" className="on" aria-pressed>전체</button>
            <button type="button" disabled>정상</button>
            <button type="button" disabled>제한 중</button>
          </div>
          <select className="am-inp sm" aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as "join" | "buy")}>
            <option value="join">최근 가입순</option>
            <option value="pts" disabled>포인트 많은 순 (백엔드 연결 후)</option>
            <option value="buy">구매 많은 순</option>
          </select>
        </div>
        <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={!list.length}>엑셀(CSV)로 내보내기</button>
      </div>
      <p className="am-hint" style={{ margin: "-8px 0 16px" }}>정상·제한 중 보기는 이용 제한 기능이 생기면 쓸 수 있어요. 엑셀에는 지금 보이는 목록이 그대로 들어가요.</p>

      <div className="am-mbwrap">
        <nav className="am-card am-grpnav" aria-label="회원 그룹">
          <div className="am-gn-top">
            {gn("", "전체 사용자", members.length)}
            {gn("__none", "그룹 없음", noneCount)}
          </div>
          <div className="am-gsec s-auto">
            <div className="am-gsec-h"><span>강의 그룹</span><small>온라인 강의 결제하면 자동으로 들어가요</small></div>
            <div className="am-gsec-list">
              {autoNames.length ? (
                autoNames.map((n) => {
                  const c = members.filter((x) => activeGroups(x).includes(n)).length;
                  return gn(n, n, c, c ? "" : " ended");
                })
              ) : (
                <div className="sub">온라인 강의 수강생이 생기면 여기에 나와요</div>
              )}
            </div>
          </div>
          <div className="am-gsec s-man">
            <div className="am-gsec-h"><span>직접 그룹</span><small>관리자가 직접 만들고 회원을 넣어요</small></div>
            <div className="sub">아직 만든 그룹이 없어요</div>
            <button type="button" className="am-gn add" disabled>+ 그룹 추가</button>
            <div className="am-reason">직접 그룹은 그룹 저장소가 생기면 만들 수 있어요. {BACKEND}</div>
          </div>
        </nav>

        <div className="am-card">
          {group === "__none" && (
            <div className="am-gbar"><b>그룹 없음</b><div className="sub">지금 시청 중인 온라인 강의가 없는 회원이에요.</div></div>
          )}
          {group && group !== "__none" && (
            <div className="am-gbar">
              <b>{group} <span className="am-chip blue">자동</span></b>
              <div className="sub">온라인 강의와 연결된 그룹이에요. 결제가 완료되면 들어오고, 시청 기간이 끝나면 빠져요. 여기서는 바꿀 수 없어요.</div>
            </div>
          )}
          <div className="am-rows">
            {list.length ? (
              list.map((x) => {
                const b = bought(x);
                const ag = activeGroups(x);
                return (
                  <button key={x.id} type="button" className={`am-row am-mrow${sel === x.id ? " sel" : ""}`} aria-pressed={sel === x.id} onClick={() => pick(x.id)}>
                    <div>
                      <div className="nm">{x.name}</div>
                      <div className="sub">{phoneOf(x.phone)} · 가입 {dot(x.joined)}</div>
                      {ag.length > 0 && (
                        <div className="chips">
                          {ag.slice(0, 2).map((n) => <span key={n} className="am-chip">{n}</span>)}
                          {ag.length > 2 && <span className="am-chip">+{ag.length - 2}</span>}
                        </div>
                      )}
                    </div>
                    <div className="r">
                      <div className="nm">{b.n}건</div>
                      <div className="sub">구매 {won(b.sum)}</div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="am-empty">
                <b>{members.length ? "조건에 맞는 회원이 없어요" : "아직 가입한 회원이 없어요"}</b>
                {members.length ? "검색어나 그룹을 바꿔 보세요." : "회원이 가입하면 여기에 모여요."}
              </div>
            )}
          </div>
        </div>

        <div className="am-card" ref={detailRef}>
          {!m ? (
            <div className="am-empty"><b>회원을 골라 주세요</b>목록에서 회원을 누르면 수강·결제 내역과 그룹을 여기서 볼 수 있어요.</div>
          ) : (
            <MemberDetail m={m} />
          )}
        </div>
      </div>
    </div>
  );
}

function MemberDetail({ m }: { m: Member }) {
  const b = bought(m);
  const groupOf = (cls: string) => m.groups.find((g) => g.name === cls);
  const pending = m.orders.filter((o) => o.online && o.status === "입금대기");
  return (
    <>
      <div className="am-mname">{m.name}</div>
      <div className="am-mkv">
        <span>연락처</span><b>{phoneOf(m.phone)}</b>
        <span>이메일</span><b>{m.email || "-"}</b>
        {m.shop && <><span>매장</span><b>{m.shop}</b></>}
        <span>가입일</span><b>{dot(m.joined)}</b>
        <span>구매</span><b>{b.n}건 · {won(b.sum)}</b>
      </div>

      <div className="am-msec">
        <h3>그룹</h3>
        {m.groups.length || pending.length ? (
          <>
            {m.groups.map((g, i) => (
              <div key={g.name + i} className="am-limrow">
                <div>
                  <b>{g.name} <span className={`am-chip${g.ended ? "" : " blue"}`}>자동</span></b>
                  <small>
                    {g.ended
                      ? `시청 기간이 ${dot(g.until!)}에 끝나서 그룹에서 빠졌어요`
                      : `${g.source === "admin" ? "관리자가 수강권한을 줬어요" : g.source === "imweb" ? "예전 사이트에서 옮겨 왔어요" : "결제 완료로 들어왔어요"} · ${g.until ? `${dot(g.until)}까지` : "기한 없음"}`}
                  </small>
                </div>
              </div>
            ))}
            {pending.map((o) => (
              <div key={o.orderNo} className="am-limrow">
                <div><b>{o.className} <span className="am-chip amber">입금 대기</span></b><small>입금이 확인되면 자동으로 들어가요</small></div>
              </div>
            ))}
          </>
        ) : (
          <div className="am-hint" style={{ marginTop: 0 }}>속한 그룹이 아직 없어요.</div>
        )}
        <div className="am-inline">
          <select className="am-inp" aria-label="그룹 추가" disabled><option>직접 그룹을 골라요</option></select>
          <button type="button" className="btn btn-ghost" disabled>그룹에 넣기</button>
        </div>
        <div className="am-reason">직접 그룹에 넣기는 그룹 저장소가 생기면 쓸 수 있어요. {BACKEND}</div>
        <p className="am-hint">온라인 강의를 결제 완료하면 그 강의 그룹에 자동으로 들어가고, 바로 영상을 볼 수 있어요. 시청 기간이 끝나면 자동으로 빠져요.</p>
      </div>

      <div className="am-msec">
        <h3>포인트</h3>
        <div className="am-ptbig">-</div>
        <div className="seg" style={{ marginTop: 12 }}>
          <button type="button" className="on" disabled>지급</button>
          <button type="button" disabled>차감</button>
        </div>
        <input className="am-inp" style={{ marginTop: 8 }} inputMode="numeric" placeholder="금액 (원)" aria-label="포인트 금액" disabled />
        <div className="am-inline">
          <input className="am-inp" placeholder="사유를 직접 적어 주세요 (예: 후기 이벤트 당첨)" aria-label="사유" disabled />
          <button type="button" className="btn btn-mint" disabled>적용</button>
        </div>
        <div className="am-reason">포인트는 아직 사이트에 없어요. 포인트 잔액·내역 저장소가 생기면 지급·차감할 수 있어요.</div>
      </div>

      <div className="am-msec">
        <h3>이용 제한</h3>
        {LIMS.map(([t, d]) => (
          <div key={t} className="am-limrow">
            <div><b>{t}</b><small>{d}</small></div>
            <button type="button" className="am-sw" role="switch" aria-checked="false" aria-label={t} disabled />
          </div>
        ))}
        <div className="am-field" style={{ marginTop: 10 }}>
          <label htmlFor="lmWhy">제한 사유 <span className="am-tiny">고객에게는 보이지 않아요</span></label>
          <input className="am-inp" id="lmWhy" disabled />
        </div>
        <div className="am-field">
          <label htmlFor="lmUntil">해제 예정일 <span className="am-tiny">비우면 직접 풀 때까지 유지돼요</span></label>
          <input className="am-inp sm" id="lmUntil" type="date" disabled />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-mint" disabled>제한 저장</button>
          <button type="button" className="btn btn-ghost" disabled>모두 해제</button>
        </div>
        <div className="am-reason">이용 제한은 로그인·신청·작성·시청을 막는 서버 기능이 생기면 쓸 수 있어요. {BACKEND}</div>
      </div>

      <div className="am-msec">
        <h3>수강·결제 내역</h3>
        {m.orders.length ? (
          <>
            {m.orders.map((o) => {
              const [label, cls] = orderChip(o);
              const g = o.online && BOUGHT.includes(o.status) ? groupOf(o.className) : undefined;
              return (
                <div key={o.orderNo} className="am-mlog">
                  <span>
                    {o.className} · {won(o.amount - o.refunded)}
                    <span className="sub">
                      {dot(o.at)} 신청 · {o.orderNo}
                      {o.refunded > 0 && o.status !== "신청취소" ? ` · 부분환불 −${won(o.refunded)}` : ""}
                      {g?.until ? ` · 시청 ${dot(g.until)}까지${g.ended ? " (끝났어요)" : ""}` : ""}
                    </span>
                  </span>
                  <span className={`am-chip ${cls}`}>{label}</span>
                </div>
              );
            })}
            <div style={{ marginTop: 10 }}>
              <Link className="am-link" href={ROUTES.adminPayments}>결제 내역에서 보기</Link>
            </div>
          </>
        ) : (
          <div className="am-hint" style={{ marginTop: 0 }}>구매 내역이 없어요.</div>
        )}
      </div>

      <div className="am-msec">
        <h3>관리자 메모</h3>
        <textarea className="am-inp" placeholder="이 회원에 대해 기억해 둘 내용 (고객에게 보이지 않아요)" aria-label="관리자 메모" disabled />
        <div style={{ marginTop: 8 }}><button type="button" className="btn btn-ghost" disabled>메모 저장</button></div>
        <div className="am-reason">관리자 메모는 저장할 곳(회원 메모 칸)이 생기면 쓸 수 있어요.</div>
      </div>
    </>
  );
}
