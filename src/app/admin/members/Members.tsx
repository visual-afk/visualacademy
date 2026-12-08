"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import type { ManualGroup, Member, MemberOrder } from "@/lib/adminMisc";
import { formatPhone } from "@/lib/format";

/*
 * 회원 관리 — 가입 회원(profiles) · 수강·결제 내역(orders) · 강의 그룹(온라인 수강권한 enrollments)은 읽기,
 * 적립금(point_ledger) · 이용 제한(member_restrictions) · 직접 그룹(member_groups) · 관리자 메모는 /api/admin/members 로 저장.
 */

type LimKey = "login" | "apply" | "write" | "watch";
const LIMS: [LimKey, string, string][] = [
  ["login", "로그인 차단", "로그인 자체가 안 돼요"],
  ["apply", "수강 신청 제한", "새 수업 신청·결제가 안 돼요"],
  ["write", "후기·문의 작성 제한", "후기와 문의 글을 쓸 수 없어요"],
  ["watch", "온라인 시청 제한", "이미 산 온라인 강의도 볼 수 없어요"],
];

async function send<T = Record<string, unknown>>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "저장하지 못했어요");
  return data as T;
}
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

export default function Members({ members: initial, groups: initialGroups }: { members: Member[]; groups: ManualGroup[] }) {
  const [members, setMembers] = useState(initial);
  const [groups, setGroups] = useState(initialGroups);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<"join" | "buy" | "pts">("join");
  const [state, setState] = useState<"all" | "ok" | "lim">("all");
  const [group, setGroup] = useState(""); // "" 전체 · "__none" 그룹 없음 · 강의 그룹 이름 · "g:<id>" 직접 그룹
  const [newGroup, setNewGroup] = useState<string | null>(null); // 그룹 이름 입력 중
  const { toast, showToast } = useToast();
  const patchMember = (id: string, change: Partial<Member>) => setMembers((l) => l.map((x) => (x.id === id ? { ...x, ...change } : x)));
  const [sel, setSel] = useState<string | null>(null);
  const detailRef = useRef<HTMLDivElement>(null);

  const autoNames = [...new Set(members.flatMap((m) => m.groups.map((g) => g.name)))].sort();
  const noneCount = members.filter((m) => !activeGroups(m).length).length;

  const query = q.trim().toLowerCase();
  const qDigits = query.replace(/\D/g, "");
  const list = members
    .filter((m) => {
      const ag = activeGroups(m);
      if (state === "ok" && m.restriction) return false;
      if (state === "lim" && !m.restriction) return false;
      if (group.startsWith("g:")) {
        if (!m.manualGroups.includes(Number(group.slice(2)))) return false;
      } else if (group === "__none" ? ag.length > 0 || m.manualGroups.length > 0 : group && !ag.includes(group)) return false;
      if (!query) return true;
      if (`${m.name} ${m.email} ${m.shop}`.toLowerCase().includes(query)) return true;
      return qDigits.length >= 3 && m.phone.replace(/\D/g, "").includes(qDigits);
    })
    .sort((a, b) =>
      sort === "buy" ? bought(b).n - bought(a).n || b.joined.localeCompare(a.joined)
      : sort === "pts" ? b.points - a.points || b.joined.localeCompare(a.joined)
      : b.joined.localeCompare(a.joined));

  const addGroup = async () => {
    const name = (newGroup ?? "").trim();
    if (!name) return setNewGroup(null);
    try {
      const { group: g } = await send<{ group: ManualGroup }>("/api/admin/member-groups", "POST", { name });
      setGroups((l) => [...l, g]);
      setNewGroup(null);
      showToast("그룹을 만들었어요");
    } catch (e) {
      showToast((e as Error).message);
    }
  };
  const delGroup = async (id: number) => {
    if (!window.confirm("이 그룹을 지울까요? 회원은 그대로 남고 그룹 묶음만 없어져요.")) return;
    try {
      await send(`/api/admin/member-groups?id=${id}`, "DELETE");
      setGroups((l) => l.filter((g) => g.id !== id));
      setMembers((l) => l.map((x) => ({ ...x, manualGroups: x.manualGroups.filter((g) => g !== id) })));
      setGroup("");
      showToast("그룹을 지웠어요");
    } catch (e) {
      showToast((e as Error).message);
    }
  };
  const curGroup = group.startsWith("g:") ? groups.find((g) => g.id === Number(group.slice(2))) : undefined;

  const m = members.find((x) => x.id === sel);

  const pick = (id: string) => {
    setSel(id);
    if (window.innerWidth <= 1000) requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const exportCsv = () => {
    const rows: (string | number)[][] = [["이름", "연락처", "이메일", "매장", "가입일", "그룹", "구매 건수", "구매 금액", "적립금", "이용 제한"]];
    list.forEach((x) => {
      const b = bought(x);
      const gs = [...activeGroups(x), ...x.manualGroups.map((id) => groups.find((g) => g.id === id)?.name ?? "")].filter(Boolean);
      rows.push([x.name, phoneOf(x.phone), x.email, x.shop, x.joined, gs.join(" / "), b.n, b.sum, x.points, x.restriction ? "제한 중" : ""]);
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
        <div className="m"><b>{members.filter((x) => x.restriction).length}</b><span>이용 제한 중</span></div>
        <div className="m"><b>{won(members.reduce((a, x) => a + x.points, 0))}</b><span>적립금 잔액 합계</span></div>
      </div>

      <div className="am-toolbar">
        <div className="am-mfilters">
          <input className="search" placeholder="이름·연락처·이메일 검색" aria-label="회원 검색" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg" role="group" aria-label="상태">
            {([["all", "전체"], ["ok", "정상"], ["lim", "제한 중"]] as const).map(([k, label]) => (
              <button key={k} type="button" className={state === k ? "on" : ""} aria-pressed={state === k} onClick={() => setState(k)}>{label}</button>
            ))}
          </div>
          <select className="am-inp sm" aria-label="정렬" value={sort} onChange={(e) => setSort(e.target.value as "join" | "buy" | "pts")}>
            <option value="join">최근 가입순</option>
            <option value="pts">적립금 많은 순</option>
            <option value="buy">구매 많은 순</option>
          </select>
        </div>
        <button type="button" className="btn btn-ghost" onClick={exportCsv} disabled={!list.length}>엑셀(CSV)로 내보내기</button>
      </div>
      <p className="am-hint" style={{ margin: "-8px 0 16px" }}>엑셀에는 지금 보이는 목록이 그대로 들어가요.</p>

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
            {groups.length ? (
              <div className="am-gsec-list">
                {groups.map((g) => gn(`g:${g.id}`, g.name, members.filter((x) => x.manualGroups.includes(g.id)).length))}
              </div>
            ) : (
              <div className="sub">아직 만든 그룹이 없어요</div>
            )}
            {newGroup == null ? (
              <button type="button" className="am-gn add" onClick={() => setNewGroup("")}>+ 그룹 추가</button>
            ) : (
              <div className="am-inline">
                <input className="am-inp" autoFocus maxLength={30} placeholder="그룹 이름" aria-label="새 그룹 이름" value={newGroup}
                  onChange={(e) => setNewGroup(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") addGroup(); if (e.key === "Escape") setNewGroup(null); }} />
                <button type="button" className="btn btn-mint" onClick={addGroup}>만들기</button>
              </div>
            )}
          </div>
        </nav>

        <div className="am-card">
          {group === "__none" && (
            <div className="am-gbar"><b>그룹 없음</b><div className="sub">지금 시청 중인 온라인 강의가 없는 회원이에요.</div></div>
          )}
          {curGroup && (
            <div className="am-gbar">
              <b>{curGroup.name} <span className="am-chip">직접</span></b>
              <div className="sub">관리자가 직접 만든 그룹이에요. 회원 상세에서 넣고 뺄 수 있어요. <button type="button" className="am-link" onClick={() => delGroup(curGroup.id)}>그룹 지우기</button></div>
            </div>
          )}
          {group && group !== "__none" && !group.startsWith("g:") && (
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
                      <div className="nm">{x.name}{x.restriction && <span className="am-chip red" style={{ marginLeft: 6 }}>제한 중</span>}</div>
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
            <MemberDetail key={m.id} m={m} groups={groups} onChange={(c) => patchMember(m.id, c)} say={showToast} />
          )}
        </div>
      </div>
      {toast}
    </div>
  );
}

function MemberDetail({ m, groups, onChange, say }: { m: Member; groups: ManualGroup[]; onChange: (c: Partial<Member>) => void; say: (t: string) => void }) {
  const [ptMode, setPtMode] = useState<"add" | "sub">("add");
  const [ptAmt, setPtAmt] = useState("");
  const [ptWhy, setPtWhy] = useState("");
  const [lim, setLim] = useState({ login: false, apply: false, write: false, watch: false, ...(m.restriction ?? {}) });
  const [limWhy, setLimWhy] = useState(m.restriction?.reason ?? "");
  const [limUntil, setLimUntil] = useState(m.restriction?.until ?? "");
  const [memo, setMemo] = useState(m.memo);
  const [addTo, setAddTo] = useState("");
  const [busy, setBusy] = useState(false);
  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      return await send(`/api/admin/members/${m.id}`, "POST", body);
    } catch (e) {
      say((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const applyPoints = async () => {
    const n = parseInt(ptAmt.replace(/[^0-9]/g, "") || "0", 10);
    if (!n) return say("금액을 입력해 주세요");
    if (!ptWhy.trim()) return say("사유를 적어 주세요");
    const r = await act({ action: "points", delta: ptMode === "add" ? n : -n, reason: ptWhy });
    if (!r) return;
    onChange({ points: r.balance as number });
    setPtAmt("");
    setPtWhy("");
    say(ptMode === "add" ? `${won(n)} 지급했어요` : `${won(n)} 차감했어요`);
  };
  const saveLim = async (clear = false) => {
    const flags = clear ? { login: false, apply: false, write: false, watch: false } : lim;
    const r = await act({ action: "restrict", ...flags, reason: limWhy, until: limUntil || null });
    if (!r) return;
    const any = Object.values(flags).some(Boolean);
    if (clear) setLim(flags);
    onChange({ restriction: any ? { ...flags, reason: limWhy, until: limUntil || null } : null });
    say(any ? "이용 제한을 저장했어요" : "이용 제한을 모두 풀었어요");
  };
  const saveMemo = async () => {
    if (await act({ action: "memo", memo })) {
      onChange({ memo });
      say("메모를 저장했어요");
    }
  };
  const setGroup = async (groupId: number, on: boolean) => {
    if (await act({ action: "group", groupId, on })) {
      onChange({ manualGroups: on ? [...m.manualGroups, groupId] : m.manualGroups.filter((g) => g !== groupId) });
      setAddTo("");
      say(on ? "그룹에 넣었어요" : "그룹에서 뺐어요");
    }
  };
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
          <select className="am-inp" aria-label="그룹 추가" value={addTo} onChange={(e) => setAddTo(e.target.value)} disabled={!groups.length}>
            <option value="">{groups.length ? "직접 그룹을 골라요" : "만든 직접 그룹이 없어요"}</option>
            {groups.filter((g) => !m.manualGroups.includes(g.id)).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <button type="button" className="btn btn-ghost" disabled={!addTo || busy} onClick={() => setGroup(Number(addTo), true)}>그룹에 넣기</button>
        </div>
        {m.manualGroups.map((id) => (
          <div key={id} className="am-limrow">
            <div><b>{groups.find((g) => g.id === id)?.name ?? "(지운 그룹)"} <span className="am-chip">직접</span></b></div>
            <button type="button" className="btn btn-ghost sm" disabled={busy} onClick={() => setGroup(id, false)}>빼기</button>
          </div>
        ))}
        <p className="am-hint">온라인 강의를 결제 완료하면 그 강의 그룹에 자동으로 들어가고, 바로 영상을 볼 수 있어요. 시청 기간이 끝나면 자동으로 빠져요.</p>
      </div>

      <div className="am-msec">
        <h3>포인트</h3>
        <div className="am-ptbig">{won(m.points)}</div>
        <div className="seg" style={{ marginTop: 12 }}>
          <button type="button" className={ptMode === "add" ? "on" : ""} onClick={() => setPtMode("add")}>지급</button>
          <button type="button" className={ptMode === "sub" ? "on" : ""} onClick={() => setPtMode("sub")}>차감</button>
        </div>
        <input className="am-inp" style={{ marginTop: 8 }} inputMode="numeric" placeholder="금액 (원)" aria-label="포인트 금액" value={ptAmt}
          onChange={(e) => setPtAmt(e.target.value.replace(/[^0-9]/g, ""))} />
        <div className="am-inline">
          <input className="am-inp" placeholder="사유를 직접 적어 주세요 (예: 후기 이벤트 당첨)" aria-label="사유" value={ptWhy} onChange={(e) => setPtWhy(e.target.value)} />
          <button type="button" className="btn btn-mint" disabled={busy} onClick={applyPoints}>적용</button>
        </div>
        <p className="am-hint">구매평을 쓰면 자동으로 쌓여요 (글 1,000원 · 사진 1,500원). 잔액보다 많이 뺄 수 없어요.</p>
      </div>

      <div className="am-msec">
        <h3>이용 제한</h3>
        {LIMS.map(([k, t, d]) => (
          <div key={k} className="am-limrow">
            <div><b>{t}</b><small>{d}</small></div>
            <button type="button" className="am-sw" role="switch" aria-checked={lim[k]} aria-label={t} onClick={() => setLim({ ...lim, [k]: !lim[k] })} />
          </div>
        ))}
        <div className="am-field" style={{ marginTop: 10 }}>
          <label htmlFor="lmWhy">제한 사유 <span className="am-tiny">고객에게는 보이지 않아요</span></label>
          <input className="am-inp" id="lmWhy" value={limWhy} onChange={(e) => setLimWhy(e.target.value)} />
        </div>
        <div className="am-field">
          <label htmlFor="lmUntil">해제 예정일 <span className="am-tiny">비우면 직접 풀 때까지 유지돼요</span></label>
          <input className="am-inp sm" id="lmUntil" type="date" value={limUntil} onChange={(e) => setLimUntil(e.target.value)} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className="btn btn-mint" disabled={busy} onClick={() => saveLim()}>제한 저장</button>
          <button type="button" className="btn btn-ghost" disabled={busy || !m.restriction} onClick={() => saveLim(true)}>모두 해제</button>
        </div>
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
        <textarea className="am-inp" placeholder="이 회원에 대해 기억해 둘 내용 (고객에게 보이지 않아요)" aria-label="관리자 메모" value={memo} onChange={(e) => setMemo(e.target.value)} />
        <div style={{ marginTop: 8 }}><button type="button" className="btn btn-ghost" disabled={busy || memo === m.memo} onClick={saveMemo}>메모 저장</button></div>
      </div>
    </>
  );
}
