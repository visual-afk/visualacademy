import "server-only";
import { parseVimeo } from "./vod";

/*
 * Vimeo API — 관리자가 Vimeo 폴더 안의 영상을 한 번에 불러올 때만 쓴다.
 * 토큰: vimeo.com 개발자 앱 > 개인 액세스 토큰 (권한 public · private) → VIMEO_ACCESS_TOKEN
 */

const API = "https://api.vimeo.com";

export function vimeoConfigured(): boolean {
  return Boolean(process.env.VIMEO_ACCESS_TOKEN);
}

export type VimeoVideo = { title: string; url: string; vimeoId: string; durationSec: number };
export type VimeoGroup = { name: string; videos: VimeoVideo[] };

type Page<T> = { data: T[]; paging?: { next: string | null } };

/** 페이지를 끝까지 따라가며 모은다 (한 페이지 최대 100개) */
async function getAll<T>(path: string): Promise<T[]> {
  const out: T[] = [];
  let next: string | null = path;
  while (next) {
    const res = await fetch(`${API}${next}`, {
      headers: { Authorization: `bearer ${process.env.VIMEO_ACCESS_TOKEN}`, Accept: "application/vnd.vimeo.*+json;version=3.4" },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(res.status === 401 ? "Vimeo 토큰이 올바르지 않아요" : (body.error ?? `Vimeo 응답 오류 (${res.status})`));
    }
    const page = (await res.json()) as Page<T>;
    out.push(...page.data);
    next = page.paging?.next ?? null;
  }
  return out;
}

const byName = (a: string, b: string) => a.localeCompare(b, "ko", { numeric: true });

/** "PART1_1(최종).MOV" → "PART1_1" · "모발과학_10강(자막 수정).mp4" → "모발과학_10강" */
const cleanTitle = (name: string) =>
  name
    .normalize("NFC") // Mac 에서 올린 파일 이름은 한글이 자모로 풀려(NFD) 있어 묶음·정리가 어긋난다
    .replace(/\.(mov|mp4|m4v|avi|mkv|wmv)$/i, "")
    .replace(/\s*\([^)]*(최종|수정)[^)]*\)/g, "")
    .trim();

/**
 * 내 계정의 영상 전체를 묶음별로 — Vimeo 폴더에 넣어뒀으면 폴더 이름, 아니면 파일 이름의 "_" 앞부분
 * (PART1_3 → PART1, 모발과학_2강 → 모발과학). 묶음 안은 파일 이름 순(1, 2, … 10).
 */
export async function listVideoGroups(): Promise<VimeoGroup[]> {
  const rows = await getAll<{ name: string; link: string; uri: string; duration: number; parent_folder: { name: string } | null }>(
    "/me/videos?per_page=100&fields=name,link,uri,duration,parent_folder.name",
  );
  const groups = new Map<string, VimeoVideo[]>();
  for (const v of rows) {
    // 비공개 링크 영상은 link 가 vimeo.com/123/abcdef 형태라 해시까지 같이 들어온다
    const parsed = parseVimeo(v.link) ?? { id: v.uri.split("/").pop()!, hash: null };
    const title = cleanTitle(v.name);
    const key = v.parent_folder?.name.normalize("NFC") ?? (title.includes("_") ? title.split("_")[0] : "기타");
    const list = groups.get(key) ?? [];
    list.push({ title, url: `https://vimeo.com/${parsed.id}${parsed.hash ? `/${parsed.hash}` : ""}`, vimeoId: parsed.id, durationSec: v.duration });
    groups.set(key, list);
  }
  return [...groups.entries()]
    .map(([name, videos]) => ({ name, videos: videos.sort((a, b) => byName(a.title, b.title)) }))
    .sort((a, b) => byName(a.name, b.name));
}
