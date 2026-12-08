/* 수업 날짜 여러 개 (12.08) — 서버·브라우저 어디서나 쓰는 순수 함수.
   'pick' = 날짜 중 하나를 골라 수강(날짜별 정원) · 'all' = 모든 날짜에 수업(여러 회차, 정원은 강의 하나) */
import type { AcademyClass, ClassSession } from "./types";

/** 오늘 날짜 (한국 시간) YYYY-MM-DD */
export const kstYmd = (ms = Date.now()) => new Date(ms + 9 * 3600 * 1000).toISOString().slice(0, 10);

/** 날짜를 골라야 하는 강의인지 (pick + 날짜 2개 이상) */
export const picksDate = (c: Pick<AcademyClass, "sessions" | "dateMode">) => c.dateMode === "pick" && (c.sessions?.length ?? 0) > 1;

/** 그 날짜의 정원 (날짜에 따로 적지 않았으면 강의 정원) */
export const sessionCap = (s: ClassSession, c: Pick<AcademyClass, "capacity">) => s.capacity ?? c.capacity;

/** 남은 자리 (정원 없으면 null = 제한 없음) */
export function seatsLeft(s: ClassSession, c: Pick<AcademyClass, "capacity">): number | null {
  const cap = sessionCap(s, c);
  return cap == null ? null : Math.max(0, cap - s.applied);
}

/** 아직 지나지 않은 날짜 (오늘 포함) */
export const upcomingSessions = (c: Pick<AcademyClass, "sessions">, today = kstYmd()) => (c.sessions ?? []).filter((s) => s.date >= today);

/** 고를 수 있는 날짜 — 지나지 않았고 자리가 남은 날짜 */
export const openSessions = (c: Pick<AcademyClass, "sessions" | "capacity">, today = kstYmd()) =>
  upcomingSessions(c, today).filter((s) => seatsLeft(s, c) !== 0);

/** 상세·결제에 보여줄 날짜 문구 (날짜가 2개 이상일 때만, 아니면 null)
 *  pick → "12.9(수) · 12.23(수) 중 선택" (남은 날짜만) / all → "총 2회 · 12.9(수) · 12.23(수)" */
export function sessionsText(c: Pick<AcademyClass, "sessions" | "dateMode">, label: (dates: string[], mode: "pick" | "all") => string): string | null {
  if (!c.sessions || c.sessions.length < 2) return null;
  if (c.dateMode === "all") return label(c.sessions.map((s) => s.date), "all");
  const ahead = upcomingSessions(c);
  if (ahead.length < 2) return null;
  return `${label(ahead.map((s) => s.date), "pick")} 중 선택`;
}

/** 목록 한 줄에 덧붙일 짧은 문구 — pick: "외 2개 날짜" / all: "총 3회" */
export function sessionsSuffix(c: Pick<AcademyClass, "sessions" | "dateMode">): string {
  if (!c.sessions || c.sessions.length < 2) return "";
  if (c.dateMode === "all") return ` · 총 ${c.sessions.length}회`;
  const more = upcomingSessions(c).length - 1;
  return more > 0 ? ` 외 ${more}개 날짜` : "";
}
