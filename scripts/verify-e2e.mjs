import fs from 'node:fs';
import path from 'node:path';
import {findChrome,startStaticServer,launchChrome,CDP,sleep} from './browser-helpers.mjs';
const DIST=path.join(process.cwd(),'dist');

function assert(cond, msg) {
  if (!cond) throw new Error('E2E ASSERT FAILED: ' + msg);
  console.log(`ok - ${msg}`);
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  throw new Error('dist/index.html missing — run `pnpm build` before `scripts/verify-e2e.mjs`');
}

const chromeBin = findChrome();
const { server, url } = await startStaticServer();
const { proc, wsUrl, userDataDir } = await launchChrome(chromeBin);
const cdp = new CDP(wsUrl);

try {
  await cdp.ready;
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Network.setExtraHTTPHeaders', { headers: { 'Accept-Language': 'zh-CN,zh;q=0.9' } });
  await cdp.send('Emulation.setLocaleOverride', { locale: 'zh-CN' }).catch(() => {});

  // 1. Desktop 1280x860 boot, fonts, WebGL pack, dialog attribute
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 860, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url });
  await cdp.waitFor("document.querySelector('#pack3d')?.width > 0 && !!document.getElementById('drawSingle') && !!document.getElementById('drawMany')", 90000);
  await sleep(300);

  const boot = await cdp.eval(`(async () => {
    await document.fonts.ready;
    const loadedFonts = [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family + ':' + f.weight);
    return {
      loadedFonts,
      dialogClosedBy: document.getElementById('dialog')?.getAttribute('closedby'),
      frameHeight: Math.round(document.querySelector('.frame')?.getBoundingClientRect().height || 0),
      pack3dWidth: document.getElementById('pack3d')?.width || 0,
      hasSingle: !!document.getElementById('drawSingle'),
      hasMany: !!document.getElementById('drawMany'),
      title: document.title,
    };
  })()`);
  assert(boot.loadedFonts.includes('Archive:400') && boot.loadedFonts.includes('Archive:750'), 'external Archive 400 & 750 WOFF fonts loaded');
  assert(boot.dialogClosedBy === 'any', '<dialog id="dialog" closedby="any"> mounted');
  assert(boot.frameHeight >= 800, `desktop frame fills viewport (${boot.frameHeight}px)`);
  assert(boot.pack3dWidth > 0, `WebGL #pack3d initialized (${boot.pack3dWidth}px)`);
  assert(boot.hasSingle && boot.hasMany, 'single (#drawSingle) and 10-pull (#drawMany) buttons mounted');

  // 2. Single draw -> card result -> favorite -> return home
  await cdp.eval(`document.getElementById('drawSingle').click()`);
  await cdp.waitFor(`!document.getElementById('resultView').hidden`, 6000);
  await sleep(250);
  const singleRes = await cdp.eval(`(() => {
    const view = document.getElementById('resultView');
    const card = document.getElementById('personCard');
    const fav = document.getElementById('favoriteButton');
    fav?.click();
    return {
      visible: !view.hidden,
      hasCardText: (card?.textContent || '').trim().length > 10,
      favPressed: fav?.getAttribute('aria-pressed'),
    };
  })()`);
  assert(singleRes.visible && singleRes.hasCardText && singleRes.favPressed === 'true', 'single draw reveals card and toggles favorite');
  await cdp.eval(`document.getElementById('resultBack').click()`);
  await sleep(300);

  // 3. Multi-draw (remaining 9 packs -> 9-pull ceremony & grid)
  await cdp.eval(`document.getElementById('drawMany').click()`);
  await sleep(450);
  assert(await cdp.eval(`!document.getElementById('multiCeremony').hidden`), 'multi-pull ceremony overlay activates');
  await cdp.eval(`document.getElementById('mcSkip')?.click()`);
  await sleep(500);
  await cdp.eval(`document.getElementById('multiSkip')?.click()`);
  await sleep(350);
  const multiCount = await cdp.eval(`document.querySelectorAll('#multiList > *').length`);
  assert(multiCount === 9, `multi-pull grid renders all remaining packs (${multiCount} cards)`);
  await cdp.eval(`document.getElementById('multiHome').click()`);
  await sleep(300);
  // Dismiss level-up modal if triggered
  await cdp.eval(`document.querySelector('#levelDialogBody button')?.click()`);
  await sleep(250);

  // 4. Binder & fuzzy search + favorites tab
  await cdp.eval(`document.getElementById('binderButton').click()`);
  await sleep(400);
  const binderBefore = await cdp.eval(`document.querySelectorAll('#binderList > *').length`);
  assert(binderBefore === 10, `binder displays all 10 drawn cards (${binderBefore})`);
  await cdp.eval(`document.getElementById('favoritesTab').click()`);
  await sleep(250);
  const favCount = await cdp.eval(`document.querySelectorAll('#binderList > *').length`);
  assert(favCount === 1, `favorites tab filters to 1 favorited card (${favCount})`);
  await cdp.eval(`document.getElementById('allTab').click()`);
  await sleep(200);
  await cdp.eval(`(() => {
    const inp = document.getElementById('binderSearch');
    inp.value = 'N';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await sleep(250);
  assert(await cdp.eval(`!document.getElementById('binderSearchStat').hidden`), 'fuzzy binder search updates live result counter');
  await cdp.eval(`document.getElementById('binderSearchClear').click()`);
  await sleep(160);
  const binderCatCheck = await cdp.eval(`(() => {
    const cats = [...document.querySelectorAll('#binderCatFilter [data-binder-cat]')].map(b => b.dataset.binderCat);
    const subHiddenInitially = document.getElementById('binderSubFilter')?.hidden;
    document.querySelector('#binderCatFilter [data-binder-cat="hok"]')?.click();
    const hokSubs = [...document.querySelectorAll('#binderSubFilter [data-binder-sub]')].map(b => b.dataset.binderSub);
    document.querySelector('#binderCatFilter [data-binder-cat="meme"]')?.click();
    const memeSubs = [...document.querySelectorAll('#binderSubFilter [data-binder-sub]')].map(b => b.dataset.binderSub);
    document.querySelector('#binderCatFilter [data-binder-cat="group"]')?.click();
    const groupSubs = [...document.querySelectorAll('#binderSubFilter [data-binder-sub]')].map(b => b.dataset.binderSub);
    document.querySelector('#binderCatFilter [data-binder-cat="all"]')?.click();
    const subHiddenAfterReset = document.getElementById('binderSubFilter')?.hidden;
    return { cats, subHiddenInitially, hokSubs, memeSubs, groupSubs, subHiddenAfterReset };
  })()`);
  assert(
    binderCatCheck.cats.join(',') === 'all,classic,group,meme,hok'
      && binderCatCheck.subHiddenInitially
      && binderCatCheck.hokSubs.includes('mid') && binderCatCheck.hokSubs.includes('couple')
      && binderCatCheck.memeSubs.includes('abstract') && binderCatCheck.memeSubs.includes('mentor')
      && binderCatCheck.groupSubs.includes('nt') && binderCatCheck.groupSubs.includes('fire')
      && binderCatCheck.subHiddenAfterReset,
    `binder two-level category filter switches cleanly across classic/group/meme/hok (${JSON.stringify(binderCatCheck.cats)})`,
  );

  // 5. Trophy view & Data dialog
  await cdp.eval(`document.getElementById('trophyButton').click()`);
  await sleep(350);
  const trophyCheck = await cdp.eval(`(() => {
    const text = document.getElementById('trophyList')?.textContent || '';
    const expected = [
      '名流','有梗','面基','十六型','十二宫','照镜子','偏科','天选','倒霉蛋','尾声','暮年','全才','纯白','心愿','同龄人','新世纪','重逢',
      '衣橱','补位王','真爱粉','国标','翻盘','零氪党','水晶','吃狗粮','拜年','看比赛','跨界','五排',
    ];
    const excluded = ['小鲁班','机甲迷'].filter(name => text.includes(name));
    return {
      visible: !document.getElementById('trophyView').hidden,
      count: document.querySelectorAll('#trophyList > *').length,
      missing: expected.filter(name => !text.includes(name)),
      excluded,
    };
  })()`);
  assert(
    trophyCheck.visible && trophyCheck.count >= 74 && trophyCheck.missing.length === 0 && trophyCheck.excluded.length === 0,
    `trophy view renders all ${trophyCheck.count} achievement tracks including 12 HOK tracks`,
  );
  await cdp.eval(`document.querySelector('#trophyTabs [data-trophy-tab="hok"]')?.click()`);
  await sleep(160);
  const hokTabCount = await cdp.eval(`document.querySelectorAll('#trophyList > *').length`);
  assert(hokTabCount === 12, `HOK trophy tab filters cleanly to 12 tracks (got ${hokTabCount})`);
  await cdp.eval(`document.querySelector('#trophyTabs [data-trophy-tab="all"]')?.click()`);
  await sleep(120);

  await cdp.eval(`document.getElementById('dataButton').click()`);
  await sleep(250);
  assert(await cdp.eval(`document.getElementById('dialog').open`), 'data management dialog opens');
  await cdp.eval(`document.getElementById('dialog').close()`);
  await sleep(200);

  // 6. Language switch parity (zh -> en -> ja -> zh-Hant -> zh)
  for (const lang of ['en', 'ja', 'zh-Hant', 'zh']) {
    await cdp.eval(`document.getElementById('langButton').click()`);
    await sleep(180);
    const clicked = await cdp.eval(`(() => {
      const btn = [...document.querySelectorAll('#dialogBody button')].find(b => b.dataset.lang === '${lang}');
      if (btn) { btn.click(); return true; }
      return false;
    })()`);
    assert(clicked, `locale button [data-lang="${lang}"] found and applied`);
    await sleep(220);
  }
  assert(await cdp.eval(`document.title.includes('1000亿')`), 'multi-language switching restores Simplified Chinese cleanly');

  // 7. Market 3-min rotating shelf, base pack claim, & Group Limited Pack banner
  await cdp.eval(`document.getElementById('marketButton').click()`);
  await sleep(450);
  const market = await cdp.eval(`(() => {
    const view = document.getElementById('marketView');
    const visible = !view.hidden;
    const txt = view?.textContent || '';
    const slots = document.querySelectorAll('#marketGrid > *').length;
    const baseBtn = document.querySelector('#baseOffer [data-base]:not([disabled])');
    const claimed = !!baseBtn;
    baseBtn?.click();
    return {
      visible,
      slots,
      hasGroup: txt.includes('群友限定包'),
      hasCount: /包内\\s*\\d+\\s*张/.test(txt),
      claimed,
    };
  })()`);
  assert(market.visible && market.slots >= 3 && market.hasGroup && market.hasCount && market.claimed, `market shows rotating shelf, Group Limited Pack live count, and claims free base pack (${JSON.stringify(market)})`);

  // 8. Group Limited Pack: normal user view -> 20-question survey -> summon ceremony -> 3D card -> admin gate
  await cdp.eval(`document.getElementById('groupEntryButton').click()`);
  await sleep(400);
  const normalUser = await cdp.eval(`({
    title: document.getElementById('groupViewTitle')?.textContent,
    hasAdminActions: !!document.querySelector('[data-grp-action="export"], [data-grp-action="clear-all"], [data-grp-del]'),
  })`);
  assert(normalUser.title === '群友限定档案问卷' && !normalUser.hasAdminActions, 'normal user sees survey entry with zero admin controls');

  await cdp.eval(`(() => {
    const chk = document.getElementById('grpConsentCheck');
    chk.checked = true;
    chk.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('grpStartBtn').click();
  })()`);
  await sleep(220);
  const qText = await cdp.eval(`document.getElementById('groupBody')?.textContent || ''`);
  assert(!qText.includes('维度') && !qText.includes('加分') && !qText.includes('L量表'), 'survey UI exposes zero hidden psychometric cues');

  for (let i = 0; i < 20; i++) {
    await cdp.eval(`(() => {
      const opts = [...document.querySelectorAll('[data-grp-opt]')];
      if (opts.length) opts[opts.length - 1].click();
    })()`);
    await sleep(240);
  }
  await sleep(200);
  await cdp.eval(`document.querySelector('[data-grp-mode="custom"]')?.click()`);
  await sleep(180);
  await cdp.eval(`(() => {
    const set = (id, v) => { const el = document.getElementById(id); if (el) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); } };
    set('grpNameInput', '星辰小柚');
    set('grpRoleInput', '群内摄影师');
    set('grpWishInput', '今晚十连必出UR');
    set('grpBirthInput', '05月20日');
    document.querySelector('[data-grp-mbti="ENFP"]')?.click();
    document.getElementById('grpSubmitBtn')?.click();
  })()`);
  await sleep(750);
  assert(await cdp.eval(`!document.getElementById('groupSummon').hidden`), 'fullscreen Group Summon Ceremony triggers on submit');
  await cdp.eval(`document.getElementById('gsSkip')?.click()`);
  await sleep(350);
  const cardOk = await cdp.eval(`(() => {
    const card = document.getElementById('grpShowcaseCard');
    const txt = card?.textContent || '';
    return !!card && !!card.querySelector('.portrait canvas') && !!card.querySelector('.radar svg')
      && !!card.querySelector('.zodiac-val svg')
      && txt.includes('星辰小柚') && txt.includes('金牛座') && txt.includes('ENFP')
      && !txt.includes('还能活') && !txt.includes('一生寿命');
  })()`);
  assert(cardOk, 'summoned 3D group card renders portrait, radar, zodiac sign with icon, MBTI, and hides lifespan');

  // Admin passphrase gate (reject wrong -> accept default)
  await cdp.eval(`document.getElementById('groupAdminBtn').click()`);
  await sleep(200);
  await cdp.eval(`(() => {
    document.getElementById('grpAdminPassInput').value = 'wrong-pass';
    document.getElementById('grpAdminForm').requestSubmit();
  })()`);
  await sleep(180);
  assert(await cdp.eval(`(document.getElementById('grpAdminPassErr')?.textContent || '').includes('口令不正确')`), 'wrong admin passphrase is rejected');
  await cdp.eval(`(() => {
    document.getElementById('grpAdminPassInput').value = '100b-admin';
    document.getElementById('grpAdminForm').requestSubmit();
  })()`);
  await sleep(400);
  assert(await cdp.eval(`document.getElementById('groupViewTitle')?.textContent === '群友卡池管理台' && document.querySelectorAll('.grp-roster-item').length === 1`), 'admin console unlocks with valid passphrase and lists member');

  // 9. Desktop pack rail scrolling & single-pull skip animation
  const beforeRailDoc = await cdp.eval(`performance.timeOrigin`);
  await cdp.eval(`(() => {
    const raw = JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}');
    raw.packs = {
      'base:1': 10, 'gold:5': 2, 'rare:3': 2, 'meme:5': 2, 'group:1': 2,
      'asia:3': 1, 'europe:3': 1, 'africa:3': 1, 'americas:3': 1, 'oceania:3': 1,
      'past:1': 1, 'namesake:1': 1,
    };
    raw.currentPack = 'base:1';
    raw.skipAnim = false;
    localStorage.setItem('human-archive-pixel-2', JSON.stringify(raw));
  })()`);
  await cdp.send('Page.reload');
  await cdp.waitFor(`performance.timeOrigin !== ${beforeRailDoc} && document.querySelector('#pack3d')?.width > 0 && document.getElementById('tray')?.scrollWidth > document.getElementById('tray')?.clientWidth && !document.getElementById('trayNext').hidden && !document.getElementById('trayNext').disabled`, 90000);
  const railOrderCheck = await cdp.eval(`(() => {
    const order = [...document.querySelectorAll('#tray .tray-pack')].map(el => ({
      pack: el.dataset.pack,
      multi: el.classList.contains('tray-multi'),
    }));
    const firstSingle = order.findIndex(x => !x.multi);
    const lastMulti = order.reduce((acc, x, idx) => (x.multi ? idx : acc), -1);
    return { order: order.slice(0, 6), firstSingle, lastMulti };
  })()`);
  assert(railOrderCheck.lastMulti >= 0 && (railOrderCheck.firstSingle === -1 || railOrderCheck.lastMulti < railOrderCheck.firstSingle), `desktop pack rail places all multi-pullable packs ahead of single packs (${JSON.stringify(railOrderCheck)})`);
  const railCheck = await cdp.eval(`(() => {
    const tray = document.getElementById('tray');
    const shell = document.getElementById('trayShell');
    const prev = document.getElementById('trayPrev');
    const next = document.getElementById('trayNext');
    const before = tray.scrollLeft;
    shell.dispatchEvent(new WheelEvent('wheel', { deltaY: 90, deltaMode: 0, bubbles: true, cancelable: true }));
    const afterWheel = tray.scrollLeft;
    return {
      overflow: tray.scrollWidth > tray.clientWidth,
      navVisible: !prev.hidden && !next.hidden,
      before,
      afterWheel,
    };
  })()`);
  assert(railCheck.overflow && railCheck.navVisible && railCheck.afterWheel > railCheck.before, `desktop pack rail exposes nav controls and scrolls horizontally via wheel (${JSON.stringify(railCheck)})`);

  await cdp.waitFor(`!document.getElementById('trayNext').disabled`, 6000);
  await cdp.eval(`document.getElementById('trayNext').click()`);
  await cdp.waitFor(`Math.round(document.getElementById('tray').scrollLeft) > ${railCheck.afterWheel}`, 8000);
  const afterNext = await cdp.eval(`Math.round(document.getElementById('tray').scrollLeft)`);
  assert(afterNext > railCheck.afterWheel, `desktop pack rail #trayNext scrolls right (${afterNext}px)`);

  await cdp.eval(`document.getElementById('drawSingle').click()`);
  await cdp.waitFor(`!document.getElementById('resultView').hidden`, 10000);
  await cdp.waitFor(`!document.getElementById('singleSkipBtn').hidden`, 4000);
  const singleSkipOk = await cdp.eval(`(() => {
    const btn = document.getElementById('singleSkipBtn');
    const wasVisible = !btn.hidden;
    btn.click();
    return {
      wasVisible,
      nowHidden: btn.hidden,
      ctaReady: !document.querySelector('.cta-row')?.classList.contains('waiting'),
    };
  })()`);
  assert(singleSkipOk.wasVisible && singleSkipOk.nowHidden && singleSkipOk.ctaReady, 'floating #singleSkipBtn skips running single-pull ceremony immediately');

  await cdp.eval(`document.getElementById('resultSkipToggle').click()`);
  await sleep(100);
  await cdp.eval(`document.getElementById('againButton').click()`);
  await cdp.waitFor(`!document.getElementById('homeView').hidden && !document.getElementById('drawSingle').disabled`, 6000);
  await cdp.eval(`document.getElementById('drawSingle').click()`);
  await cdp.waitFor(`!document.getElementById('resultView').hidden && !document.querySelector('.cta-row')?.classList.contains('waiting')`, 6000);
  const instantSingle = await cdp.eval(`({
    visible: !document.getElementById('resultView').hidden,
    ctaReady: !document.querySelector('.cta-row')?.classList.contains('waiting'),
    persisted: JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}').skipAnim === true,
  })`);
  assert(instantSingle.visible && instantSingle.ctaReady && instantSingle.persisted, 'persisted skipAnim toggle reveals single draws immediately');

  // Replay Group Summon Ceremony still plays and completes even when single-pull skipAnim is enabled
  await cdp.eval(`document.getElementById('againButton').click()`);
  await cdp.waitFor(`!document.getElementById('homeView').hidden`, 6000);
  await cdp.eval(`document.getElementById('groupEntryButton').click()`);
  await cdp.waitFor(`!!document.querySelector('[data-grp-tab="admin"]')`, 6000);
  await cdp.eval(`document.querySelector('[data-grp-tab="admin"]')?.click()`);
  await cdp.waitFor(`!!document.querySelector('[data-grp-view]')`, 6000);
  await cdp.eval(`document.querySelector('[data-grp-view]')?.click()`);
  await cdp.waitFor(`!!document.querySelector('[data-grp-action="replay"]')`, 6000);
  await cdp.eval(`document.querySelector('[data-grp-action="replay"]')?.click()`);
  const replayOpened = await cdp.waitFor(`(() => { const ov = document.getElementById('groupSummon'); return !!ov && !ov.hidden && ov.classList.contains('active'); })()`, 4000);
  assert(replayOpened, 'group summon replay still plays when single-pull skipAnim is enabled');
  const replayFinished = await cdp.waitFor(`(() => { const ov = document.getElementById('groupSummon'); return !!ov && ov.hidden && !!document.getElementById('grpShowcaseCard'); })()`, 8000);
  assert(replayFinished, 'group summon replay completes cleanly without getting stuck');
  await cdp.eval(`document.getElementById('groupBack')?.click()`);
  await sleep(150);
  await cdp.eval(`document.getElementById('groupBack')?.click()`);
  await cdp.waitFor(`!document.getElementById('homeView').hidden`, 6000);

  // 9b. Daily Stranger Letter inside Gift dialog
  await cdp.eval(`document.getElementById('giftButton')?.click()`);
  await cdp.waitFor(`document.getElementById('dialog')?.open && !!document.querySelector('[data-gift="letter"]')`, 6000);
  const beforeLetterKeys = await cdp.eval(`JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}').keys?.length || 0`);
  await cdp.eval(`document.querySelector('[data-gift="letter"]')?.click()`);
  await cdp.waitFor(`!document.getElementById('resultView').hidden`, 8000);
  const afterLetter = await cdp.eval(`(() => {
    const s = JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}');
    return { keys: s.keys?.length || 0, gifts: s.trophy?.n?.gifts || 0, hasLetterDay: !!s.giftDay?.letter };
  })()`);
  assert(afterLetter.keys === beforeLetterKeys + 1 && afterLetter.gifts >= 1 && afterLetter.hasLetterDay, `daily stranger letter grants an unowned card and increments Gifts trophy (${JSON.stringify(afterLetter)})`);
  await cdp.eval(`document.getElementById('resultBack')?.click()`);
  await cdp.waitFor(`!document.getElementById('homeView').hidden`, 6000);

  // 10. Legacy localStorage reload persistence & Mobile 430x900 sticky bottom bar
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 430, height: 900, deviceScaleFactor: 2, mobile: true });
  const beforeMobileDoc = await cdp.eval(`performance.timeOrigin`);
  await cdp.eval(`(() => {
    const raw = JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}');
    raw.packs = raw.packs || {};
    raw.packs['base:1'] = 10;
    localStorage.setItem('human-archive-pixel-2', JSON.stringify(raw));
  })()`);
  await cdp.send('Page.reload');
  await cdp.waitFor(`performance.timeOrigin !== ${beforeMobileDoc} && document.querySelector('#pack3d')?.width > 0 && !document.getElementById('drawMany').disabled`, 90000);
  const persistedRoster = await cdp.eval(`JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}').groupRoster?.length || 0`);
  assert(persistedRoster === 1, 'localStorage save (human-archive-pixel-2) persists cleanly across reload');

  await cdp.eval(`document.getElementById('drawMany').click()`);
  await cdp.waitFor(`!document.getElementById('multiCeremony').hidden`, 8000);
  await cdp.eval(`document.getElementById('mcSkip')?.click()`);
  await cdp.waitFor(`!document.getElementById('multiView').hidden && document.querySelectorAll('#multiList .mcard-front .binder-card').length === 10`, 8000);
  await cdp.eval(`document.getElementById('multiSkip')?.click()`);
  await sleep(350);
  const autoChainCheck = await cdp.eval(`(() => {
    const raw = JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}');
    const again = document.getElementById('multiAgain');
    const label = document.getElementById('multiAgainLabel')?.textContent?.trim() || '';
    const cost = document.getElementById('multiAgainCost')?.textContent?.trim() || '';
    return { currentPack: raw.currentPack, count: raw.packs?.[raw.currentPack] || 0, enabled: !again.disabled, label, cost };
  })()`);
  assert(autoChainCheck.enabled && autoChainCheck.count >= 2 && autoChainCheck.currentPack !== 'base:1' && autoChainCheck.cost.includes('×2'), `multi-draw auto-chains to next multi-pullable pack with next-pack cue (${JSON.stringify(autoChainCheck)})`);
  const sticky = await cdp.eval(`(() => {
    const el = document.getElementById('multiActions');
    const r = el.getBoundingClientRect();
    const cards = [...document.querySelectorAll('#multiList .mcard-front .binder-card')];
    const aligned = cards.length > 0 && cards.every(card => {
      const cw = card.getBoundingClientRect().width;
      const tw = card.querySelector('.thumb')?.getBoundingClientRect().width || 0;
      const mw = card.querySelector('.binder-meta')?.getBoundingClientRect().width || 0;
      const openAlign = getComputedStyle(card.querySelector('.binder-open')).alignItems;
      return Math.abs(cw - tw - 12) <= 2 && Math.abs(cw - mw - 12) <= 2 && openAlign === 'stretch';
    });
    return { position: getComputedStyle(el).position, bottom: Math.round(r.bottom), vh: window.innerHeight, aligned, count: cards.length };
  })()`);
  assert(sticky.position === 'sticky' && sticky.bottom >= sticky.vh - 2 && sticky.bottom <= sticky.vh + 2, `mobile 10-pull .multi-actions sticky flush at viewport bottom (${sticky.bottom}/${sticky.vh}px)`);
  assert(sticky.aligned, `mobile 10-pull cards stretch .thumb and .binder-meta flush to full card width (${sticky.count} cards)`);

  // 10b. 5-digit level-up dialog adaptive scaling on 360px mobile screen
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  const beforeLuDoc = await cdp.eval(`performance.timeOrigin`);
  await cdp.eval(`(() => {
    const raw = JSON.parse(localStorage.getItem('human-archive-pixel-2') || '{}');
    raw.level = { lv: 12345, charge: 9, tints: [0,0,0,0,0,0,0,0,0] };
    raw.packs = { ...(raw.packs || {}), 'base:1': 3 };
    raw.currentPack = 'base:1';
    raw.skipAnim = true;
    localStorage.setItem('human-archive-pixel-2', JSON.stringify(raw));
  })()`);
  await cdp.send('Page.reload');
  await cdp.waitFor(`performance.timeOrigin !== ${beforeLuDoc} && document.querySelector('#pack3d')?.width > 0 && !document.getElementById('drawSingle').disabled`, 90000);
  await cdp.eval(`document.getElementById('drawSingle').click()`);
  await cdp.waitFor(`!document.getElementById('resultView').hidden`, 8000);
  await cdp.eval(`document.getElementById('resultBack').click()`);
  await cdp.waitFor(`!document.getElementById('levelDialog').hidden && !!document.querySelector('#levelDialogBody .lu-levels')`, 10000);
  const luCheck = await cdp.eval(`(() => {
    const panel = document.getElementById('levelDialogBody');
    const levels = panel.querySelector('.lu-levels');
    const pr = panel.getBoundingClientRect();
    const or = panel.querySelector('.lu-old').getBoundingClientRect();
    const nr = panel.querySelector('.lu-new').getBoundingClientRect();
    return {
      digits: levels.dataset.digits,
      overflow: levels.scrollWidth > levels.clientWidth + 1,
      oldClipped: or.left < pr.left + 4,
      newClipped: nr.right > pr.right - 4,
    };
  })()`);
  assert(
    luCheck.digits === '5' && !luCheck.overflow && !luCheck.oldClipped && !luCheck.newClipped,
    `5-digit level-up dialog fits cleanly at 360px without truncation (${JSON.stringify(luCheck)})`,
  );

  // 11. Zero runtime/network errors
  assert(cdp.errors.length === 0, `zero console/runtime errors (${cdp.errors.length})`);
  assert(cdp.failedRequests.length === 0, `zero failed network requests (${cdp.failedRequests.length})`);
  console.log('\nverify-e2e: all behavioral parity checks passed');
} finally {
  if (cdp.errors.length) console.error('CDP ERRORS:', cdp.errors);
  if (cdp.failedRequests.length) console.error('FAILED REQUESTS:', cdp.failedRequests);
  cdp.close();
  proc.kill();
  server.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
