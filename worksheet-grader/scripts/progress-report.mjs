#!/usr/bin/env node
// 2000플랜 워크시트 진도 전수조사.
//   node scripts/progress-report.mjs                 → 콘솔 리포트
//   node scripts/progress-report.mjs --md            → 마크다운
//   node scripts/progress-report.mjs --json          → 스냅샷 JSON (대시보드 재생성용)
//   node scripts/progress-report.mjs --all           → 테스트/내부 계정도 통계에 포함
//   node scripts/progress-report.mjs --salon=비주얼  → 특정 살롱 소속만 + 오토사장반 병합 리포트
// 자격증명은 workers/.dev.vars 에서 읽는다 (SUPABASE_URL, SUPABASE_SERVICE_KEY).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rawArgs = process.argv.slice(2);
const argv = new Set(rawArgs);
const OUT = argv.has('--json') ? 'json' : argv.has('--md') ? 'md' : 'text';

// --salon=비주얼 / --salon 비주얼 둘 다 허용. 쉼표로 여러 키워드(OR) 지정 가능.
//   salon_name 이 자유 텍스트라 같은 소속도 '비주얼살롱 마곡나루' / '마곡나루점' 처럼 제각각 적힌다.
//   예: --salon=비주얼,성수점,서초방배,신사점,마곡나루,본사
const SALON = (() => {
  const i = rawArgs.findIndex((a) => a === '--salon' || a.startsWith('--salon='));
  if (i === -1) return null;
  const v = rawArgs[i].includes('=') ? rawArgs[i].slice(rawArgs[i].indexOf('=') + 1) : rawArgs[i + 1];
  const keys = String(v ?? '').split(',').map(normSalon).filter(Boolean);
  if (!keys.length) throw new Error('--salon 에 검색어가 없습니다. 예: --salon=비주얼 또는 --salon=비주얼,성수점');
  return keys;
})();

// salon_name 이 키워드 중 하나라도 포함하는가.
const salonMatch = (s) => SALON !== null && SALON.some((k) => normSalon(s).includes(k));

// 살롱 필터를 쓸 때는 테스트/내부 제외를 끈다.
// isTestAccount() 가 visualacademy. 이메일을 내부 계정으로 걸러내므로,
// 그대로 두면 정작 찾으려는 사람들이 통째로 사라진다. 대신 행에 (내부) 태그만 붙인다.
const INCLUDE_TEST = argv.has('--all') || SALON !== null;

// 오토사장반 전체 파트 수 (autoceo/workers/src/parts/registry.ts 의 REGISTRY 키 = part 0~9)
const AUTOCEO_PARTS = 10;

// salon_name 은 학생이 직접 타이핑하는 자유 텍스트다. 공백/대소문자를 죽이고 비교한다.
function normSalon(s) {
  return String(s ?? '').replace(/\s+/g, '').toLowerCase();
}

// --- .dev.vars 로드 --------------------------------------------------------
function loadEnv() {
  const path = join(ROOT, 'workers/.dev.vars');
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch {
    throw new Error(`자격증명 파일이 없습니다: ${path}`);
  }
  const env = {};
  for (const line of raw.split('\n')) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
  }
  for (const k of ['SUPABASE_URL', 'SUPABASE_SERVICE_KEY']) {
    if (!env[k]) throw new Error(`${path} 에 ${k} 가 없습니다.`);
  }
  return env;
}

// --- Supabase REST (workers/src/lib/supabase.ts 와 같은 방식) ---------------
const env = loadEnv();
async function rest(path) {
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    headers: {
      apikey: env.SUPABASE_SERVICE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_KEY}`,
    },
  });
  if (!res.ok) throw new Error(`Supabase ${path} 실패 (${res.status}): ${await res.text()}`);
  return res.json();
}

// --- 테스트/내부 계정 판별 -------------------------------------------------
// 통계를 흐리는 행들. --all 로 끄면 전체가 집계에 들어간다.
const TEST_NAMES = new Set(['테스트', '테스트유저', '오픈테스트', '완료', '최종테스트', '홍길동', '홍길동수정']);
const TEST_EMAILS = new Set(['kvjj1931@naver.com', 'marketingdiet.sp@gmail.com', 'hkkim4793@hanmail.net']);
function isTestAccount(u) {
  const email = (u.email || '').toLowerCase();
  return (
    email.includes('example.com') ||
    email.includes('visualacademy.') || // 운영자 내부 계정
    email.includes('visualbeauty.hana') ||
    !email.includes('.') || // rla001232@dddddd 처럼 도메인이 깨진 행
    TEST_EMAILS.has(email) ||
    TEST_NAMES.has((u.name || '').trim())
  );
}

// --- 집계 -----------------------------------------------------------------
async function build() {
  const [users, subs, lectures, groups, autoceo] = await Promise.all([
    rest('users?select=id,email,name,salon_name,type,group_id,purchased_at,expires_at&order=created_at.asc'),
    rest('submissions?select=id,user_id,part,lecture,attempt,score,status,submitted_at,scored_at&order=submitted_at.asc&limit=10000'),
    rest('lectures?select=part,lecture,title&order=part.asc,lecture.asc'),
    rest('groups?select=*&order=created_at.asc'),
    // 오토사장반은 같은 Supabase 프로젝트를 공유하지만 user_id FK 가 없고 email 문자열이 키다.
    rest('autoceo_submissions?select=id,email,part_number,status,created_at,scored_at&order=created_at.asc&limit=10000'),
  ]);

  const totalSheets = lectures.length;
  const groupName = new Map(groups.map((g) => [g.id, g.name]));
  const byUser = new Map();
  for (const s of subs) {
    if (!byUser.has(s.user_id)) byUser.set(s.user_id, []);
    byUser.get(s.user_id).push(s);
  }

  // 오토사장반: 소문자 이메일로 묶는다.
  const byEmail = new Map();
  for (const a of autoceo) {
    const k = (a.email || '').trim().toLowerCase();
    if (!byEmail.has(k)) byEmail.set(k, []);
    byEmail.get(k).push(a);
  }

  const people = users.map((u) => {
    const mine = byUser.get(u.id) || [];
    const done = [...new Set(mine.map((s) => `${s.part}-${s.lecture}`))]
      .map((k) => k.split('-').map(Number))
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const scores = mine.map((s) => s.score).filter((n) => n != null);
    const dates = mine.map((s) => s.submitted_at).sort();
    const parts = {};
    for (const [p] of done) parts[p] = (parts[p] || 0) + 1;

    const ac = byEmail.get((u.email || '').trim().toLowerCase()) || [];
    const acParts = [...new Set(ac.map((a) => a.part_number))].sort((a, b) => a - b);
    const acDates = ac.map((a) => a.created_at).sort();

    return {
      email: u.email,
      name: u.name,
      salon: u.salon_name,
      type: u.type,
      group: u.group_id ? groupName.get(u.group_id) ?? null : null,
      isTest: isTestAccount(u),
      submissions: mine.length,
      completed: done.length,
      pct: totalSheets ? Math.round((done.length / totalSheets) * 1000) / 10 : 0,
      avgScore: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      firstAt: dates[0]?.slice(0, 10) ?? null,
      lastAt: dates.at(-1)?.slice(0, 10) ?? null,
      parts,
      done: done.map(([p, l]) => `P${p}-${l}`),
      // 오토사장반 (score 컬럼이 없어 평균 점수는 없다 — 파트 수와 상태로만 집계)
      acSubmissions: ac.length,
      acCompleted: acParts.length,
      acParts: acParts.map((p) => `P${p}`),
      acPending: ac.filter((a) => a.status === 'pending').length,
      acError: ac.filter((a) => a.status === 'error').length,
      acLastAt: acDates.at(-1)?.slice(0, 10) ?? null,
    };
  });
  people.sort((a, b) => b.completed - a.completed || b.submissions - a.submissions || a.email.localeCompare(b.email));

  const basePool = INCLUDE_TEST ? people : people.filter((p) => !p.isTest);
  const pool = SALON ? basePool.filter((p) => salonMatch(p.salon)) : basePool;
  const active = pool.filter((p) => p.submissions > 0);
  const poolEmails = new Set(pool.map((p) => p.email));
  const poolIds = new Set(users.filter((u) => poolEmails.has(u.email)).map((u) => u.id));
  const poolSubs = subs.filter((s) => poolIds.has(s.user_id));

  // 워크시트별 도달 인원 (이탈 퍼널)
  const funnel = lectures.map((l) => ({
    part: l.part,
    lecture: l.lecture,
    title: l.title,
    reached: new Set(poolSubs.filter((s) => s.part === l.part && s.lecture === l.lecture).map((s) => s.user_id)).size,
  }));

  // 월별 제출 추이
  const monthly = {};
  for (const s of poolSubs) monthly[s.submitted_at.slice(0, 7)] = (monthly[s.submitted_at.slice(0, 7)] || 0) + 1;

  // 점수 분포 (10점 구간)
  const scores = poolSubs.map((s) => s.score).filter((n) => n != null);
  const buckets = {};
  for (const n of scores) {
    const b = Math.min(Math.floor(n / 10) * 10, 90);
    buckets[b] = (buckets[b] || 0) + 1;
  }

  // 데이터 위생 경고
  const warnings = [];
  const byName = new Map();
  for (const p of people) {
    if (!p.name) continue;
    if (!byName.has(p.name)) byName.set(p.name, []);
    byName.get(p.name).push(p.email);
  }
  for (const [name, emails] of byName) {
    if (emails.length > 1) warnings.push(`이름 중복 "${name}": ${emails.join(' / ')}`);
  }
  for (const g of groups) {
    if (g.seat_count > 100) warnings.push(`groups "${g.name}" seat_count=${g.seat_count} (비정상)`);
    if (!g.expires_at) warnings.push(`groups "${g.name}" expires_at 미설정`);
  }
  for (const s of subs) if (s.status !== 'scored') warnings.push(`제출 ${s.id} status=${s.status}`);

  // salon_name 전수 분포 — 자유 텍스트라 '비쥬얼' 같은 오타로 누락되는 사람이 없는지
  // 눈으로 검증하려면 필터에 안 걸린 살롱명까지 전부 보여야 한다.
  const salonDist = [...people.reduce((m, p) => {
    const k = (p.salon ?? '').trim() || '(미입력)';
    m.set(k, (m.get(k) || 0) + 1);
    return m;
  }, new Map())]
    .map(([salon, count]) => ({ salon, count, matched: salonMatch(salon) }))
    .sort((a, b) => b.count - a.count || a.salon.localeCompare(b.salon));

  // 2천플랜 users 행 없이 오토사장반만 제출한 이메일 (/profile 없이도 제출이 되는 구조)
  const knownEmails = new Set(users.map((u) => (u.email || '').trim().toLowerCase()));
  const autoceoOnly = [...byEmail.entries()]
    .filter(([email]) => !knownEmails.has(email))
    .map(([email, rows]) => ({
      email,
      submissions: rows.length,
      completed: new Set(rows.map((r) => r.part_number)).size,
      lastAt: rows.map((r) => r.created_at).sort().at(-1)?.slice(0, 10) ?? null,
    }))
    .sort((a, b) => b.completed - a.completed || a.email.localeCompare(b.email));

  if (SALON) {
    // pool 은 이미 살롱으로 걸러졌으니 미입력자가 있을 수 없다. 누락 위험은 필터 이전 모집단에서 센다.
    const blank = basePool.filter((p) => !(p.salon ?? '').trim()).length;
    if (blank) warnings.push(`살롱명 미입력 ${blank}명 — 자유 텍스트라 이들은 어떤 필터에도 안 걸린다`);
  }

  return {
    generatedAt: new Date().toISOString(),
    includeTest: INCLUDE_TEST,
    salonFilter: SALON,
    autoceoParts: AUTOCEO_PARTS,
    salonDist,
    autoceoOnly,
    totalSheets,
    partSizes: lectures.reduce((acc, l) => ((acc[l.part] = (acc[l.part] || 0) + 1), acc), {}),
    summary: {
      registered: pool.length,
      allRegistered: people.length,
      testAccounts: people.length - basePool.length,
      active: active.length,
      dormant: pool.length - active.length,
      activationRate: pool.length ? Math.round((active.length / pool.length) * 1000) / 10 : 0,
      finishers: pool.filter((p) => p.completed === totalSheets).length,
      submissions: poolSubs.length,
      retries: poolSubs.filter((s) => s.attempt > 1).length,
      avgScore: scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : null,
      maxScore: scores.length ? Math.max(...scores) : null,
      minScore: scores.length ? Math.min(...scores) : null,
      acActive: pool.filter((p) => p.acSubmissions > 0).length,
      acSubmissions: pool.reduce((n, p) => n + p.acSubmissions, 0),
      acFinishers: pool.filter((p) => p.acCompleted === AUTOCEO_PARTS).length,
      acOnlyEmails: autoceoOnly.length,
    },
    people,
    funnel,
    monthly,
    buckets,
    warnings,
  };
}

// --- 출력 -----------------------------------------------------------------
const bar = (n, max, w = 24) => '█'.repeat(Math.max(n > 0 ? 1 : 0, Math.round((n / (max || 1)) * w)));
const pad = (s, n) => String(s ?? '-').padEnd(n);
const padS = (s, n) => String(s ?? '-').padStart(n);

// 한글/전각 문자는 터미널에서 2칸을 먹는다. 살롱명·이름 열이 한글이라 .padEnd() 로는 표가 어긋난다.
const width = (s) => [...String(s ?? '')].reduce((w, c) => w + (/[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(c) ? 2 : 1), 0);
function clip(s, n) {
  const str = String(s ?? '-');
  if (width(str) <= n) return str;
  let out = '';
  for (const c of str) {
    if (width(out) + width(c) > n - 1) break; // 말줄임표 1칸 확보
    out += c;
  }
  return out + '…';
}
const padW = (s, n) => { const t = clip(s ?? '-', n); return t + ' '.repeat(Math.max(0, n - width(t))); };

function renderText(r) {
  const S = r.summary;
  const L = [];
  L.push(`\n2000플랜 워크시트 진도 전수조사  (${r.generatedAt.slice(0, 16).replace('T', ' ')} UTC)`);
  L.push(`전체 워크시트 ${r.totalSheets}개  ·  ${Object.entries(r.partSizes).map(([p, n]) => `P${p}:${n}`).join(' ')}`);
  L.push(r.includeTest ? '집계 범위: 전체 계정' : `집계 범위: 실사용자만 (테스트/내부 ${S.testAccounts}건 제외)`);
  L.push('');
  L.push(`  등록 ${S.registered}명 · 제출경험 ${S.active}명 · 무활동 ${S.dormant}명 · 활성화율 ${S.activationRate}%`);
  L.push(`  완주자 ${S.finishers}명 · 총 제출 ${S.submissions}건(재제출 ${S.retries}) · 평균 ${S.avgScore}점 (${S.minScore}~${S.maxScore})`);

  L.push('\n── 개인별 진도 (제출자) ' + '─'.repeat(40));
  L.push(`${pad('이름', 10)}${pad('이메일', 34)}${padS('완료', 6)}${padS('%', 7)}${padS('제출', 5)}${padS('평균', 6)}  ${pad('최근', 11)}파트별`);
  for (const p of r.people) {
    if (p.submissions === 0) continue;
    if (!r.includeTest && p.isTest) continue;
    const parts = Object.entries(p.parts).map(([k, v]) => `P${k}:${v}`).join(' ');
    L.push(`${pad(p.name, 10)}${pad(p.email, 34)}${padS(`${p.completed}/${r.totalSheets}`, 6)}${padS(p.pct + '%', 7)}${padS(p.submissions, 5)}${padS(p.avgScore, 6)}  ${pad(p.lastAt, 11)}${parts}`);
  }

  const dormant = r.people.filter((p) => p.submissions === 0 && (r.includeTest || !p.isTest));
  L.push(`\n── 무활동 ${dormant.length}명 ` + '─'.repeat(40));
  L.push(dormant.map((p) => `${p.name || '?'}(${p.email})`).join(', ') || '없음');

  L.push('\n── 워크시트별 도달 인원 (이탈 퍼널) ' + '─'.repeat(28));
  const fMax = Math.max(...r.funnel.map((f) => f.reached), 1);
  for (const f of r.funnel) {
    L.push(`P${f.part}-${String(f.lecture).padEnd(2)} ${padS(f.reached, 3)}명 ${pad(bar(f.reached, fMax, 14), 15)} ${f.title.slice(0, 36)}`);
  }

  L.push('\n── 월별 제출 추이 ' + '─'.repeat(44));
  const mMax = Math.max(...Object.values(r.monthly), 1);
  for (const k of Object.keys(r.monthly).sort()) L.push(`${k}  ${padS(r.monthly[k], 3)} ${bar(r.monthly[k], mMax)}`);

  L.push('\n── 점수 분포 ' + '─'.repeat(48));
  const bMax = Math.max(...Object.values(r.buckets), 1);
  for (const k of Object.keys(r.buckets).map(Number).sort((a, b) => a - b)) {
    L.push(`${padS(k, 3)}~${padS(k + 9, 2)}  ${padS(r.buckets[k], 3)} ${bar(r.buckets[k], bMax)}`);
  }

  if (r.warnings.length) {
    L.push('\n── 데이터 위생 경고 ' + '─'.repeat(42));
    for (const w of r.warnings) L.push(`  ! ${w}`);
  }
  return L.join('\n') + '\n';
}

// --salon 전용 리포트: 2천플랜 + 오토사장반을 이메일로 합쳐서 한 표에 보여준다.
function renderSalonText(r) {
  const S = r.summary;
  const L = [];
  const W = { name: 12, email: 30, salon: 18 };

  const keys = r.salonFilter.join(' / ');
  L.push(`\n[${keys}] 살롱 — 2천플랜 / 오토사장반 현황  (${r.generatedAt.slice(0, 16).replace('T', ' ')} UTC)`);
  L.push(`2천플랜 워크시트 ${r.totalSheets}개  ·  오토사장반 파트 ${r.autoceoParts}개`);
  L.push(`매칭 기준: salon_name 공백 제거·소문자화 후 [${keys}] 중 하나라도 포함 (테스트/내부 계정 제외 안 함)`);

  L.push('\n── 전체 salon_name 분포 (검증용 · 전수 ' + S.allRegistered + '명) ' + '─'.repeat(20));
  for (const d of r.salonDist) {
    L.push(`  ${d.matched ? '✔' : ' '} ${padW(d.salon, 24)} ${padS(d.count, 3)}명`);
  }

  L.push('\n── 요약 ' + '─'.repeat(56));
  L.push(`  매칭 = 2천플랜 등록 ${S.registered}명 (전체 등록 ${S.allRegistered}명 중)`);
  L.push(`  2천플랜 제출경험 ${S.active}명 · 무활동 ${S.dormant}명 · 활성화율 ${S.activationRate}% · 완주 ${S.finishers}명`);
  L.push(`  2천플랜 총 제출 ${S.submissions}건(재제출 ${S.retries}) · 평균 ${S.avgScore ?? '-'}점 (${S.minScore ?? '-'}~${S.maxScore ?? '-'})`);
  L.push(`  오토사장반 제출경험 ${S.acActive}명 · 총 제출 ${S.acSubmissions}건 · 완주 ${S.acFinishers}명`);

  L.push('\n── 개인별 데이터 보유량 ' + '─'.repeat(41));
  L.push(
    `${padW('이름', W.name)}${padW('이메일', W.email)}${padW('살롱명', W.salon)}${padW('유형', 12)}` +
      `${padS('2천플랜', 9)}${padS('%', 7)}${padS('제출', 5)}${padS('평균', 6)}  ${padS('오토사장반', 11)}  ${pad('최근', 11)}`,
  );
  for (const p of r.people) {
    if (!salonMatch(p.salon)) continue;
    const type = (p.group ? `${p.type}/${p.group}` : p.type) + (p.isTest ? ' (내부)' : '');
    const last = [p.lastAt, p.acLastAt].filter(Boolean).sort().at(-1);
    L.push(
      `${padW(p.name, W.name)}${padW(p.email, W.email)}${padW(p.salon, W.salon)}${padW(type, 12)}` +
        `${padS(`${p.completed}/${r.totalSheets}`, 9)}${padS(p.pct + '%', 7)}${padS(p.submissions, 5)}${padS(p.avgScore, 6)}  ` +
        `${padS(`${p.acCompleted}/${r.autoceoParts}`, 11)}  ${pad(last, 11)}`,
    );
  }

  const mine = r.people.filter((p) => salonMatch(p.salon));
  const dormant = mine.filter((p) => p.submissions === 0 && p.acSubmissions === 0);
  L.push(`\n── 등록만 하고 제출 0건: ${dormant.length}명 ` + '─'.repeat(32));
  L.push('  ' + (dormant.map((p) => `${p.name || '?'}(${p.email})`).join(', ') || '없음'));

  const detail = mine.filter((p) => p.submissions > 0 || p.acSubmissions > 0);
  if (detail.length) {
    L.push('\n── 제출 상세 (어느 워크시트를 냈는지) ' + '─'.repeat(28));
    for (const p of detail) {
      L.push(`  ${p.name || '?'} <${p.email}>`);
      L.push(`      2천플랜   ${p.done.join(' ') || '없음'}`);
      const flags = [p.acPending ? `pending ${p.acPending}` : null, p.acError ? `error ${p.acError}` : null].filter(Boolean);
      L.push(`      오토사장반 ${p.acParts.join(' ') || '없음'}${flags.length ? `   [${flags.join(' · ')}]` : ''}`);
    }
  }

  L.push(`\n── 2천플랜 미등록 · 오토사장반만 제출: ${r.autoceoOnly.length}건 ` + '─'.repeat(22));
  if (!r.autoceoOnly.length) L.push('  없음');
  for (const a of r.autoceoOnly) {
    L.push(`  ${padW(a.email, 34)} ${padS(`${a.completed}/${r.autoceoParts}`, 6)} 파트 · 제출 ${padS(a.submissions, 3)}건 · 최근 ${a.lastAt}`);
  }
  if (r.autoceoOnly.length) L.push('  ※ salon_name 이 없어 살롱 필터로는 못 거른다. users 행 없이 제출이 가능한 구조라서 생긴다.');

  if (r.warnings.length) {
    L.push('\n── 데이터 위생 경고 ' + '─'.repeat(42));
    for (const w of r.warnings) L.push(`  ! ${w}`);
  }
  return L.join('\n') + '\n';
}

function renderMd(r) {
  const S = r.summary;
  const L = [`# 2000플랜 워크시트 진도 전수조사`, '', `조사 시각: ${r.generatedAt}  ·  전체 워크시트 ${r.totalSheets}개`, ''];
  L.push('| 항목 | 값 |', '|---|---|');
  L.push(`| 등록 | ${S.registered}명 (테스트/내부 ${S.testAccounts} 제외) |`);
  L.push(`| 제출 경험자 | ${S.active}명 |`, `| 무활동 | ${S.dormant}명 |`, `| 활성화율 | ${S.activationRate}% |`);
  L.push(`| 완주자 | ${S.finishers}명 |`, `| 총 제출 | ${S.submissions}건 (재제출 ${S.retries}) |`, `| 평균 점수 | ${S.avgScore} (${S.minScore}~${S.maxScore}) |`, '');
  L.push('## 개인별 진도', '', '| 이름 | 이메일 | 완료 | 진도율 | 제출 | 평균 | 최근 |', '|---|---|---|---|---|---|---|');
  for (const p of r.people) {
    if (p.submissions === 0 || (!r.includeTest && p.isTest)) continue;
    L.push(`| ${p.name ?? '-'} | ${p.email} | ${p.completed}/${r.totalSheets} | ${p.pct}% | ${p.submissions} | ${p.avgScore ?? '-'} | ${p.lastAt ?? '-'} |`);
  }
  L.push('', '## 워크시트별 도달 인원', '', '| 워크시트 | 인원 | 제목 |', '|---|---|---|');
  for (const f of r.funnel) L.push(`| P${f.part}-${f.lecture} | ${f.reached} | ${f.title} |`);
  if (r.warnings.length) L.push('', '## 데이터 위생 경고', '', ...r.warnings.map((w) => `- ${w}`));
  return L.join('\n') + '\n';
}

const report = await build();
const renderPlain = SALON ? renderSalonText : renderText;
process.stdout.write(
  OUT === 'json' ? JSON.stringify(report, null, 2) + '\n' : OUT === 'md' ? renderMd(report) : renderPlain(report),
);
