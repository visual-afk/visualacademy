"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { useToast } from "@/components/common/useToast";
import { ROUTES } from "@/data/site";
import { FILE_ACCEPT, FILE_BUCKET, fileSize, fileTag, MAX_FILE_BYTES, type CourseFile } from "@/lib/courseFiles";
import { getBrowserSupabase } from "@/lib/supabase/client";

/** ws = 이 영상 뒤에 붙일 기존 워크시트 (2000플랜 파트·강 / 오토사장반 파트) */
export type EditVideo = { id?: string; title: string; url: string; ws: "" | "2000plan" | "autoceo"; wsPart: string; wsLecture: string; files: CourseFile[] };
export type EditPart = { id?: string; title: string; files: CourseFile[]; videos: EditVideo[] };

type Group = { name: string; videos: { title: string; url: string; vimeoId: string }[] };
type Sel = { p: number; v: number };

const newVideo = (title = "", url = ""): EditVideo => ({ title, url, ws: "", wsPart: "", wsLecture: "", files: [] });
const newPart = (title = ""): EditPart => ({ title, files: [], videos: [newVideo()] });
const vimeoId = (u: string) => /vimeo\.com\/(?:video\/)?(\d+)/.exec(u)?.[1] ?? "";
const swap = <T,>(a: T[], i: number, j: number) => {
  if (j < 0 || j >= a.length) return false;
  [a[i], a[j]] = [a[j], a[i]];
  return true;
};

function Player({ url }: { url: string }) {
  const id = vimeoId(url);
  if (!url.trim())
    return (
      <div className="vs-player off">
        <div className="pp"><div className="pb">▶</div><span>Vimeo 주소를 아래에 붙여 넣으면<br />여기에 연결돼요</span></div>
      </div>
    );
  if (!id)
    return (
      <div className="vs-player warn">
        <div className="pp"><div className="pb">!</div><span>Vimeo 주소가 아닌 것 같아요<br />vimeo.com/숫자 형태의 주소를 붙여 넣어 주세요</span></div>
      </div>
    );
  return (
    <div className="vs-player">
      <div className="pp"><div className="pb">▶</div><span>Vimeo 영상 <b>{id}</b>번이 연결됐어요<br />수강생에게는 여기에서 영상이 재생돼요</span></div>
    </div>
  );
}

export default function VideoEditor({ classId, name, initial, vimeoReady }: { classId: number; name: string; initial: EditPart[]; vimeoReady: boolean }) {
  const [parts, setParts] = useState<EditPart[]>(initial.length ? initial : [newPart()]);
  const [mode, setMode] = useState<"flat" | "parts">(initial.length > 1 || initial.some((p) => p.title) ? "parts" : "flat");
  const [sel, setSel] = useState<Sel>({ p: 0, v: 0 });
  const [pasteOpen, setPasteOpen] = useState(-1);
  const [pasteText, setPasteText] = useState("");
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const { toast, showToast } = useToast(2400);
  const router = useRouter();
  const fileIn = useRef<HTMLInputElement>(null);
  const fileTarget = useRef<{ p: number; v: number | null } | null>(null);

  /** 복사본을 고쳐서 넣는다 — fn 이 Sel 을 돌려주면 선택도 옮긴다 */
  const edit = (fn: (ps: EditPart[]) => Sel | void) => {
    setError("");
    const ps = parts.map((x) => ({ ...x, files: [...x.files], videos: x.videos.map((v) => ({ ...v, files: [...v.files] })) }));
    const s = fn(ps);
    setParts(ps);
    if (s) setSel(s);
  };

  const isP = mode === "parts";
  const p = Math.min(sel.p, parts.length - 1);
  const P = parts[p];
  const vi = Math.min(sel.v, P.videos.length - 1);
  const V = vi >= 0 ? P.videos[vi] : undefined;
  const total = parts.reduce((n, x) => n + x.videos.length, 0);
  const fileCount = parts.reduce((n, x) => n + x.files.length + x.videos.reduce((m, v) => m + v.files.length, 0), 0);

  const setVideo = (change: Partial<EditVideo>) =>
    edit((ps) => {
      Object.assign(ps[p].videos[vi], change);
    });

  const switchMode = (m: "flat" | "parts") => {
    if (m === mode) return;
    if (m === "flat") {
      const n = parts.length;
      const all = parts.flatMap((x) => x.videos);
      setParts([{ id: parts[0].id, title: "", files: parts.flatMap((x) => x.files), videos: all.length ? all : [newVideo()] }]);
      setSel({ p: 0, v: 0 });
      setPasteOpen(-1);
      showToast(n > 1 ? `PART ${n}개를 합쳐 영상 ${all.length}개가 한 줄로 이어졌어요` : "PART 없이 영상만 보여줘요");
    } else {
      showToast("지금 영상들이 PART 1이 됐어요 · PART 제목을 적어 주세요");
      setTimeout(() => document.querySelector<HTMLInputElement>(".pt2 .pt-in")?.focus(), 0);
    }
    setMode(m);
  };

  const addPasted = (pi: number) => {
    const lines = pasteText.split("\n").map((x) => x.trim()).filter(Boolean);
    if (!lines.length) return showToast("붙여 넣을 내용이 없어요");
    edit((ps) => {
      // 비어 있는 첫 줄(새 PART 의 빈 영상)은 붙여 넣은 영상으로 바꾼다
      const vs = ps[pi].videos.filter((v) => v.id || v.title.trim() || v.url.trim() || v.files.length);
      const first = vs.length;
      for (const l of lines) {
        if (l.includes("|")) {
          const [t, ...u] = l.split("|");
          vs.push(newVideo(t.trim(), u.join("|").trim()));
        } else if (/vimeo\.com/.test(l)) vs.push(newVideo("", l));
        else vs.push(newVideo(l));
      }
      ps[pi].videos = vs;
      return { p: pi, v: first };
    });
    setPasteOpen(-1);
    setPasteText("");
    showToast(`${lines.length}개 영상을 추가했어요`);
  };

  // 자료 올리기 — 서버가 서명 주소를 주면 브라우저가 Storage 로 바로 올린다 (저장하기를 눌러야 강의에 붙는다)
  const pickFiles = (target: { p: number; v: number | null }) => {
    fileTarget.current = target;
    fileIn.current?.click();
  };
  const upload = async (list: FileList | null) => {
    const t = fileTarget.current;
    if (!t || !list?.length) return;
    setUploading(true);
    setError("");
    const done: CourseFile[] = [];
    try {
      for (const f of Array.from(list)) {
        if (f.size > MAX_FILE_BYTES) {
          setError(`${f.name} — 자료는 ${MAX_FILE_BYTES / 1024 / 1024}MB 이하로 올려주세요`);
          continue;
        }
        const res = await fetch(`/api/admin/classes/${classId}/files`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: f.name, size: f.size }),
        });
        const d = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(d.error ?? `${f.name} 을(를) 올리지 못했어요`);
          continue;
        }
        const { error: upErr } = await getBrowserSupabase().storage.from(FILE_BUCKET).uploadToSignedUrl(d.path, d.token, f, { contentType: f.type || "application/octet-stream" });
        if (upErr) {
          setError(`${f.name} 을(를) 올리지 못했어요: ${upErr.message}`);
          continue;
        }
        done.push({ path: d.path, name: f.name, size: f.size });
      }
      if (done.length) {
        // 올리는 동안 바뀐 내용을 덮지 않게 최신 상태에 붙인다
        setParts((prev) =>
          prev.map((x, pi) =>
            pi !== t.p ? x : t.v == null ? { ...x, files: [...x.files, ...done] } : { ...x, videos: x.videos.map((v, j) => (j === t.v ? { ...v, files: [...v.files, ...done] } : v)) },
          ),
        );
        showToast(`${done.length}개 자료를 올렸어요 · 저장하기를 눌러야 강의에 붙어요`);
      }
    } finally {
      setUploading(false);
      if (fileIn.current) fileIn.current.value = "";
    }
  };

  // Vimeo에서 불러오기 — PART로 나누기면 고른 묶음마다 PART 하나, 아니면 한 줄 뒤에 붙인다 (이미 있는 영상은 건너뜀)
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
    const have = new Set(parts.flatMap((x) => x.videos).map((v) => vimeoId(v.url)).filter(Boolean));
    let added = 0;
    edit((ps) => {
      const blank = (v: EditVideo) => !v.id && !v.title.trim() && !v.url.trim() && !v.files.length;
      for (const g of groups.filter((x) => picked.includes(x.name))) {
        const vs = g.videos.filter((v) => !have.has(v.vimeoId) && have.add(v.vimeoId)).map((v) => newVideo(v.title, v.url));
        if (!vs.length) continue;
        added += vs.length;
        if (isP) {
          const last = ps[ps.length - 1];
          if (!last.title && last.videos.every(blank) && !last.files.length) ps.pop();
          ps.push({ title: g.name, files: [], videos: vs });
        } else {
          ps[0].videos = [...ps[0].videos.filter((v) => !blank(v)), ...vs];
        }
      }
      return isP ? { p: ps.length - 1, v: 0 } : undefined;
    });
    setGroups(null);
    setTimeout(() => showToast(added ? `${added}개 영상을 추가했어요 · 제목 확인 후 저장해주세요` : "새로 추가할 영상이 없어요"), 0);
  };

  const save = async () => {
    const clean = parts.map((x) => ({ ...x, videos: x.videos.filter((v) => v.title.trim() || v.url.trim() || v.files.length) }));
    const flat = !isP;
    const sendParts = flat ? (clean[0].files.length ? [{ id: clean[0].id, title: "", files: clean[0].files }] : []) : clean.map(({ id, title, files }) => ({ id, title, files }));
    const videos = clean.flatMap((x, pi) => x.videos.map((v) => ({ ...v, part: flat ? (sendParts.length ? 0 : undefined) : pi })));
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/classes/${classId}/videos`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ parts: sendParts, videos }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) return setError(d.error ?? "저장하지 못했어요");
      showToast("저장했어요 · 수강생 강의 화면에 바로 반영돼요");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const fileBox = (title: string, sub: string, arr: CourseFile[], target: { p: number; v: number | null }) => (
    <div className="vs-files">
      <h3>{title}<small>{sub}</small></h3>
      {arr.map((f, i) => {
        const [cls, label] = fileTag(f.name);
        return (
          <div className="vs-fl" key={f.path}>
            <span className={`ft ${cls}`}>{label}</span>
            <span className="fn">{f.name}</span>
            <span className="fs">{fileSize(f.size)}</span>
            <button
              className="vbtn sm"
              type="button"
              onClick={() =>
                edit((ps) => {
                  (target.v == null ? ps[target.p].files : ps[target.p].videos[target.v].files).splice(i, 1);
                })
              }
            >
              삭제
            </button>
          </div>
        );
      })}
      <div className="vs-fadd">
        <button className="vbtn sm" type="button" disabled={uploading} onClick={() => pickFiles(target)}>{uploading ? "올리는 중…" : "+ 자료 올리기"}</button>
        {!arr.length && <span className="sub">아직 올린 자료가 없어요</span>}
      </div>
    </div>
  );

  return (
    <div className="wrap vs-wrap">
      <div className="vs-head">
        <div>
          <p className="crumb"><Link href={ROUTES.admin}>관리자</Link> &nbsp;›&nbsp; 영상 구성</p>
          <p className="vs-cat">온라인 강의</p>
          <h1 className="vs-title">{name}</h1>
        </div>
        <div className="vs-headact">
          <span className="vchip mint">수강 중 화면 기준</span>
          <button type="button" className="vbtn primary" onClick={save} disabled={busy || uploading}>{busy ? "저장 중…" : "저장하기"}</button>
        </div>
      </div>
      {error && <p className="vs-err">{error}</p>}

      <div className="vs-grid">
        <div className="vs-main">
          {V ? (
            <>
              <Player url={V.url} />
              <div className="vs-vt">
                <p className="vs-part">{isP && P.title ? `${P.title} · ` : ""}{vi + 1}/{P.videos.length}번째 영상</p>
                <input className="vinp" value={V.title} placeholder="영상 제목" aria-label="영상 제목" onChange={(e) => setVideo({ title: e.target.value })} />
              </div>
              <div className="vfield">
                <label htmlFor="vsUrl">Vimeo 주소</label>
                <div className="vs-url">
                  <input id="vsUrl" className="vinp" value={V.url} placeholder="https://vimeo.com/123456789" onChange={(e) => setVideo({ url: e.target.value.trim() })} />
                  {V.url && (vimeoId(V.url) ? <span className="vchip mint">Vimeo 주소 확인됨</span> : <span className="vchip amber">Vimeo 주소가 아닌 것 같아요</span>)}
                </div>
              </div>
              <div className="vfield vs-ws">
                <label>워크시트 연결</label>
                <div className="ws-pick">
                  <select className="vinp" value={V.ws} onChange={(e) => setVideo({ ws: e.target.value as EditVideo["ws"] })}>
                    <option value="">없음</option>
                    <option value="2000plan">2000플랜</option>
                    <option value="autoceo">오토사장반</option>
                  </select>
                  {V.ws && (
                    <label>
                      <input className="vinp" inputMode="numeric" value={V.wsPart} onChange={(e) => setVideo({ wsPart: e.target.value.replace(/\D/g, "") })} />파트
                    </label>
                  )}
                  {V.ws === "2000plan" && (
                    <label>
                      <input className="vinp" inputMode="numeric" value={V.wsLecture} onChange={(e) => setVideo({ wsLecture: e.target.value.replace(/\D/g, "") })} />강
                    </label>
                  )}
                </div>
                <p className="vhint">워크시트를 붙이면 영상을 다 본 뒤 워크시트를 내야 다음 영상이 열려요.</p>
              </div>
              {fileBox("이 영상 자료", "워크시트 · PPT", V.files, { p, v: vi })}
              {fileBox(isP && P.title ? "이 파트 자료" : "강의 자료", isP ? "교과서 등 · 파트 전체에 붙어요" : "교과서 등 · 강의 전체에 붙어요", P.files, { p, v: null })}
            </>
          ) : (
            <>
              <div className="vs-empty">이 파트에는 아직 영상이 없어요.<br />오른쪽 목록에서 [+ 영상 추가]를 눌러 주세요.</div>
              {fileBox("파트 자료", "교과서 등", P.files, { p, v: null })}
            </>
          )}
        </div>

        <aside className="vs-side">
          <div className="vs-mode">
            <p className="vm-l">영상 묶는 방식</p>
            <div className="vseg">
              <button type="button" className={isP ? "" : "on"} onClick={() => switchMode("flat")}>PART 없이 영상만</button>
              <button type="button" className={isP ? "on" : ""} onClick={() => switchMode("parts")}>PART로 나누기</button>
            </div>
            <p className="vm-h">
              {isP
                ? "큰 주제(PART) 아래에 영상이 들어가요. 수강생에게는 PART 카드가 접혔다 펼쳐져요. 예) 이천플랜, 미용 경영의 신"
                : "영상이 1강, 2강… 한 줄로 이어져요. 영상이 많지 않은 강의에 맞아요. 예) 기초모발과학"}
            </p>
          </div>
          <div className="vs-prog">
            구성<span>{isP ? `PART ${parts.length}개 · ` : ""}영상 {total}개 · 자료 {fileCount}개</span>
          </div>
          {parts.map((part, pi) => (
            <div key={part.id ?? `p${pi}`}>
              {isP && (
                <div className="pt2">
                  <span className="pno">PART {pi + 1}</span>
                  <input
                    className="pt-in"
                    value={part.title}
                    placeholder="PART 제목 (예: 기초 이론)"
                    aria-label={`PART ${pi + 1} 제목`}
                    onChange={(e) =>
                      edit((ps) => {
                        ps[pi].title = e.target.value;
                      })
                    }
                  />
                  <span className="pbs">
                    <button className="vbtn sm" type="button" aria-label="파트 위로" onClick={() => edit((ps) => (swap(ps, pi, pi - 1) ? { p: p === pi ? pi - 1 : p === pi - 1 ? pi : p, v: sel.v } : undefined))}>▲</button>
                    <button className="vbtn sm" type="button" aria-label="파트 아래로" onClick={() => edit((ps) => (swap(ps, pi, pi + 1) ? { p: p === pi ? pi + 1 : p === pi + 1 ? pi : p, v: sel.v } : undefined))}>▼</button>
                    {parts.length > 1 && (
                      <button
                        className="vbtn sm"
                        type="button"
                        aria-label="파트 삭제"
                        onClick={() => {
                          const n = part.videos.filter((v) => v.title || v.url).length;
                          if (n && !window.confirm(`PART ${pi + 1}과 안의 영상 ${n}개를 지울까요? (저장하기를 눌러야 반영돼요)`)) return;
                          edit((ps) => {
                            ps.splice(pi, 1);
                            return { p: 0, v: 0 };
                          });
                        }}
                      >
                        ×
                      </button>
                    )}
                  </span>
                </div>
              )}
              {part.videos.map((v, j) => {
                const cur = pi === p && j === vi;
                return (
                  <div key={v.id ?? `v${pi}-${j}`} className={`vd2${cur ? " cur" : ""}`} onClick={() => setSel({ p: pi, v: j })}>
                    <span className="no">{j + 1}강</span>
                    <span className={`tt${v.title ? "" : " none"}`}>{v.title || "제목 없음"}</span>
                    <span className="ln">{v.files.length > 0 && <i>자료 {v.files.length}</i>}</span>
                    <span className="vx" onClick={(e) => e.stopPropagation()}>
                      <button className="vbtn sm" type="button" aria-label="위로" onClick={() => edit((ps) => (swap(ps[pi].videos, j, j - 1) ? { p: pi, v: j - 1 } : undefined))}>▲</button>
                      <button className="vbtn sm" type="button" aria-label="아래로" onClick={() => edit((ps) => (swap(ps[pi].videos, j, j + 1) ? { p: pi, v: j + 1 } : undefined))}>▼</button>
                      <button
                        className="vbtn sm"
                        type="button"
                        aria-label="영상 삭제"
                        onClick={() =>
                          edit((ps) => {
                            ps[pi].videos.splice(j, 1);
                            return { p: pi, v: Math.max(0, j - 1) };
                          })
                        }
                      >
                        ×
                      </button>
                    </span>
                  </div>
                );
              })}
              <div className="vs-pact">
                <button
                  className="vbtn sm"
                  type="button"
                  onClick={() =>
                    edit((ps) => {
                      ps[pi].videos.push(newVideo());
                      return { p: pi, v: ps[pi].videos.length - 1 };
                    })
                  }
                >
                  + 영상 추가
                </button>
                <button className="vbtn sm" type="button" onClick={() => setPasteOpen(pasteOpen === pi ? -1 : pi)}>여러 개 붙여넣기</button>
              </div>
              {pasteOpen === pi && (
                <div className="vs-paste">
                  <textarea
                    className="vinp"
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={"한 줄에 영상 하나씩 적어요\n영상 제목 | https://vimeo.com/123456789\n(주소만 적어도 돼요)"}
                  />
                  <div style={{ marginTop: 8 }}>
                    <button className="vbtn sm primary" type="button" onClick={() => addPasted(pi)}>{isP ? "이 PART에 추가" : "추가"}</button>
                  </div>
                </div>
              )}
            </div>
          ))}
          {isP && (
            <div className="vs-addp">
              <button
                className="vbtn sm"
                type="button"
                onClick={() =>
                  edit((ps) => {
                    ps.push(newPart());
                    return { p: ps.length - 1, v: 0 };
                  })
                }
              >
                + PART 추가
              </button>
            </div>
          )}
          {vimeoReady && (
            <div className="vs-vimeo">
              {!groups ? (
                <button type="button" className="vbtn sm" onClick={openVimeo} disabled={loading}>{loading ? "불러오는 중…" : "Vimeo에서 불러오기"}</button>
              ) : (
                <>
                  <p className="vm-l">가져올 영상 묶음을 고르세요{isP ? " · 묶음마다 PART 하나가 돼요" : ""}</p>
                  <div className="vs-groups">
                    {groups.map((g) => (
                      <label key={g.name}>
                        <input type="checkbox" checked={picked.includes(g.name)} onChange={(e) => setPicked((x) => (e.target.checked ? [...x, g.name] : x.filter((n) => n !== g.name)))} />
                        {g.name} <span>({g.videos.length}개)</span>
                      </label>
                    ))}
                  </div>
                  <div className="vs-pact" style={{ padding: "10px 0 0", borderTop: 0 }}>
                    <button type="button" className="vbtn sm primary" onClick={importPicked} disabled={!picked.length}>
                      {picked.length ? `${groups.filter((g) => picked.includes(g.name)).reduce((n, g) => n + g.videos.length, 0)}개 가져오기` : "가져오기"}
                    </button>
                    <button type="button" className="vbtn sm" onClick={() => setGroups(null)}>취소</button>
                  </div>
                </>
              )}
            </div>
          )}
        </aside>
      </div>

      <p className="vhint vs-foot">
        Vimeo에서 영상마다 공개 범위를 &lsquo;숨김&rsquo;이나 &lsquo;비공개 링크&rsquo;로 두고, 임베드 허용 도메인에 아카데미 주소를 넣어주세요. 영상을 지우면 그 영상의 수강 진도도 함께 사라져요. 자료는 PDF·PPT·워드·엑셀·한글·ZIP, 파일당 {MAX_FILE_BYTES / 1024 / 1024}MB까지 올릴 수 있어요.
      </p>
      <input ref={fileIn} type="file" multiple accept={FILE_ACCEPT} hidden onChange={(e) => upload(e.target.files)} />
      {toast}
    </div>
  );
}
