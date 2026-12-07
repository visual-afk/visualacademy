/**
 * 엑셀(CSV) 내려받기 — 브라우저 전용 (클라이언트 컴포넌트에서만 부른다).
 * UTF-8 BOM 을 붙여 엑셀에서 한글이 깨지지 않게 하고, 파일 이름 끝에 오늘 날짜를 붙인다.
 */
export type CsvCell = string | number | null | undefined;

function cell(v: CsvCell): string {
  let t = String(v ?? "");
  // 엑셀이 수식으로 읽지 않도록 (=, +, @ 로 시작하는 값)
  if (/^[=+@\t\r]/.test(t)) t = `'${t}`;
  return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

export function toCsv(head: string[], rows: CsvCell[][]): string {
  return "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

export function downloadCsv(name: string, head: string[], rows: CsvCell[][]): void {
  const blob = new Blob([toCsv(head, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
