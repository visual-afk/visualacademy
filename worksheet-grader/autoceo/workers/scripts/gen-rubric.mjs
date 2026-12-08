// docs/PART{n}_*.md 전문을 파트별 시스템 프롬프트 문자열로 굽는다 (0~9 전부).
// 원본 md 수정 후 다시 실행:  node scripts/gen-rubric.mjs   또는  npm run gen:rubric
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const DOCS = resolve(here, '../../docs');
const OUTDIR = resolve(here, '../src/content');
mkdirSync(OUTDIR, { recursive: true });

const files = readdirSync(DOCS).filter((f) => f.endsWith('.md'));

let made = 0;
for (let n = 0; n <= 9; n++) {
  // 파일명이 PART{n} 로 시작하되 뒤에 숫자가 이어지지 않는 것(PART1 이 PART1x 를 잡지 않도록)
  const re = new RegExp('^PART' + n + '(?![0-9])', 'i');
  const match = files.find((f) => re.test(f));
  if (!match) {
    console.warn(`⚠ PART ${n} 문서 없음 — 건너뜀`);
    continue;
  }
  const md = readFileSync(resolve(DOCS, match), 'utf8');
  const escaped = md.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  const out = resolve(OUTDIR, `part${n}-rubric.generated.ts`);
  const banner =
    `// ⚠️ 자동 생성 파일 — 직접 수정 금지.\n` +
    `// 원본: docs/${match}\n` +
    `// 재생성: cd workers && npm run gen:rubric\n`;
  writeFileSync(out, `${banner}export const PART${n}_RUBRIC_MD = \`${escaped}\`;\n`, 'utf8');
  console.log(`✓ part${n}-rubric.generated.ts  ← ${match} (${md.length}자)`);
  made++;
}
console.log(`\n총 ${made}개 생성`);
