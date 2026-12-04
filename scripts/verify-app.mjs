#!/usr/bin/env node
// verify-app.mjs — fast deterministic syntax and structural contract checks for root index.html.
// Zero dependencies; Node >= 18. Exits non-zero on any violation.
import { readFile, stat } from 'node:fs/promises';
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

await mustExist('index.html');
await mustExist('.nojekyll');
await mustExist('LICENSE');
await mustExist('README.md');
await mustExist('README.zh-CN.md');
await mustExist('site.css');
await mustExist('privacy.html');
await mustExist('terms.html');
await mustExist('contact.html');

const html = await readFile(path.join(ROOT, 'index.html'), 'utf8');

// 1. Validate every inline script parses cleanly
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
check(scripts.length > 0, `inline <script> blocks found (${scripts.length})`);
scripts.forEach((m, i) => {
  try {
    new Function(m[1]);
    check(true, `script #${i} syntax valid (${m[1].length} chars)`);
  } catch (err) {
    check(false, `script #${i} syntax error: ${err.message}`);
  }
});

// 2. Core product invariants
check(/const SHELF_INTERVAL=3\*60\*1000;/.test(html), 'rotating shelf interval is shortened to 3 minutes');
check(/group:\{name:'群友限定包'[^}]*shelf:'gold',group:true\}/.test(html), 'group limited pack shares gold shelf pool');
check(/groupClaimLevel:readGroupClaimLevel\(rm\)/.test(html), 'groupClaimLevel persisted in load()');
check(/\.multi-actions\{position:sticky;bottom:0;/.test(html), '10-pull action bar is sticky at viewport bottom');
check(/id="binderSearch"/.test(html) && /binderSearchIndex/.test(html), 'fuzzy binder search is wired');
check(/id="groupSummon"/.test(html) && /function playGroupSummon\(/.test(html), 'group card gacha summon ceremony present');
check(/function isGroupAdmin\(/.test(html) && /function verifyGroupAdminPass\(/.test(html), 'group admin passphrase gate present');

// 3. Ensure rendered questionnaire strings do not leak hidden psychometric subtext
const qMatch = html.match(/const GROUP_QUESTIONS=(\[[\s\S]*?\]);/);
check(Boolean(qMatch), 'GROUP_QUESTIONS array found');
if (qMatch) {
  const questions = new Function(`return ${qMatch[1]};`)();
  check(Array.isArray(questions) && questions.length === 20, `GROUP_QUESTIONS has 20 questions (${questions.length})`);
  const visibleTexts = questions.flatMap((q) => [q.text, ...(q.opts || []).map((o) => o.t)]).join('\n');
  check(!/【(?:体质|智力|相貌|运气|幸福|名气|防刷分|测谎|L量表|潜台词|维度)[^】]*】/.test(visibleTexts), 'rendered survey text has no leaked dimension/anti-cheat headers');
  check(!/[（(]\s*\d+\s*分\s*[）)]/.test(visibleTexts), 'rendered survey text has no leaked point-value labels');
  check(!/\+1\.5|-0\.5|测谎|L量表|哈密顿|贝叶斯/.test(visibleTexts), 'rendered survey text has no leaked scoring formulas');
}

if (errors.length) {
  console.error('\nverify-app failed:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nverify-app: all checks passed');
