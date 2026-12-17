#!/usr/bin/env node
// verify-app.mjs — deterministic structural and build-contract checks for the modular Vite + React + TypeScript app.
// Zero dependencies; Node >= 18. Exits non-zero on any violation.
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';

const ROOT = process.cwd();
const errors = [];

function check(cond, msg) {
  if (!cond) errors.push(msg);
  else console.log(`ok - ${msg}`);
}

async function mustExist(rel) {
  try {
    const st = await stat(path.join(ROOT, rel));
    check(st.isFile(), `file exists: ${rel}`);
  } catch {
    check(false, `file missing: ${rel}`);
  }
}

// 1. Source & configuration structure
await mustExist('package.json');
await mustExist('vite.config.ts');
await mustExist('tsconfig.json');
await mustExist('index.html');
await mustExist('LICENSE');
await mustExist('README.md');
await mustExist('README.zh-CN.md');
await mustExist('public/.nojekyll');
await mustExist('public/site.css');
await mustExist('public/privacy.html');
await mustExist('public/terms.html');
await mustExist('public/contact.html');
await mustExist('src/main.tsx');
await mustExist('src/App.tsx');
await mustExist('src/components/GameShell.tsx');
await mustExist('src/components/MultiCeremonyOverlay.tsx');
await mustExist('src/components/GroupSummonOverlay.tsx');
await mustExist('src/stores/useAppStore.ts');
await mustExist('src/core/market-rules.ts');
await mustExist('src/core/binder-search.ts');
await mustExist('src/core/group-psychometrics.ts');
await mustExist('src/core/admin-auth.ts');
await mustExist('src/data/group-questions.ts');
await mustExist('src/data/historical-data.js');
await mustExist('src/data/i18n-data.js');
await mustExist('src/engine/bootstrap-game.js');
await mustExist('src/assets/fonts/archive-400.woff');
await mustExist('src/assets/fonts/archive-750.woff');

// 2. Core domain & UI invariants
const marketRules = await readFile(path.join(ROOT, 'src/core/market-rules.ts'), 'utf8');
check(/SHELF_INTERVAL\s*=\s*3\s*\*\s*60\s*\*\s*1000/.test(marketRules), 'rotating shelf interval is shortened to 3 minutes');
check(/export function readGroupClaimLevel/.test(marketRules), 'readGroupClaimLevel exported from src/core/market-rules.ts');

const adminAuth = await readFile(path.join(ROOT, 'src/core/admin-auth.ts'), 'utf8');
check(/export function isGroupAdmin/.test(adminAuth) && /export function verifyGroupAdminPass/.test(adminAuth), 'group admin passphrase gate isolated in src/core/admin-auth.ts');

const shellTsx = await readFile(path.join(ROOT, 'src/components/GameShell.tsx'), 'utf8');
check(/id="binderSearch"/.test(shellTsx), 'fuzzy binder search input present in GameShell.tsx');
check(/closedby:\s*'any'/.test(shellTsx), 'native <dialog closedby="any"> wired in GameShell.tsx');

const baseCss = await readFile(path.join(ROOT, 'src/styles/01-fonts-and-base.css'), 'utf8');
check(/archive-400\.woff/.test(baseCss) && /archive-750\.woff/.test(baseCss), 'external WOFF fonts referenced in CSS');
check(/font-size-adjust:\s*from-font/.test(baseCss), 'font-size-adjust: from-font present for fallback stability');

const marketCss = await readFile(path.join(ROOT, 'src/styles/03-market-and-trophies.css'), 'utf8');
check(/content-visibility:\s*auto/.test(marketCss), 'content-visibility: auto applied to below-the-fold list items');

const multiCss = await readFile(path.join(ROOT, 'src/styles/04-multi-draw.css'), 'utf8');
check(/\.multi-actions\s*\{[^}]*position:\s*sticky;\s*bottom:\s*0;/.test(multiCss), '10-pull action bar is sticky at viewport bottom');

const engineJs = await readFile(path.join(ROOT, 'src/engine/bootstrap-game.js'), 'utf8');
check(/group:\{name:'群友限定包'[^}]*shelf:'gold',group:true\}/.test(engineJs), 'group limited pack shares gold shelf pool');
check(/groupClaimLevel:readGroupClaimLevel\(rm\)/.test(engineJs), 'groupClaimLevel persisted in load()');
check(/function playGroupSummon\(/.test(engineJs), 'group card gacha summon ceremony present');
check(/PACK_KINDS\.xmas=\{[^}]*shelf:'event',eventOnly:true,xmas:true\}/.test(engineJs), 'Christmas pouch is marked eventOnly and excluded from rotating market shelves');
check(/const shelfKinds=shelf=>Object\.keys\(PACK_KINDS\)\.filter\(k=>!PACK_KINDS\[k\]\.eventOnly&&PACK_KINDS\[k\]\.shelf===shelf\);/.test(engineJs), 'shelfKinds excludes eventOnly packs from market and chest pools');

// 3. Ensure questionnaire source does not leak hidden psychometric subtext into visible text
const qSource = await readFile(path.join(ROOT, 'src/data/group-questions.ts'), 'utf8');
const qStrings = [...qSource.matchAll(/(?:text|t):\s*'([^']*)'/g)].map((m) => m[1]);
check(qStrings.length >= 80, `GROUP_QUESTIONS visible strings extracted (${qStrings.length})`);
const visibleTexts = qStrings.join('\n');
check(!/【(?:体质|智力|相貌|运气|幸福|名气|防刷分|测谎|L量表|潜台词|维度)[^】]*】/.test(visibleTexts), 'rendered survey text has no leaked dimension/anti-cheat headers');
check(!/[（(]\s*\d+\s*分\s*[）)]/.test(visibleTexts), 'rendered survey text has no leaked point-value labels');
check(!/\+1\.5|-0\.5|测谎|L量表|哈密顿|贝叶斯/.test(visibleTexts), 'rendered survey text has no leaked scoring formulas');

// 4. Built production bundle checks (dist/)
await mustExist('dist/index.html');
await mustExist('dist/.nojekyll');
await mustExist('dist/site.css');
await mustExist('dist/privacy.html');
await mustExist('dist/terms.html');
await mustExist('dist/contact.html');

const distHtml = await readFile(path.join(ROOT, 'dist/index.html'), 'utf8');
check(/\.\/assets\/index-[^"']+\.js/.test(distHtml), 'dist/index.html uses relative ./assets/ entry script (base: "./")');
check(/\.\/assets\/index-[^"']+\.css/.test(distHtml), 'dist/index.html uses relative ./assets/ stylesheet');

const assetsDir = await readdir(path.join(ROOT, 'dist/assets'));
const woffFiles = assetsDir.filter((f) => f.endsWith('.woff'));
check(woffFiles.length === 2, `dist/assets contains 2 hashed WOFF font files (${woffFiles.length})`);
check(assetsDir.some((f) => f.startsWith('vendor-react-')), 'dist/assets contains code-split vendor-react chunk');
check(assetsDir.some((f) => f.startsWith('data-historical-')), 'dist/assets contains code-split data-historical chunk');
check(assetsDir.some((f) => f.startsWith('data-i18n-')), 'dist/assets contains code-split data-i18n chunk');
check(assetsDir.some((f) => f.startsWith('game-engine-')), 'dist/assets contains code-split game-engine chunk');

if (errors.length) {
  console.error('\nverify-app failed:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nverify-app: all checks passed');
