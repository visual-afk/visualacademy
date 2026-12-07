"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";

/** ws = 이 강의 뒤에 붙일 기존 워크시트 (2000플랜 파트·강 / 오토사장반 파트) */
type Row = { id?: string; title: string; url: string; ws: "" | "2000plan" | "autoceo"; wsPart: string; wsLecture: string };
const EMPTY: Row = { title: "", url: "", ws: "", wsPart: "", wsLecture: "" };

type Group = { name: string; videos: { title: string; url: string; vimeoId: string }[] };

const vimeoIdOf = (url: string) => url.match(/vimeo\.com\/(?:video\/)?(\d+)/)?.[1] ?? url.trim();

export default function VideoEditor({ classId, name, initial, vimeoReady }: { classId: number; name: string; initial: Row[]; vimeoReady: boolean }) {
  const [rows, setRows] = useState<Row[]>(initial.length ? initial : [EMPTY]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { toast, showToast } = useToast();
  const router = useRouter();

  const set = (i: number, change: Partial<Row>) => {
    setError("");
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...change } : r)));
  };
  const move = (i: number, d: -1 | 1) =>
    setRows((rs) => {
      const next = [...rs];
      [next[i], next[i + d]] = [next[i + d], next[i]];
      return next;
    });

  // Vimeo에서 불러오기 — 고른 묶음의 영상을 순서대로 뒤에 붙이고, 이미 있는 영상은 건너뛴다 (저장은 따로 눌러야 반영)
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const openVimeo = async () => {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/vimeo");
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setError(d.error ?? "Vimeo 에서 불러오지 못했어요");
      setGroups(d.groups);
      setPicked([]);
    } finally {
      setLoading(false);
    }
  };
  const importPicked = () => {
    if (!groups) return;
    const have = new Set(rows.filter((r) => r.url.trim()).map((r) => vimeoIdOf(r.url)));
    const add = groups
      .filter((g) => picked.includes(g.name))
      .flatMap((g) => g.videos)
      .filter((v) => !have.has(v.vimeoId) && have.add(v.vimeoId))
      .map((v): Row => ({ ...EMPTY, title: v.title, url: v.url }));
    setRows((rs) => [...rs.filter((r) => r.id || r.title.trim() || r.url.trim()), ...add]);
    setGroups(null);
    showToast(add.length ? `${add.length}개 영상을 추가했어요 · 제목 확인 후 저장해주세요` : "새로 추가할 영상이 없어요");
  };

  const save = async () => {
    const filled = rows.filter((r) => r.title.trim() || r.url.trim());
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/classes/${classId}/videos`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videos: filled }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setError(d.error ?? "저장하지 못했어요");
      showToast("저장했어요 · 수강생 강의 화면에 바로 반영돼요");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wrap">
      <div className="page-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 강의 영상</p>
          <h1>{name}</h1>
          <p>Vimeo 영상 주소를 강의 순서대로 넣어주세요. 비공개 링크(vimeo.com/123456/abcdef)도 그대로 붙여 넣으면 돼요.</p>
        </div>
        <button type="button" className="btn btn-mint" onClick={save} disabled={busy}>{busy ? "저장 중…" : "저장하기"}</button>
      </div>

      <div className="table-card">
        <div className="table-scroll">
          <table>
            <thead><tr><th style={{ width: 48 }}>순서</th><th>강의 제목</th><th>Vimeo 주소</th><th style={{ width: 250 }}>워크시트</th><th style={{ width: 150 }} /></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id ?? `new-${i}`}>
                  <td className="cell-order">{i + 1}강</td>
                  <td><input className="search" style={{ width: "100%" }} placeholder="예) 1강 모발의 구조" value={r.title} onChange={(e) => set(i, { title: e.target.value })} /></td>
                  <td><input className="search" style={{ width: "100%" }} placeholder="https://vimeo.com/123456789" value={r.url} onChange={(e) => set(i, { url: e.target.value })} /></td>
                  <td>
                    <div className="ws-pick">
                      <select value={r.ws} onChange={(e) => set(i, { ws: e.target.value as Row["ws"] })}>
                        <option value="">없음</option>
                        <option value="2000plan">2000플랜</option>
                        <option value="autoceo">오토사장반</option>
                      </select>
                      {r.ws && (
                        <label>
                          <input inputMode="numeric" value={r.wsPart} onChange={(e) => set(i, { wsPart: e.target.value.replace(/\D/g, "") })} />파트
                        </label>
                      )}
                      {r.ws === "2000plan" && (
                        <label>
                          <input inputMode="numeric" value={r.wsLecture} onChange={(e) => set(i, { wsLecture: e.target.value.replace(/\D/g, "") })} />강
                        </label>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className="row-actions">
                      <button type="button" className="ca-btn" disabled={i === 0} onClick={() => move(i, -1)} aria-label="위로">↑</button>
                      <button type="button" className="ca-btn" disabled={i === rows.length - 1} onClick={() => move(i, 1)} aria-label="아래로">↓</button>
                      <button type="button" className="ca-btn danger" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>삭제</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: 16 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <button type="button" className="ca-btn" style={{ flex: "none", padding: "11px 18px" }} onClick={() => setRows((rs) => [...rs, EMPTY])}>+ 강의 추가</button>
            {vimeoReady && !groups && (
              <button type="button" className="ca-btn" style={{ flex: "none", padding: "11px 18px" }} onClick={openVimeo} disabled={loading}>
                {loading ? "불러오는 중…" : "Vimeo에서 불러오기"}
              </button>
            )}
          </div>
          {groups && (
            <div style={{ marginTop: 12, padding: 14, border: "1px solid var(--line)", borderRadius: 12 }}>
              <p style={{ margin: "0 0 10px", fontSize: 13, fontWeight: 700 }}>가져올 영상 묶음을 고르세요 · 고른 순서가 아니라 이름 순으로 붙어요</p>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px" }}>
                {groups.map((g) => (
                  <label key={g.name} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, cursor: "pointer" }}>
                    <input
                      type="checkbox"
                      checked={picked.includes(g.name)}
                      onChange={(e) => setPicked((p) => (e.target.checked ? [...p, g.name] : p.filter((n) => n !== g.name)))}
                    />
                    {g.name} <span style={{ color: "var(--ink-3)" }}>({g.videos.length}개)</span>
                  </label>
                ))}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <button type="button" className="ca-btn primary" style={{ flex: "none", padding: "11px 18px" }} onClick={importPicked} disabled={!picked.length}>
                  {picked.length ? `${groups.filter((g) => picked.includes(g.name)).reduce((n, g) => n + g.videos.length, 0)}개 가져오기` : "가져오기"}
                </button>
                <button type="button" className="ca-btn" style={{ flex: "none", padding: "11px 18px" }} onClick={() => setGroups(null)}>취소</button>
              </div>
            </div>
          )}
          {error && <p className="err" style={{ color: "var(--red-d)", fontSize: 14, margin: "12px 0 0" }}>{error}</p>}
        </div>
      </div>
      <p className="cell-tax">
        워크시트를 붙인 강의는 영상을 다 본 뒤 그 워크시트를 내야 다음 강의가 열려요. 문항·AI 첨삭·결과 메일은 기존 2000플랜·오토사장반 시스템 그대로예요.
        <br />
        Vimeo에서 영상마다 공개 범위를 &lsquo;숨김&rsquo;이나 &lsquo;비공개 링크&rsquo;로 두고, 임베드 허용 도메인에 아카데미 주소를 넣어주세요. 강의를 지우면 그 강의의 수강 진도도 함께 사라져요.
      </p>
      {toast}
    </div>
  );
}
