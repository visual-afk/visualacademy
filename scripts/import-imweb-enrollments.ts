/*
 * 아임웹 시절 온라인 강의 구매자(구글 시트 '온라인교육 구매자 기한 관리')를 새 사이트 수강권으로 옮긴다.
 * - 시트 탭 → 클래스: 이천플랜 → 2000-plan · 오토사장반 → owner-auto · 기초모발과학 → hair-science-basic
 * - 휴대폰으로 회원을 찾고, 없으면 회원 행을 미리 만든다 (카카오 첫 로그인 때 휴대폰이 같으면 연결 — lib/auth.ts)
 * - 수강기한 = 시트의 '볼수있는 마감 기한' 그날 23:59(KST). 출처는 imweb, 순서 잠금은 풀어 둔다(예전에 이미 듣던 사람)
 * - 이미 같은 강의 수강권이 있으면: 아임웹 이관분이면 기한만 맞추고, 결제·관리자 부여분이면 건드리지 않는다
 * 개인정보가 든 시트 값은 저장소에 두지 않는다 — 탭 이름별 셀 배열 JSON 을 따로 만들어 경로로 넘긴다.
 * 실행: npx tsx --env-file=.env.local scripts/import-imweb-enrollments.ts <시트.json>          (미리보기, DB 안 바꿈)
 *       npx tsx --env-file=.env.local scripts/import-imweb-enrollments.ts <시트.json> --apply  (실제 반영)
 */
import { readFileSync } from "node:fs";
import { getAdminSupabase } from "@/lib/supabase/admin";

const TAB_TO_SLUG: Record<string, string> = { 이천플랜: "2000-plan", 오토사장반: "owner-auto", 기초모발과학: "hair-science-basic" };
const ACTOR = "아임웹 이관";

type Row = { tab: string; line: number; name: string; phone: string | null; email: string | null; bizNo: string | null; bought: string | null; expires: string | null; note: string; issues: string[] };

/** 2026-05-23 · 26/12/01 → 2026-12-01 (날짜가 아니면 null) */
function day(v: string | undefined): string | null {
  const s = (v ?? "").trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = s.match(/^(\d{2})\/(\d{1,2})\/(\d{1,2})$/);
  if (m) return `20${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return null;
}
const kstEnd = (d: string) => new Date(`${d}T23:59:59+09:00`).toISOString();
const kstStart = (d: string) => new Date(`${d}T00:00:00+09:00`).toISOString();
const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);

function parse(tab: string, cells: string[][]): Row[] {
  return cells.slice(1).flatMap((c, i) => {
    // 기초모발과학은 성함 칸에 이름·사업자번호·휴대폰·이메일이 줄바꿈으로 같이 들어 있다
    const lines = (c[1] ?? "").replace(/"/g, "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (!lines.length) return [];
    const all = [c[1] ?? "", c[2] ?? ""].join("\n");
    const phone = all.match(/01\d-?\d{3,4}-?\d{4}/)?.[0].replace(/\D/g, "") ?? null;
    const email = all.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] ?? null;
    const bizNo = lines.find((l) => /^\d{10}$/.test(l)) ?? null;
    const bought = day(c[3]);
    const expires = day(c[4]);
    const extra = [c[3] && !bought ? `구매: ${c[3].trim()}` : "", c[5] && c[5] !== "0" ? `해지: ${c[5].trim()}` : "", c[6] && c[6] !== "0" ? c[6].trim() : ""].filter(Boolean);
    const issues: string[] = [];
    if (!phone) issues.push("휴대폰 없음 → 건너뜀");
    if (!expires) issues.push(`마감 기한을 날짜로 못 읽음(${c[4] ?? ""}) → 건너뜀`);
    if (c[3] && !bought) issues.push(`구매날짜가 날짜가 아님(${c[3].trim()})`);
    if (expires && expires < today) issues.push("이미 만료 → 만료 상태로 기록만");
    if (bought && expires && expires < bought) issues.push("마감이 구매일보다 앞섬");
    return [{ tab, line: i + 2, name: lines[0], phone, email, bizNo, bought, expires, note: [`아임웹 이관 (${tab} 시트 ${i + 2}행)`, ...extra, bizNo ? `사업자번호 ${bizNo}` : ""].filter(Boolean).join(" · "), issues }];
  });
}

async function main() {
  const [file, flag] = process.argv.slice(2);
  if (!file) throw new Error("시트 JSON 경로를 넘겨주세요");
  const apply = flag === "--apply";
  const sheet = JSON.parse(readFileSync(file, "utf8")) as Record<string, string[][]>;
  const db = getAdminSupabase();

  const { data: classes } = await db.from("classes").select("id, slug, name, months").in("slug", Object.values(TAB_TO_SLUG));
  const bySlug = new Map((classes ?? []).map((c) => [c.slug as string, c]));

  let ok = 0, skipped = 0, created = 0, updated = 0, kept = 0;
  for (const [tab, cells] of Object.entries(sheet)) {
    const cls = bySlug.get(TAB_TO_SLUG[tab]);
    if (!cls) throw new Error(`클래스를 찾지 못함: ${tab} → ${TAB_TO_SLUG[tab]}`);
    const rows = parse(tab, cells);
    const header = String(cells[1]?.[0] ?? "").match(/(\d+)개월/)?.[1];
    console.log(`\n■ ${tab} → ${cls.name} (클래스 수강기간 ${cls.months}개월${header ? ` · 시트 머리말 ${header}개월` : ""}) · ${rows.length}명`);
    const seen = new Set<string>();
    for (const r of rows) {
      if (r.phone && seen.has(r.phone)) r.issues.push("같은 탭에 같은 번호가 또 있음");
      if (r.phone) seen.add(r.phone);
      const flagText = r.issues.length ? `  ⚠ ${r.issues.join(" / ")}` : "";
      console.log(`  ${String(r.line).padStart(3)}행 ${r.name} · ${r.phone ? `${r.phone.slice(0, 3)}-****-${r.phone.slice(-4)}` : "-"} · ${r.bought ?? "?"} → ${r.expires ?? "?"}${flagText}`);
      if (!r.phone || !r.expires) { skipped++; continue; }
      ok++;
      if (!apply) continue;

      let { data: profile } = await db.from("profiles").select("id, email").eq("phone", r.phone).order("user_id", { nullsFirst: false }).limit(1).maybeSingle();
      if (!profile) {
        const ins = await db.from("profiles").insert({ phone: r.phone, name: r.name, email: r.email }).select("id, email").single();
        if (ins.error) throw new Error(`${tab} ${r.line}행 회원 생성 실패: ${ins.error.message}`);
        profile = ins.data;
      } else if (!profile.email && r.email) {
        await db.from("profiles").update({ email: r.email }).eq("id", profile.id);
      }
      const exp = kstEnd(r.expires);
      const { data: en } = await db.from("enrollments").select("id, source, expires_at").eq("profile_id", profile.id).eq("class_id", cls.id).maybeSingle();
      if (en && en.source !== "imweb") { kept++; continue; }
      if (en) {
        if (en.expires_at !== exp) {
          await db.from("enrollments").update({ expires_at: exp, note: r.note }).eq("id", en.id);
          await db.from("enrollment_changes").insert({ enrollment_id: en.id, kind: "change", prev_expires_at: en.expires_at, new_expires_at: exp, reason: "아임웹 시트 다시 반영", actor: ACTOR });
        }
        updated++;
        continue;
      }
      const ins = await db
        .from("enrollments")
        .insert({
          profile_id: profile.id, class_id: cls.id, expires_at: exp, source: "imweb", note: r.note, unlock_all: true,
          ...(r.bought ? { created_at: kstStart(r.bought), started_at: kstStart(r.bought) } : {}),
        })
        .select("id")
        .single();
      if (ins.error) throw new Error(`${tab} ${r.line}행 수강권 생성 실패: ${ins.error.message}`);
      await db.from("enrollment_changes").insert({ enrollment_id: ins.data.id, kind: "grant", prev_expires_at: null, new_expires_at: exp, reason: r.note, actor: ACTOR });
      created++;
    }
  }
  console.log(`\n옮길 수 있는 ${ok}명 · 건너뜀 ${skipped}명`);
  if (apply) console.log(`반영: 새 수강권 ${created} · 기한 갱신 ${updated} · 기존 결제분이라 그대로 ${kept}`);
  else console.log("미리보기만 했어요. 반영하려면 --apply 를 붙여 다시 실행하세요.");
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
