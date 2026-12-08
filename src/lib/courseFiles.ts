/* 온라인 강의 자료 (워크시트 · PPT · 교과서) — 관리자 영상 구성과 수강 화면이 같이 쓴다 */

/** 비공개 버킷 — 수강생은 /api/me/courses/[id]/files 가 권한을 확인한 뒤 잠깐 열리는 주소로 받는다 */
export const FILE_BUCKET = "class-files";
export const MAX_FILE_BYTES = 50 * 1024 * 1024;

export type CourseFile = { path: string; name: string; size: number };

export function fileSize(n: number): string {
  return n >= 1048576 ? `${(n / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(n / 1024))}KB`;
}

/** 확장자 → [색 class, 표시 이름] */
export function fileTag(name: string): [string, string] {
  const e = (name.split(".").pop() ?? "").toLowerCase();
  if (e === "pdf") return ["pdf", "PDF"];
  if (/^pptx?$/.test(e)) return ["ppt", "PPT"];
  if (/^xlsx?$/.test(e)) return ["xls", "엑셀"];
  if (/^docx?$/.test(e)) return ["doc", "문서"];
  if (/^hwpx?$/.test(e)) return ["", "한글"];
  if (/^(zip|7z)$/.test(e)) return ["", "ZIP"];
  return ["", "파일"];
}

export const FILE_ACCEPT = ".pdf,.ppt,.pptx,.doc,.docx,.xls,.xlsx,.hwp,.hwpx,.zip,.png,.jpg,.jpeg";

/** 저장된 jsonb → CourseFile[] (형식이 어긋난 항목은 버린다) */
export function asFiles(v: unknown): CourseFile[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((f): f is CourseFile => !!f && typeof f.path === "string" && typeof f.name === "string")
    .map((f) => ({ path: f.path, name: f.name, size: Number(f.size) || 0 }));
}

/** 초 → "45분" · "1시간 20분" */
export function totalLabel(sec: number): string {
  const m = Math.round(sec / 60);
  return m >= 60 ? `${Math.floor(m / 60)}시간 ${m % 60}분` : `${m}분`;
}
