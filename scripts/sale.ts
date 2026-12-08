/*
 * 기간 할인 도구 — 관리자 화면의 "+ 기간 할인" 과 같은 일을 터미널에서 한다 (실장님 Claude Code `/기간할인` 용).
 * 바꾸는 칸은 classes.sale_price · sale_from · sale_until · sale_label 뿐. 정가·다른 정보는 절대 건드리지 않는다.
 * 기본은 미리보기만 — 끝에 --yes 를 붙여야 실제로 저장된다.
 *
 *   npm run sale -- list                                   강의 목록과 지금 할인 상태
 *   npm run sale -- set <번호> <할인가> <마감일> [--from 시작일] [--label 문구] [--yes]
 *   npm run sale -- set <번호> 20% <마감일> ...             퍼센트로 주면 천 원 단위로 내려서 계산
 *   npm run sale -- clear <번호> [--yes]                   할인 빼기 (바로 정가로)
 */
import { getAdminSupabase } from "@/lib/supabase/admin";
import { todayKst } from "@/lib/pricing";

const SITE = "https://www.visualacademy.co.kr";
const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
const mmdd = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

type Row = {
  id: number; slug: string; name: string; type: string; price: number | null; draft: boolean;
  price_options: unknown[] | null; sale_price: number | null; sale_from: string | null; sale_until: string | null; sale_label: string | null;
};
const COLS = "id, slug, name, type, price, draft, price_options, sale_price, sale_from, sale_until, sale_label";

function saleText(r: Row, today = todayKst()): string {
  if (r.sale_price == null || !r.sale_until) return "없음";
  const label = r.sale_label?.trim() || "기간 할인";
  const state = r.sale_from && today < r.sale_from ? "예정" : today <= r.sale_until ? "적용 중" : "끝남";
  const range = `${r.sale_from ? mmdd(r.sale_from) : "지금"}~${mmdd(r.sale_until)}`;
  return `${state} · ${label} ${won(r.sale_price)} (${range})`;
}

/** 이 강의에 기간 할인을 걸 수 없는 이유 — 없으면 null */
function blocked(r: Row): string | null {
  if (r.price_options?.length) return "가격 옵션(1회차/전체 등)이 있는 강의라 옵션별 얼리버드로만 할인할 수 있어요 (관리자 화면 → 가격 옵션)";
  if (r.price == null || r.price <= 0) return "정가가 없거나 무료인 강의예요";
  return null;
}

function note(r: Row): string {
  if (r.draft) return "숨김(임시저장) 강의 — 고객에게 안 보여요";
  if (r.type === "waitlist" || r.type === "upcoming") return "개설 대기 강의 — 지금은 결제를 받지 않아 할인이 보이지 않아요";
  return "";
}

async function load(key: string): Promise<Row> {
  const db = getAdminSupabase();
  const q = db.from("classes").select(COLS);
  const { data, error } = await (/^\d+$/.test(key) ? q.eq("id", Number(key)) : q.eq("slug", key)).maybeSingle();
  if (error) fail(`DB 를 읽지 못했어요: ${error.message}`);
  if (!data) fail(`${key}번 강의를 찾지 못했어요. 'npm run sale -- list' 로 번호를 확인해주세요`);
  return data as Row;
}

function fail(msg: string): never {
  console.error(`❌ ${msg}`);
  process.exit(1);
}

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

async function list() {
  const { data, error } = await getAdminSupabase().from("classes").select(COLS).eq("draft", false).order("type").order("id");
  if (error) fail(error.message);
  const today = todayKst();
  console.log(`오늘(한국 시간): ${today}\n`);
  console.log("번호 | 강의명 | 정가 | 기간 할인 | 참고");
  console.log("---|---|---|---|---");
  for (const r of data as Row[]) {
    const why = blocked(r);
    const memo = why ? `할인 불가: ${why.split(" (")[0]}` : note(r);
    console.log(`${r.id} | ${r.name} | ${r.price == null ? "-" : won(r.price)} | ${saleText(r, today)} | ${memo}`);
  }
}

async function set(args: string[]) {
  const [key, priceArg, until] = args;
  if (!key || !priceArg || !until) fail("사용법: npm run sale -- set <번호> <할인가 또는 20%> <마감일 YYYY-MM-DD> [--from 시작일] [--label 문구] [--yes]");
  const r = await load(key);
  const why = blocked(r);
  if (why) fail(why);
  const price = r.price!;

  let sale: number;
  if (priceArg.endsWith("%")) {
    const pct = Number(priceArg.slice(0, -1));
    if (!(pct > 0 && pct < 100)) fail("할인율은 1%~99% 사이로 적어주세요");
    sale = Math.floor((price * (100 - pct)) / 100 / 1000) * 1000; // 천 원 단위 내림
  } else {
    sale = Number(priceArg.replace(/[,원]/g, ""));
  }
  if (!Number.isInteger(sale) || sale < 0) fail("할인가는 0 이상 숫자(원)로 적어주세요");
  if (sale >= price) fail(`할인가(${won(sale)})는 정가(${won(price)})보다 낮아야 해요`);

  const from = flag(args, "--from") ?? null;
  const label = flag(args, "--label")?.trim() || null;
  if (!isDate(until)) fail("마감일은 2026-12-31 처럼 적어주세요");
  if (from && !isDate(from)) fail("시작일은 2026-12-01 처럼 적어주세요");
  if (from && from > until) fail("시작일이 마감일보다 늦어요");
  if (until < todayKst()) fail(`마감일(${until})이 이미 지났어요`);
  if (label && label.length > 20) fail("표시 문구는 20자 이내로 적어주세요");

  const next: Row = { ...r, sale_price: sale, sale_from: from, sale_until: until, sale_label: label };
  const pct = Math.round((1 - sale / price) * 100);
  console.log(`강의: ${r.id}번 ${r.name}`);
  console.log(`정가: ${won(price)} → 할인가: ${won(sale)} (${pct}% 할인, ${won(price - sale)} 내림)`);
  console.log(`기간: ${from ?? "지금 바로"} ~ ${until} (마감일 밤 12시까지, 다음 날부터 자동으로 정가)`);
  console.log(`표시 문구: ${label ?? "기간 할인"}`);
  console.log(`바뀌기 전: ${saleText(r)}`);
  console.log(`바뀐 뒤: ${saleText(next)}`);
  const memo = note(r);
  if (memo) console.log(`⚠️  ${memo}`);

  if (!args.includes("--yes")) {
    console.log("\n(미리보기예요 — 아직 저장 안 됨. 저장하려면 끝에 --yes 를 붙여 다시 실행)");
    return;
  }
  const { error } = await getAdminSupabase()
    .from("classes")
    .update({ sale_price: sale, sale_from: from, sale_until: until, sale_label: label, updated_at: new Date().toISOString() })
    .eq("id", r.id);
  if (error) fail(`저장하지 못했어요: ${error.message}`);
  console.log(`\n✅ 저장했어요. 확인: ${SITE}/classes/${r.slug}`);
}

async function clear(args: string[]) {
  const [key] = args;
  if (!key) fail("사용법: npm run sale -- clear <번호> [--yes]");
  const r = await load(key);
  console.log(`강의: ${r.id}번 ${r.name}`);
  console.log(`지금 할인: ${saleText(r)}`);
  if (r.sale_price == null) {
    console.log("이미 할인이 없어요.");
    return;
  }
  console.log(`빼면: 바로 정가 ${r.price == null ? "-" : won(r.price)} 로 판매`);
  if (!args.includes("--yes")) {
    console.log("\n(미리보기예요 — 아직 저장 안 됨. 빼려면 끝에 --yes 를 붙여 다시 실행)");
    return;
  }
  const { error } = await getAdminSupabase()
    .from("classes")
    .update({ sale_price: null, sale_from: null, sale_until: null, sale_label: null, updated_at: new Date().toISOString() })
    .eq("id", r.id);
  if (error) fail(`저장하지 못했어요: ${error.message}`);
  console.log(`\n✅ 할인을 뺐어요. 확인: ${SITE}/classes/${r.slug}`);
}

const [cmd, ...rest] = process.argv.slice(2);
if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) fail(".env.local 에 Supabase 주소·키가 없어요. 설치해 준 분께 문의해주세요");
const run = cmd === "list" ? list() : cmd === "set" ? set(rest) : cmd === "clear" ? clear(rest) : fail("사용법: npm run sale -- list | set | clear  (자세한 건 scripts/sale.ts 맨 위)");
run.catch((e) => fail(String(e?.message ?? e)));
