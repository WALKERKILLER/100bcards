import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { build } from 'vite';
import { mkdir, writeFile, rm } from 'node:fs/promises';
import { createApplication } from '../server/app';
import { openDatabase, migrate } from '../server/db';
import { findChrome, launchChrome, CDP, sleep } from './browser-helpers.mjs';
import { randomUUID } from 'node:crypto';
import { captchaImage } from '../server/captcha';

const assert=(ok:unknown,message:string)=>{if(!ok)throw new Error(message);console.log(`ok - ${message}`);};
await mkdir('tmp',{recursive:true});
await build({define:{'import.meta.env.VITE_CLOUD_ENABLED':JSON.stringify('true')},build:{outDir:'tmp/cloud-dist',emptyOutDir:true},logLevel:'error'});
const db=openDatabase(':memory:');migrate(db);
let handler:any=()=>new Response('Starting',{status:503});
const server=serve({fetch:req=>handler(req),hostname:'127.0.0.1',port:0});
if(!server.listening)await new Promise<void>(r=>server.once('listening',r));
const origin=`http://127.0.0.1:${(server.address() as any).port}`;
const {app,service,identity}=createApplication({db,origin,secret:'synthetic-test-fixture-only-not-a-deployment-secret',
  captcha:()=>({answer:'AB234',image:captchaImage('AB234')}),
  fetchQqAvatar:async()=>({body:new Uint8Array(captchaImage('AB234')),contentType:'image/png'})});
app.get('*',serveStatic({root:'./tmp/cloud-dist'}));handler=app.fetch;
const browsers:any[]=[];
const accountName='browser_fixture',password='Synthetic-browser-fixture-password-only';
const fixtureTime=Date.now();
async function page(mobile=false,legacy=false){
  const browser=await launchChrome(findChrome());browsers.push(browser);
  const cdp=new CDP(browser.wsUrl);browser.cdp=cdp;await cdp.ready;
  await cdp.send('Page.enable');await cdp.send('Runtime.enable');await cdp.send('Network.enable');
  await cdp.send('Network.setExtraHTTPHeaders',{headers:{'Accept-Language':'zh-CN,zh;q=0.9'}});
  await cdp.send('Emulation.setLocaleOverride',{locale:'zh-CN'}).catch(()=>{});
  await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:`Date.now=()=>${fixtureTime};`});
  await cdp.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  if(legacy){
    await cdp.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(!localStorage.getItem('human-archive-pixel-2'))localStorage.setItem('human-archive-pixel-2',JSON.stringify({keys:['900000000002:240'],favorites:['900000000002:240'],draws:0,packs:{'base:1':10},baseLimited:true,groupRoster:[{uid:1,name:'旧本地群友',answers:[2,2,2,2,2,2,2,2,2,2,2,2,0,0,0,0,0,0,1,0],avatar:{mode:'custom',qq:'123456'},createdAt:1}]}));`});
  }
  await cdp.send('Emulation.setDeviceMetricsOverride',{width:mobile?430:1280,height:mobile?900:860,deviceScaleFactor:1,mobile});
  await cdp.send('Page.navigate',{url:origin});
  await sleep(800);
  assert(await cdp.waitFor("document.querySelector('#pack3d')?.width>0&&!document.querySelector('.cloud-blocker')",90000),'cloud-enabled game boots without blocking guest gameplay');
  return cdp;
}
async function click(cdp:any,selector:string){
  if(!await cdp.waitFor(`document.querySelector(${JSON.stringify(selector)})&&!document.querySelector(${JSON.stringify(selector)}).disabled&&!document.querySelector('.cloud-blocker')`,8000)){
    console.log('control view diagnostics',await cdp.eval("({screen:document.body.dataset.screen,heading:document.querySelector('#groupBody h2')?.textContent,error:document.querySelector('#grpError')?.textContent,locked:!!document.querySelector('.cloud-blocker')})"));
    throw new Error(`Control is not ready: ${selector}`);
  }
  await cdp.eval(`document.querySelector(${JSON.stringify(selector)}).click()`);
}
async function fill(cdp:any,selector:string,value:string){
  if(!await cdp.waitFor(`document.querySelector(${JSON.stringify(selector)}) instanceof HTMLInputElement&&!document.querySelector(${JSON.stringify(selector)}).disabled`,6000)){
    console.log('input view diagnostics',await cdp.eval("({screen:document.body.dataset.screen,heading:document.querySelector('#groupBody h2')?.textContent,error:document.querySelector('#grpError')?.textContent,locked:!!document.querySelector('.cloud-blocker'),document:performance.timeOrigin})"));
    throw new Error(`Input is not ready: ${selector}`);
  }
  await cdp.eval(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()`);
}
async function login(cdp:any,fromCloud=false,account=accountName){
  await click(cdp,'[aria-label="账号与云存档"]');
  assert(await cdp.waitFor("document.querySelector('#cloudUsername')&&getComputedStyle(document.querySelector('.cloud-dialog')).opacity==='1'",4000),'cloud login dialog is ready');
  const existing=db.prepare('SELECT user_id AS id FROM user_accounts WHERE username=?').get(account) as any;
  if(!existing){
    const invitation=identity.issueInvites(null,1,7).codes[0];
    await cdp.eval("Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent==='邀请码注册')?.click()");
    assert(await cdp.waitFor("document.querySelector('.cloud-captcha img')?.complete&&document.querySelector('.cloud-captcha img')?.naturalWidth===180",6000),'registration loads a real raster image CAPTCHA');
    await writeFile(`tmp/cloud-register-${await cdp.eval('innerWidth<600')?'mobile':'desktop'}.png`,Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
    await fill(cdp,'#cloudPasswordRepeat',password);await fill(cdp,'#cloudInvitation',invitation);await fill(cdp,'#cloudCaptcha','AB234');
  }
  if(fromCloud)await writeFile('tmp/cloud-account-mobile.png',Buffer.from((await cdp.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await fill(cdp,'#cloudUsername',account);await fill(cdp,'#cloudPassword',password);
  await cdp.eval("document.querySelector('.cloud-dialog form').requestSubmit()");
  assert(await cdp.waitFor("!!document.querySelector('.cloud-identity')",10000),'invitation registration or password login creates a real Better Auth session');
  const previousDocument=await cdp.eval('performance.timeOrigin');
  await cdp.eval(`Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent.includes(${JSON.stringify(fromCloud?'载入云端进度':'使用本机进度并启用同步')}))?.click()`);
  assert(await cdp.waitFor(`performance.timeOrigin!==${previousDocument}&&!document.querySelector('.cloud-blocker')&&document.querySelector('#pack3d')?.width>0`,90000),'explicit save enrollment reloads the correct account partition');
  const user=db.prepare('SELECT user_id AS id FROM user_accounts WHERE username=?').get(account) as any;
  for(let i=0;i<80&&!service.save(user.id);i++)await sleep(100);
  assert(!!service.save(user.id),'account progress reaches SQLite after enrollment');
  return user.id;
}
async function waitOwn(cdp:any,revision:number){
  assert(await cdp.waitFor(`(async()=>{const r=await fetch('/api/me/group-card');const x=await r.json();return x?.memberRevision>${revision};})()`,10000),'edited card is committed without administrator approval');
}
async function publish(cdp:any,revision:number){
  await click(cdp,'#grpSubmitBtn');await waitOwn(cdp,revision);
  await cdp.waitFor("document.querySelector('#groupSummon:not([hidden])')||document.querySelector('[data-cloud-group=\"profile\"]')",15000);
  await click(cdp,'#gsSkip');
  const ready=await cdp.waitFor("document.querySelector('[data-cloud-group=\"profile\"]')&&!document.querySelector('#groupSummon:not([hidden])')",10000);
  if(!ready)console.log('publish view diagnostics',await cdp.eval("({screen:document.body.dataset.screen,heading:document.querySelector('#groupBody h2')?.textContent,error:document.querySelector('#grpError')?.textContent,summonHidden:document.querySelector('#groupSummon')?.hidden,submitDisabled:document.querySelector('#grpSubmitBtn')?.disabled,hasNameInput:!!document.querySelector('#grpNameInput')})"),cdp.errors);
  assert(ready,'updated own-card view is reachable after the original summon presentation');
}
try{
  const desktop=await page(false,true);
  await desktop.send('Network.setBlockedURLs',{urls:[`${origin}/api/*`]});
  const initialDocument=await desktop.eval('performance.timeOrigin');
  await desktop.send('Page.reload');
  const offlineBoot=await desktop.waitFor(`performance.timeOrigin!==${initialDocument}&&document.querySelector('#pack3d')?.width>0&&!document.querySelector('.cloud-blocker')`,90000);
  if(!offlineBoot)console.log('offline boot diagnostics',await desktop.eval("({ready:document.readyState,document:performance.timeOrigin,packWidth:document.querySelector('#pack3d')?.width,blocker:document.querySelector('.cloud-blocker')?.textContent,screen:document.body.dataset.screen})"),desktop.errors);
  assert(offlineBoot,'cached local progress boots while every backend request is unavailable');
  await click(desktop,'#groupEntryButton');
  assert(await desktop.waitFor("document.querySelector('#groupBody')?.textContent.includes('缓存卡池')",6000),'an unavailable live catalog is visibly marked as cached');
  await click(desktop,'#groupBack');
  await desktop.send('Network.setBlockedURLs',{urls:[]});
  await desktop.eval("window.dispatchEvent(new Event('online'))");
  const owner=await login(desktop);
  db.prepare("INSERT INTO user_roles VALUES (?,'admin')").run(owner);
  await click(desktop,'[aria-label="账号与云存档"]');
  await desktop.eval("Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent==='立即同步')?.click()");
  assert(await desktop.waitFor("!!document.querySelector('.cloud-admin summary')",6000),'administrator tools require the server-owned role');
  await click(desktop,'.cloud-admin summary');
  await fill(desktop,'#adminInviteCount','2');
  await desktop.eval("document.querySelector('.cloud-admin form').requestSubmit()");
  assert(await desktop.waitFor("document.querySelector('#adminIssuedInvites')?.value.split('\\n').length===2",6000),'administrator interface generates a batch of invitation codes');
  await fill(desktop,'#adminTokenLabel','Browser automation');
  await desktop.eval("document.querySelectorAll('.cloud-admin form')[1].requestSubmit()");
  assert(await desktop.waitFor("document.querySelector('#adminIssuedToken')?.value.startsWith('100b_admin_')",6000),'administrator interface creates a one-time scoped API credential');
  assert(await desktop.eval("(async()=>{const token=document.querySelector('#adminIssuedToken').value;const r=await fetch('/api/admin/invitations',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({count:1,expiresInDays:1})});return r.status===201;})()"),'a scoped bearer credential can generate invitations through HTTP');
  await desktop.eval("Array.from(document.querySelectorAll('.cloud-qq-card button')).find(b=>b.textContent==='生成绑定凭证')?.click()");
  assert(await desktop.waitFor("document.querySelector('#cloudQqBindCode')?.textContent?.startsWith('QQ-')",6000),'authenticated user generates a live QQ binding credential');
  assert(await desktop.eval(`(async()=>{const token=document.querySelector('#adminIssuedToken').value;const code=document.querySelector('#cloudQqBindCode').textContent.trim();const r=await fetch('/api/admin/qq-bindings/verify',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify({username:${JSON.stringify(accountName)},code,qq:'10008888'})});return r.status===200;})()`),'scoped bot bearer verifies the credential and binds the QQ number');
  assert(await desktop.waitFor("document.querySelector('.cloud-avatar-img')?.complete&&document.querySelector('.cloud-avatar-img')?.naturalWidth>0&&document.querySelector('.cloud-qq-card')?.textContent.includes('QQ 10008888')&&!document.querySelector('#cloudQqBindCode')",10000),'SSE updates the bound QQ avatar live without refreshing');
  await desktop.eval("document.querySelector('[aria-label=\"API 凭证记录\"] button')?.click()");
  assert(await desktop.waitFor("!document.querySelector('#adminIssuedToken')&&document.querySelector('[aria-label=\"API 凭证记录\"]')?.textContent.includes('已撤销')",6000),'administrator can revoke a credential and its cleartext disappears');
  await desktop.eval("Array.from(document.querySelectorAll('.cloud-admin button')).find(b=>b.textContent==='收起明文')?.click()");
  await writeFile('tmp/cloud-admin-desktop.png',Buffer.from((await desktop.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  await click(desktop,'.cloud-dialog .cloud-dialog-head button');
  assert(await desktop.eval("JSON.parse(localStorage.getItem('human-archive-pixel-2')).groupRoster[0].uid===1"),'cloud migration leaves the original legacy save untouched');
  const migrated=service.save(owner)!.payload!;
  assert(migrated.keys.includes('900000500001:240')&&!JSON.stringify(migrated).includes('answers')&&!JSON.stringify(migrated).includes('qqUrl'),'legacy references survive privately without uploading source questionnaires');
  await click(desktop,'#groupEntryButton');
  await click(desktop,'#grpConsentCheck');await click(desktop,'[data-cloud-group="new"]');
  for(let i=0;i<20;i++){
    assert(await desktop.waitFor(`document.querySelector('.grp-q')||document.querySelector('[data-grp-opt]')`,3000),'questionnaire step is interactive');
    await desktop.eval("document.querySelectorAll('[data-grp-opt]')[1].click()");
    await sleep(280);
  }
  assert(await desktop.waitFor("!!document.querySelector('#grpNameInput')",4000),'original pixel studio opens after the questionnaire');
  assert(await desktop.waitFor("!document.querySelector('#grpQQInput')&&document.querySelector('#grpQQStatus')?.textContent.includes('已自动生成绑定 QQ 像素形象')",8000),'cloud group studio auto-pixelates the bound QQ avatar without manual QQ input');
  await fill(desktop,'#grpNameInput','云端测试群友');
  await publish(desktop,0);
  await desktop.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  let own=service.own(owner)!;
  const uid=own.uid,before=[...own.draft.answers];
  const mobile=await page(true);await login(mobile,true);
  await click(mobile,'#groupEntryButton');
  assert(await mobile.waitFor("document.querySelector('#groupBody')?.textContent.includes('云端测试群友')",6000),'a second device receives the shared group card');
  await click(desktop,'#groupEntryButton');
  await click(desktop,'[data-cloud-group="answers"]');
  await click(desktop,'[data-cloud-question="0"]');
  await click(desktop,'[data-grp-opt="1"]');await sleep(300);
  await click(desktop,'[data-cloud-group="profile-next"]');
  await fill(desktop,'#grpWishInput','跨设备实时更新');
  await publish(desktop,own.memberRevision);
  own=service.own(owner)!;
  assert(own.uid===uid&&own.draft.answers.every((v,i)=>v===(i===0?1:before[i])),'one question changes without replacing identity or the other nineteen answers');
  assert(await mobile.waitFor("document.querySelector('#groupBody')?.textContent.includes('跨设备实时更新')",10000),'SSE updates the other device without a page refresh');
  const attributes=JSON.stringify(own.card!.attributes),tier=own.card!.tier;
  await click(desktop,'#groupEntryButton');
  await click(desktop,'[data-cloud-group="profile"]');
  await click(desktop,'[data-grp-mode="custom"]');
  await click(desktop,'[data-st-hair="#4b84d8"]');await fill(desktop,'#grpNameInput','新的卡面');
  await publish(desktop,own.memberRevision);
  own=service.own(owner)!;
  assert(JSON.stringify(own.card!.attributes)===attributes&&own.card!.tier===tier,'redesigning appearance and nickname does not reroll stats');
  assert(await mobile.waitFor("document.querySelector('#groupBody')?.textContent.includes('新的卡面')",10000),'published cosmetic edits propagate to an existing card view');
  const publicJSON=JSON.stringify(service.pool());
  assert(!/answers|deterministic|qqUrl|example.test/.test(publicJSON),'public pool exposes no private questionnaire or account fields');
  await click(desktop,'#groupBack');
  assert(await desktop.waitFor("!document.querySelector('#homeView').hidden&&!document.querySelector('#stage').classList.contains('swapping')&&!document.querySelector('#drawSingle').disabled",5000),'home draw controls are ready after editing');
  await click(desktop,'#drawSingle');
  const revealed=await desktop.waitFor("!document.querySelector('#resultView').hidden",10000);
  if(!revealed)console.log('draw diagnostics',await desktop.eval("({screen:document.body.dataset.screen,dialog:document.querySelector('#dialog')?.open,dialogTitle:document.querySelector('#dialogTitle')?.textContent,disabled:document.querySelector('#drawSingle')?.disabled,stage:document.querySelector('#stage')?.className,errors:document.querySelector('#grpError')?.textContent})"),desktop.errors);
  assert(revealed,'single-pull gameplay still completes with cloud persistence enabled');
  for(let i=0;i<100&&(service.save(owner)?.payload?.draws??0)<1;i++)await sleep(100);
  assert((service.save(owner)?.payload?.draws??0)>=1,'draw progress is synchronized without changing inventory rules');
  assert(await mobile.waitFor("document.querySelector('#homeCount')?.textContent.includes('已开启 1 包')",10000),'a clean second device receives personal progress at a safe boundary');
  const target=await desktop.send('Target.createTarget',{url:origin});
  const tabs=await fetch(`http://${new URL(browsers[0].wsUrl).host}/json/list`).then(r=>r.json()) as any[];
  const sibling=new CDP(tabs.find(t=>t.id===target.targetId).webSocketDebuggerUrl);
  await sibling.ready;await sibling.send('Runtime.enable');
  assert(await sibling.waitFor("document.querySelector('.cloud-blocker')?.textContent.includes('另一标签页')",10000),'a second tab stops before it can mutate the shared local save');
  sibling.close();await desktop.send('Target.closeTarget',{targetId:target.targetId});
  await click(desktop,'#resultBack');
  await mobile.send('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  await click(desktop,'#drawSingle');
  assert(await desktop.waitFor("!document.querySelector('#resultView').hidden",10000),'the online device advances independently');
  for(let i=0;i<100&&(service.save(owner)?.payload?.draws??0)<2;i++)await sleep(100);
  const remoteKeys=JSON.stringify(service.save(owner)!.payload!.keys);
  await click(mobile,'#drawSingle');
  assert(await mobile.waitFor("!document.querySelector('#resultView').hidden",10000),'the offline device can still draw locally');
  await mobile.send('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
  await mobile.eval("window.dispatchEvent(new Event('online'))");
  await click(mobile,'[aria-label="账号与云存档"]');
  assert(await mobile.waitFor("!!document.querySelector('.cloud-conflict')",10000),'divergent device histories require an explicit recovery choice');
  await writeFile('tmp/cloud-conflict-mobile.png',Buffer.from((await mobile.send('Page.captureScreenshot',{format:'png'})).data,'base64'));
  assert(JSON.stringify(service.save(owner)!.payload!.keys)===remoteKeys,'conflict detection preserves the already committed cloud history');
  await click(mobile,'.cloud-dialog .cloud-dialog-head button');
  await click(mobile,'#resultBack');
  await click(mobile,'[aria-label="账号与云存档"]');
  const conflictDocument=await mobile.eval('performance.timeOrigin');
  await mobile.eval("Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent.includes('采用云端进度'))?.click()");
  assert(await mobile.waitFor(`performance.timeOrigin!==${conflictDocument}&&document.querySelector('#homeCount')?.textContent.includes('已开启 2 包')`,90000),'explicit cloud selection restores canonical progress');
  assert(await mobile.eval(`new Promise(resolve=>{const r=indexedDB.open('100bcards-cloud-v1',1);r.onsuccess=()=>{const q=r.result.transaction('records').objectStore('records').getAllKeys();q.onsuccess=()=>{r.result.close();resolve(q.result.some(k=>String(k).startsWith('recovery:${owner}:')));};};})`),'both histories remain available in durable local recovery records');
  await click(mobile,'[aria-label="账号与云存档"]');
  const sessionReady=await mobile.waitFor("!!document.querySelector('.cloud-identity')",15000);
  if(!sessionReady)console.log('session diagnostics',await mobile.eval(`(async()=>{const b=await fetch('/api/bootstrap').then(r=>r.json());return {authenticated:!!b.user,activeOwner:localStorage.getItem('100bcards-active-owner-v1')===${JSON.stringify(owner)},screen:document.body.dataset.screen,dialogOpen:document.querySelector('.cloud-dialog')?.open,hasLogin:!!document.querySelector('#cloudUsername'),count:document.querySelector('#homeCount')?.textContent,message:document.querySelector('.cloud-dialog [role="alert"]')?.textContent,locked:!!document.querySelector('.cloud-blocker')};})()`),mobile.errors);
  assert(sessionReady,'the restored account session is reconciled before logout');
  const logoutDocument=await mobile.eval('performance.timeOrigin');
  await mobile.eval("Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent.includes('退出账号'))?.click()");
  assert(await mobile.waitFor(`performance.timeOrigin!==${logoutDocument}&&document.querySelector('#homeCount')?.textContent.includes('已开启 0 包')`,90000),'logout restores the guest partition without leaking account progress');
  const other=await login(mobile,false,'another_browser_fixture');
  assert(other!==owner&&service.save(other)?.payload?.draws===0&&service.own(other)===null,'a different account starts with its selected guest save and no other user private card');
  await click(mobile,'[aria-label="账号与云存档"]');
  await click(mobile,'.cloud-danger summary');await click(mobile,'.cloud-danger input[type="checkbox"]');
  await mobile.eval("Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent.includes('重置云存档'))?.click()");
  assert(await mobile.waitFor("!!document.querySelector('.cloud-conflict')",10000),'cloud reset requires an explicit new-generation recovery choice');
  await mobile.eval("Array.from(document.querySelectorAll('.cloud-dialog button')).find(b=>b.textContent.includes('采用本机进度'))?.click()");
  for(let i=0;i<100&&!service.save(other)?.payload;i++)await sleep(100);
  assert(service.save(other)?.payload?.draws===0,'explicitly choosing a clean device save recreates the reset generation');
  const resetDocument=await mobile.eval('performance.timeOrigin');
  await mobile.send('Page.reload');
  assert(await mobile.waitFor(`performance.timeOrigin!==${resetDocument}&&document.querySelector('#pack3d')?.width>0&&!document.querySelector('.cloud-blocker')`,90000),'the recovered account can reopen gameplay');
  await sleep(300);
  const pendingBeforeDoc=await mobile.eval('performance.timeOrigin');
  const latest=service.save(other)!,captured=service.own(owner)!.card!;
  service.writeSave(other,{timeline:service.state().timeline,generation:latest.generation,expectedRevision:latest.revision,schemaVersion:1,mutationId:randomUUID(),
    payload:{...latest.payload,packs:{'group:1':1},currentPack:'group:1',pending:{cards:[`${captured.id}:240`],pack:'group:1',queue:[],rest:[],wishId:0,projection:{...captured,name:'尚未揭晓的旧卡面'}}}});
  assert(await mobile.waitFor(`performance.timeOrigin!==${pendingBeforeDoc}&&document.querySelector('#pack3d')?.width>0&&document.querySelector('#pileCount')?.dataset.total==='1'&&!document.querySelector('#stage').classList.contains('swapping')&&!document.querySelector('#drawSingle').disabled`,90000),'a persisted pending group pull survives reload and remote catalog changes');
  await click(mobile,'#drawSingle');
  const pendingRevealed=await mobile.waitFor("!document.querySelector('#resultView').hidden&&document.querySelector('#personCard')?.textContent.includes('尚未揭晓的旧卡面')",20000);
  if(!pendingRevealed)console.log('pending reveal diagnostics',await mobile.eval("({screen:document.body.dataset.screen,resultHidden:document.querySelector('#resultView')?.hidden,card:document.querySelector('#personCard')?.textContent?.slice(0,120),dialogOpen:document.querySelector('#dialog')?.open,dialogTitle:document.querySelector('#dialogTitle')?.textContent,disabled:document.querySelector('#drawSingle')?.disabled,stage:document.querySelector('#stage')?.className})"),mobile.errors);
  assert(pendingRevealed,'the pending reveal uses its captured display projection');
  await click(mobile,'#resultBack');await click(mobile,'#binderButton');
  assert(await mobile.waitFor("document.querySelector('#binderList')?.textContent.includes('新的卡面')",6000),'collection display resolves the same identity to the latest published card');
  async function lifecycle(withdraw:boolean){
    const card=service.own(owner)!;
    return desktop.eval(`fetch('/api/me/group-card/${withdraw?'withdraw':'publish'}',{method:'POST',headers:{'Content-Type':'application/json'},body:${JSON.stringify(JSON.stringify({
      timeline:service.state().timeline,expectedDraftRevision:card.draftRevision,expectedMemberRevision:card.memberRevision,mutationId:randomUUID(),
    }))}}).then(r=>r.status)`);
  }
  assert(await lifecycle(true)===200,'the owner can withdraw their card through authenticated HTTP');
  assert(await mobile.waitFor("document.querySelector('#binderList')?.textContent.includes('已撤回的群友')",10000),'an already collected card is redacted live on another account');
  assert(await lifecycle(false)===200,'the owner can republish the same card identity');
  assert(await mobile.waitFor("document.querySelector('#binderList')?.textContent.includes('新的卡面')",10000),'republishing restores the existing collection view');
  for(let i=0;i<60&&(service.save(other)?.payload?.draws??0)<1;i++)await sleep(100);
  assert(service.own(owner)?.uid===uid&&service.save(other)?.payload?.draws===1,'card lifecycle updates preserve identity and personal draw progress');
  const errors=[...desktop.errors,...mobile.errors];
  assert(errors.length===0,'cloud UI, login, questionnaire, live updates, and gameplay have zero runtime errors');
  console.log('verify-cloud-e2e: passed');
}finally{
  for(const browser of browsers){browser.cdp?.close();browser.proc.kill();await rm(browser.userDataDir,{recursive:true,force:true,maxRetries:3,retryDelay:100}).catch(()=>{});}
  server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));db.close();
}
