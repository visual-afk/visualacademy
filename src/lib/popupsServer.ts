/* 팝업 · 프로모션 — 서버 전용 (서비스 롤). 규칙은 lib/popups.ts */
import { getAdminSupabase } from "./supabase/admin";
import { IMAGE_BUCKET } from "./uploads";
import { byPriority, normPath, POPUP_IMAGE_PREFIX, type LivePopup, type PopupRow } from "./popups";

/** 관리자 목록 — 최근 등록 순 */
export async function listPopups(): Promise<PopupRow[]> {
  const { data, error } = await getAdminSupabase().from("popups").select("*").order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as PopupRow[];
}

/** 우리 저장소(popups/)에 올린 이미지면 저장소 경로, 아니면 null */
function storedPath(url: string | null | undefined): string | null {
  if (!url) return null;
  const marker = `/storage/v1/object/public/${IMAGE_BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  const path = decodeURIComponent(url.slice(i + marker.length));
  return path.startsWith(POPUP_IMAGE_PREFIX) ? path : null;
}

/** 더 이상 어떤 팝업도 쓰지 않는 이미지 파일을 지운다 (복제본이 같은 파일을 쓸 수 있어서 확인 후 삭제). 실패해도 저장은 그대로 */
export async function cleanupImages(urls: (string | null | undefined)[]) {
  const db = getAdminSupabase();
  const gone: string[] = [];
  for (const url of new Set(urls.filter(Boolean) as string[])) {
    const path = storedPath(url);
    if (!path) continue;
    const { count } = await db
      .from("popups")
      .select("id", { count: "exact", head: true })
      .or(`image_url.eq."${url}",image_mobile_url.eq."${url}"`);
    if (!count) gone.push(path);
  }
  if (gone.length) await db.storage.from(IMAGE_BUCKET).remove(gone).catch(() => null);
}

/** 지금 이 주소·기기·로그인 상태에서 띄울 팝업 (우선순위 순) */
export async function currentPopups(path: string, device: "pc" | "mobile", member: boolean): Promise<LivePopup[]> {
  const nowIso = new Date().toISOString();
  const { data, error } = await getAdminSupabase()
    .from("popups")
    .select("*, classes(slug)")
    .eq("enabled", true)
    .lte("starts_at", nowIso)
    .or(`ends_at.is.null,ends_at.gt.${nowIso}`)
    .eq(device === "pc" ? "show_pc" : "show_mobile", true);
  if (error) throw new Error(error.message);
  const here = normPath(path);
  type Row = PopupRow & { classes: { slug: string } | null };
  return ((data ?? []) as Row[])
    .filter((r) => {
      if (r.audience === "member" && !member) return false;
      if (r.page_kind === "all") return true;
      if (r.page_kind === "home") return here === "/";
      if (r.page_kind === "path") return here === normPath(r.page_path ?? "");
      return !!r.classes?.slug && here === `/classes/${r.classes.slug}`;
    })
    .sort(byPriority)
    .map((r) => ({
      id: r.id,
      form: r.form,
      image: device === "mobile" && r.image_mobile_url ? r.image_mobile_url : r.image_url,
      link: r.link_url,
      newTab: r.link_new_tab,
      pos: r.pc_position,
      width: r.pc_width,
      footer: r.show_footer,
      close: r.close_button,
    }));
}
