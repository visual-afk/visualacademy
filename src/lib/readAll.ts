/*
 * Supabase(PostgREST)는 한 번에 1000행까지만 준다 — 넘으면 조용히 잘려서 목록·숫자가 틀린다.
 * 페이지를 넘겨 가며 끝까지 읽는다. 순서가 흔들리지 않게 호출하는 쪽에서 order(…) 뒤에 id 같은 고유 열로 한 번 더 정렬한다.
 */
export const READ_PAGE = 1000;

type Page = PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>;

export async function readAll<T>(fetchPage: (from: number, to: number) => Page, what: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += READ_PAGE) {
    const { data, error } = await fetchPage(from, from + READ_PAGE - 1);
    if (error) throw new Error(`${what} 조회 실패: ${error.message}`);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < READ_PAGE) return out;
  }
}

/** .in(열, 값들) 이 주소 길이를 넘지 않게 값을 나눠서 */
export function chunks<T>(list: T[], size = 200): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
