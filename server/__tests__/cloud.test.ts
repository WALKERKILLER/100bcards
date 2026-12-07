import { afterEach, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { openDatabase, migrate } from '../db';
import { createApplication } from '../app';
import { emptyDraft } from '../../src/core/cloud-contract';
import { GROUP_QUESTIONS, STUDIO_HAIRS } from '../../src/data/group-questions';
import { EventHub } from '../events';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { Service } from '../service';
import { captchaImage } from '../captcha';
import { BootstrapSchema, LeaderboardSchema, OwnSchema, PoolSchema } from '../api-schema';

const FIXTURE_PASSWORD='Synthetic-fixture-password-only';

const databases: ReturnType<typeof openDatabase>[] = [];
const folders:string[]=[];
afterEach(() => { for (const db of databases.splice(0)) db.close();for(const folder of folders.splice(0))rmSync(folder,{recursive:true,force:true}); });
async function fixture() {
  const db = openDatabase(':memory:'); databases.push(db); migrate(db);
  const { app, service, identity, hub } = createApplication({ db, origin: 'http://localhost:8787',
    secret: 'synthetic-test-fixture-only-not-a-deployment-secret',
    captcha:()=>({answer:'AB234',image:captchaImage('AB234')}),
    fetchQqAvatar: async () => ({ body: new Uint8Array(captchaImage('AB234')), contentType: 'image/png' }),
  });
  const call = (path: string, method = 'GET', data?: any, cookie = '') => app.request(`http://localhost:8787/api${path}`, {
    method, headers: { origin: 'http://localhost:8787', 'content-type': 'application/json', cookie },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  });
  async function challenge() {
    const challenge=await call('/auth/captcha'),captcha=await challenge.json() as any;
    const binding=challenge.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
    return {captcha,binding};
  }
  async function login(label: string) {
    const username=label.split('@')[0].replace(/-/g,'_');
    const {captcha,binding}=await challenge();
    const invitation=identity.issueInvites(null,1,7).codes[0];
    expect((await call('/auth/register','POST',{username,password:FIXTURE_PASSWORD,passwordConfirmation:FIXTURE_PASSWORD,invitation,captchaId:captcha.id,captchaAnswer:'AB234'},binding)).status).toBe(201);
    const response = await call('/auth/login', 'POST', { username, password:FIXTURE_PASSWORD });
    expect(response.status).toBe(200);
    const cookie = response.headers.getSetCookie().map(s => s.split(';')[0]).join('; ');
    const boot = await (await call('/bootstrap','GET',undefined,cookie)).json() as any;
    expect(boot.user.id).toBeTruthy();
    return { cookie, boot };
  }
  return { db, service, call, login, app, identity, hub, challenge };
}
const source = () => ({ ...emptyDraft(), name:'测试群友', consent:true, answers:GROUP_QUESTIONS.map(q => q.opts[0].v) });
const patch = (draft: ReturnType<typeof source>) => ({ ...draft, answers:undefined,
  answerChanges: draft.answers.map((optionValue,i) => ({ questionId:i+1, optionValue })) });
describe('cloud trust and publication boundaries', () => {
  it('requires invitation, matching passwords and single-use cookie-bound CAPTCHA, with no partial registration',async()=>{
    const {call,identity,db,challenge}=await fixture();
    const invitation=identity.issueInvites(null,1,7).codes[0],{captcha,binding}=await challenge();
    const value={username:'New_Account',password:FIXTURE_PASSWORD,passwordConfirmation:FIXTURE_PASSWORD,invitation,captchaId:captcha.id,captchaAnswer:'AB234'};
    const image=await call(captcha.imageUrl.slice(4));
    expect(image.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await image.arrayBuffer()).subarray(0,8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(JSON.stringify(captcha)).not.toContain('AB234');
    expect((await call('/auth/register','POST',{...value,passwordConfirmation:'Different-password'},binding)).status).toBe(422);
    expect((await call('/auth/register','POST',value)).status).toBe(422);
    expect(identity.availableInvite(invitation)).toBeTruthy();
    expect((await call('/auth/register','POST',{...value,captchaAnswer:'WRONG'},binding)).status).toBe(422);
    expect((await call('/auth/register','POST',value,binding)).status).toBe(422);
    const next=await challenge();
    expect((await call('/auth/register','POST',{...value,captchaId:next.captcha.id},next.binding)).status).toBe(201);
    const login=await call('/auth/login','POST',{username:'NEW_ACCOUNT',password:FIXTURE_PASSWORD});
    expect(login.status).toBe(200);expect(await login.json()).toEqual({ok:true});
    const cookie=login.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ');
    expect((await call('/auth/login','POST',{username:'new_account',password:'Wrong-fixture-password'})).status).toBe(400);
    const boot=await (await call('/bootstrap','GET',undefined,cookie)).json() as any;
    expect(BootstrapSchema.safeParse(boot).success).toBe(true);
    expect(boot.user.username).toBe('new_account');expect(boot.admin).toBe(false);
    expect(JSON.stringify(boot)).not.toMatch(/email|accounts.invalid|password|token/);
    const retained=JSON.stringify(db.prepare('SELECT * FROM invitations').all());
    expect(retained).not.toContain(invitation.replace(/-/g,''));
    expect((db.prepare('SELECT password FROM account').get() as any).password).not.toBe(FIXTURE_PASSWORD);
    expect((await call('/auth/logout','POST',{},cookie)).status).toBe(200);
    expect((await call('/save','GET',undefined,cookie)).status).toBe(401);
    expect((await call('/auth/logout','POST',{})).status).toBe(200);
  });
  it('redeems an invitation atomically during racing registrations and preserves an invite on duplicate account failure',async()=>{
    const {call,identity,db,challenge}=await fixture();
    const invitation=identity.issueInvites(null,1,7).codes[0],one=await challenge(),two=await challenge();
    const register=(username:string,c:typeof one,code=invitation)=>call('/auth/register','POST',{username,password:FIXTURE_PASSWORD,passwordConfirmation:FIXTURE_PASSWORD,invitation:code,captchaId:c.captcha.id,captchaAnswer:'AB234'},c.binding);
    const results=await Promise.all([register('Race_One',one),register('Race_Two',two)]);
    expect(results.map(r=>r.status).sort()).toEqual([201,422]);
    expect((db.prepare('SELECT count(*) AS n FROM user_accounts').get() as any).n).toBe(1);
    const username=(db.prepare('SELECT username FROM user_accounts').get() as any).username;
    const code=identity.issueInvites(null,1,7).codes[0];
    expect((await register(username.toUpperCase(),await challenge(),code)).status).toBe(409);
    expect(identity.availableInvite(code)).toBeTruthy();
    const expired=await challenge();db.prepare('UPDATE captcha_challenges SET expires_at=0 WHERE id=?').run(expired.captcha.id);
    expect((await register('expired',expired,code)).status).toBe(422);
    const id=(db.prepare('SELECT id FROM invitations WHERE used_at IS NULL').get() as any).id;
    identity.revokeInvite('operator',id);
    expect((await register('revoked',await challenge(),code)).status).toBe(422);
    const expiredCode=identity.issueInvites(null,1,1).codes[0];
    db.prepare('UPDATE invitations SET expires_at=0 WHERE used_at IS NULL AND revoked_at IS NULL').run();
    expect((await register('expired_invite',await challenge(),expiredCode)).status).toBe(422);
  });
  it('restricts invitation administration by role and scopes bearer credentials, expiry and revocation',async()=>{
    const {call,login,db,app}=await fixture(),a=await login('admin_fixture'),b=await login('ordinary_fixture');
    expect((await call('/admin/invitations','GET',undefined,b.cookie)).status).toBe(403);
    expect((await call('/admin/invitations','GET')).status).toBe(401);
    db.prepare("INSERT INTO user_roles VALUES (?,'admin')").run(a.boot.user.id);
    const tokenResponse=await call('/admin/tokens','POST',{label:'test automation',expiresInDays:1},a.cookie);
    expect(tokenResponse.status).toBe(201);
    const token=await tokenResponse.json() as any;
    const bearer=(path:string,method='GET',body?:any,origin?:string)=>app.request(`http://localhost:8787/api${path}`,{
      method,headers:{authorization:`Bearer ${token.token}`,'content-type':'application/json',...(origin?{origin}:{})},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),
    });
    expect((await bearer('/admin/invitations','POST',{count:2,expiresInDays:7})).status).toBe(201);
    expect((await bearer('/admin/tokens','POST',{label:'bypass',expiresInDays:1})).status).toBe(403);
    expect((await bearer('/save')).status).toBe(401);
    expect((await bearer('/admin/invitations','POST',{count:1,expiresInDays:1},'https://other.example.test')).status).toBe(403);
    expect((await call('/admin/invitations','POST',{count:101,expiresInDays:1},a.cookie)).status).toBe(422);
    const listing=JSON.stringify(await (await bearer('/admin/invitations')).json());
    expect(listing).not.toContain('code_hash');
    expect(JSON.stringify(db.prepare('SELECT * FROM admin_tokens').all())).not.toContain(token.token);
    expect(JSON.stringify(await (await call('/admin/tokens','GET',undefined,a.cookie)).json())).not.toContain(token.token);
    db.prepare("DELETE FROM user_roles WHERE user_id=?").run(a.boot.user.id);
    expect((await bearer('/admin/invitations')).status).toBe(401);
    db.prepare("INSERT INTO user_roles VALUES (?,'admin')").run(a.boot.user.id);
    db.prepare('UPDATE admin_tokens SET expires_at=0 WHERE id=?').run(token.id);
    expect((await bearer('/admin/invitations')).status).toBe(401);
    db.prepare('UPDATE admin_tokens SET expires_at=? WHERE id=?').run(Date.now()+10000,token.id);
    expect((await call(`/admin/tokens/${token.id}`,'DELETE',{},a.cookie)).status).toBe(200);
    expect((await bearer('/admin/invitations')).status).toBe(401);
    const document=await (await call('/openapi.json')).json() as any;
    expect(document.openapi).toBe('3.1.0');
    expect(document.paths['/api/admin/invitations'].post.security).toEqual([{SessionCookie:[]},{AdminBearer:[]}]);
    expect(document.paths['/api/me/group-card/draft'].patch.security).toEqual([{SessionCookie:[]}]);
    expect(document.paths['/api/auth/register'].post.security).toEqual([{CaptchaBinding:[]}]);
    expect(document.components.schemas.GroupDraft.properties.answers).toBeTruthy();
  });
  it('limits login attempts durably without storing account names in rate budgets or exposing raw signup endpoints',async()=>{
    const {call,db}=await fixture();
    for(let i=0;i<10;i++)expect((await call('/auth/login','POST',{username:'budget_account',password:FIXTURE_PASSWORD})).status).toBe(400);
    expect((await call('/auth/login','POST',{username:'BUDGET_ACCOUNT',password:FIXTURE_PASSWORD})).status).toBe(429);
    expect((await call('/auth/email-otp/request-password-reset','POST',{email:'budget@example.test'})).status).toBe(404);
    expect((await call('/auth/sign-up/email','POST',{})).status).toBe(404);
    expect(JSON.stringify(db.prepare('SELECT * FROM auth_budgets').all())).not.toContain('budget_account');
    db.prepare('UPDATE auth_budgets SET started_at=0').run();
    expect((await call('/auth/login','POST',{username:'budget_account',password:FIXTURE_PASSWORD})).status).toBe(400);
    expect((db.prepare("SELECT count FROM auth_budgets WHERE key!='login:global'").get() as any).count).toBe(1);
  });
  it('uses real password sessions, isolates saves, rejects cross-origin writes and deduplicates CAS', async () => {
    const { call, login, db, app } = await fixture(), a = await login('alice@example.test'), b = await login('bob@example.test');
    const body = { timeline:a.boot.timeline, generation:null, expectedRevision:0, schemaVersion:1, mutationId:randomUUID(), payload:{keys:[],packs:{'base:1':10},draws:0} };
    expect((await call('/save','PUT',body)).status).toBe(401);
    expect((await app.request('http://localhost:8787/api/save',{method:'PUT',headers:{origin:'https://other.example.test','content-type':'application/json',cookie:a.cookie},body:JSON.stringify(body)})).status).toBe(403);
    expect((await call('/save','PUT',body,a.cookie)).status).toBe(200);
    expect((await call('/save','PUT',body,a.cookie)).status).toBe(200);
    expect((await (await call('/save','GET',undefined,b.cookie)).json())).toBeNull();
    expect((await call('/save','PUT',{...body,mutationId:randomUUID()},a.cookie)).status).toBe(409);
    expect((await call('/save','PUT',{...body,payload:{...body.payload,draws:1}},a.cookie)).status).toBe(422);
    const row = db.prepare('SELECT revision FROM player_saves').get() as any;
    expect(row.revision).toBe(1);
    const saved:any=await (await call('/save','GET',undefined,a.cookie)).json();
    const {payload:_payload,...resetBody}=body;
    const reset={...resetBody,generation:saved.generation,expectedRevision:saved.revision,mutationId:randomUUID()};
    expect((await call('/save/reset','POST',reset,a.cookie)).status).toBe(200);
    expect((await call('/save','PUT',{...reset,payload:body.payload,mutationId:randomUUID()},a.cookie)).status).toBe(409);
  });
  it('publishes immediately, edits one zero-valued answer and preserves identity/stats on cosmetic edits', async () => {
    const { call, login, service } = await fixture(), {cookie,boot} = await login('member@example.test');
    const draft = source(), changes:any = patch(draft); delete changes.answers;
    let own:any = await (await call('/me/group-card/draft','PATCH',{timeline:boot.timeline, expectedDraftRevision:0, baseMemberRevision:0, patch:changes},cookie)).json();
    expect(own.draftRevision).toBe(1);
    const publish = () => call('/me/group-card/publish','POST',{timeline:boot.timeline, expectedDraftRevision:own.draftRevision, expectedMemberRevision:own.memberRevision, mutationId:randomUUID()},cookie);
    let response = await publish(); expect(response.status).toBe(200); own = await response.json();
    const uid = own.uid, attributes = own.card.attributes, tier = own.card.tier;
    own = await (await call('/me/group-card/draft','PATCH',{timeline:boot.timeline, expectedDraftRevision:own.draftRevision, baseMemberRevision:own.memberRevision, patch:{name:'改名了',avatar:{...draft.avatar,hair:STUDIO_HAIRS[1]}}},cookie)).json();
    if (!own.draftRevision) throw new Error(JSON.stringify(own));
    response = await publish(); expect(response.status).toBe(200); own = await response.json();
    expect(own.uid).toBe(uid); expect(own.card.attributes).toEqual(attributes); expect(own.card.tier).toBe(tier);
    const before = [...own.draft.answers];
    own = await (await call('/me/group-card/draft','PATCH',{timeline:boot.timeline, expectedDraftRevision:own.draftRevision, baseMemberRevision:own.memberRevision, patch:{answerChanges:[{questionId:19,optionValue:0}]}},cookie)).json();
    expect(own.draft.answers).toEqual(before.map((v,i)=>i===18?0:v));
    expect((await call('/me/group-card/publish','POST',{timeline:boot.timeline, expectedDraftRevision:0, expectedMemberRevision:0, mutationId:randomUUID()},cookie)).status).toBe(409);
    response = await publish(); expect(response.status).toBe(200); own = await response.json();
    expect(own.uid).toBe(uid);
    const pool = service.pool();
    expect(OwnSchema.safeParse(own).success).toBe(true);
    expect(PoolSchema.safeParse(pool).success).toBe(true);
    expect(pool.cards).toHaveLength(1);
    expect(JSON.stringify(pool)).not.toMatch(/answers|deterministic|example.test|qqUrl/);
    const revision=pool.revision;
    expect((await publish()).status).toBe(200);
    expect(service.pool().revision).toBe(revision);
  });
  it('withdraws without removing collected identity and rejects another account draft access', async () => {
    const { call, login, service } = await fixture(), a = await login('one@example.test'), b = await login('two@example.test');
    const changes:any=patch(source()); delete changes.answers;
    let own:any=await (await call('/me/group-card/draft','PATCH',{timeline:a.boot.timeline,expectedDraftRevision:0,baseMemberRevision:0,patch:changes},a.cookie)).json();
    own=await (await call('/me/group-card/publish','POST',{timeline:a.boot.timeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:own.memberRevision,mutationId:randomUUID()},a.cookie)).json();
    expect(await (await call('/me/group-card','GET',undefined,b.cookie)).json()).toBeNull();
    own=await (await call('/me/group-card/withdraw','POST',{timeline:a.boot.timeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:own.memberRevision,mutationId:randomUUID()},a.cookie)).json();
    expect(own.published).toBe(false); expect(service.pool().cards[0].withdrawn).toBe(true);
    const oldTimeline = a.boot.timeline; service.db.prepare('UPDATE server_state SET timeline=?').run(randomUUID());
    expect((await call('/me/group-card/publish','POST',{timeline:oldTimeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:own.memberRevision,mutationId:randomUUID()},a.cookie)).status).toBe(409);
  });
  it('replays committed events by scope and bounds slow-client queues',async()=>{
    const {service,login,hub}=await fixture(),a=await login('events-a@example.test'),b=await login('events-b@example.test');
    const cursor=service.cursor();
    const one=hub.subscribe(a.boot.user.id,cursor),two=hub.subscribe(b.boot.user.id,cursor),guest=hub.subscribe(null,cursor);
    service.event(a.boot.user.id,'save.changed',1);service.event(b.boot.user.id,'save.changed',1);service.event(null,'pool.changed',1);
    await new Promise(r=>queueMicrotask(()=>r(undefined)));
    expect(one.client.queue.filter(x=>x.owner_id).map(x=>x.owner_id)).toEqual([a.boot.user.id]);
    expect(two.client.queue.filter(x=>x.owner_id).map(x=>x.owner_id)).toEqual([b.boot.user.id]);
    expect(guest.client.queue.map(x=>x.kind)).toEqual(['pool.changed']);
    one.close();two.close();guest.close();
    const replay=new EventHub(service.db,()=>service.state().timeline),sub=replay.subscribe(null,cursor);
    expect(sub.client.queue.map(x=>x.kind)).toEqual(['pool.changed']);
    for(let i=0;i<150;i++)service.event(null,'pool.changed',i+2);
    replay.notify();
    expect(sub.client.reset).toBe(true);expect(sub.client.queue.length).toBeLessThanOrEqual(100);
    sub.close();replay.close();
  });
  it('account deletion revokes sessions, removes private sources, and leaves a redacted identity',async()=>{
    const {call,login,service,db}=await fixture(),a=await login('delete@example.test');
    const changes:any=patch(source());delete changes.answers;
    let own:any=await (await call('/me/group-card/draft','PATCH',{timeline:a.boot.timeline,expectedDraftRevision:0,baseMemberRevision:0,patch:changes},a.cookie)).json();
    own=await (await call('/me/group-card/publish','POST',{timeline:a.boot.timeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:0,mutationId:randomUUID()},a.cookie)).json();
    expect((await call('/account/delete','POST',{timeline:a.boot.timeline,confirmation:'DELETE'},a.cookie)).status).toBe(200);
    expect((await call('/me/group-card','GET',undefined,a.cookie)).status).toBe(401);
    expect(db.prepare('SELECT 1 FROM user WHERE id=?').get(a.boot.user.id)).toBeUndefined();
    const retained=db.prepare('SELECT source,draft,owner_id FROM group_members WHERE uid=?').get(own.uid) as any;
    expect(retained).toEqual({source:null,draft:'{}',owner_id:null});
    expect(service.pool().cards[0]).toMatchObject({groupUid:own.uid,withdrawn:true});
  });
  it('backs up a live WAL database and rejects the abandoned timeline after restore',async()=>{
    mkdirSync('tmp',{recursive:true});const folder=mkdtempSync('tmp/cloud-backup-');folders.push(folder);
    const db=openDatabase(`${folder}/live.sqlite`);databases.push(db);migrate(db);
    db.prepare('INSERT INTO user VALUES (?,?,?,?,?,?,?)').run('fixture','fixture','backup@example.test',1,null,1,1);
    const service=new Service(db),timeline=service.state().timeline;
    const body={timeline,generation:null,expectedRevision:0,schemaVersion:1,mutationId:randomUUID(),payload:{keys:[],draws:1}};
    const first=service.writeSave('fixture',body);
    await db.backup(`${folder}/backup.sqlite`);
    service.writeSave('fixture',{...body,generation:first.generation,expectedRevision:first.revision,mutationId:randomUUID(),payload:{keys:[],draws:2}});
    const restored=openDatabase(`${folder}/backup.sqlite`);databases.push(restored);
    restored.prepare('UPDATE server_state SET timeline=?').run(randomUUID());
    const recovered=new Service(restored);
    expect(recovered.save('fixture')?.payload?.draws).toBe(1);
    expect(()=>recovered.writeSave('fixture',{...body,generation:first.generation,expectedRevision:1,mutationId:randomUUID()})).toThrow('云端版本已更新');
  });
  it('enforces bot-verified single-use QQ binding credentials, 1-to-1 uniqueness, live SSE updates, and same-origin avatars',async()=>{
    const {call,login,db,app}=await fixture();
    const adminUser=await login('bot_admin'),alice=await login('alice_qq'),bob=await login('bob_qq');
    db.prepare("INSERT INTO user_roles VALUES (?,'admin')").run(adminUser.boot.user.id);
    const tokenRes=await call('/admin/tokens','POST',{label:'astrbot',expiresInDays:7},adminUser.cookie);
    expect(tokenRes.status).toBe(201);
    const botToken=(await tokenRes.json() as any).token as string;
    const bot=(path:string,method='GET',body?:any)=>app.request(`http://localhost:8787/api${path}`,{
      method,headers:{authorization:`Bearer ${botToken}`,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),
    });
    // Unbound state: avatar proxy and bot lookup return 404
    expect((await call('/me/qq-avatar','GET',undefined,alice.cookie)).status).toBe(404);
    expect((await bot('/admin/qq-bindings/123456789')).status).toBe(404);
    // Issuing a second code replaces the first unused code; raw code is never stored
    const firstIssue=await call('/me/qq-bind-code','POST',{},alice.cookie);
    expect(firstIssue.status).toBe(201);
    const code1=(await firstIssue.json() as any).code as string;
    const secondIssue=await call('/me/qq-bind-code','POST',{},alice.cookie);
    expect(secondIssue.status).toBe(201);
    const code2=(await secondIssue.json() as any).code as string;
    expect(code2).not.toBe(code1);
    expect(JSON.stringify(db.prepare('SELECT * FROM qq_bind_tokens').all())).not.toContain(code2.replace(/-/g,''));
    // Ordinary users cannot verify or look up bindings
    expect((await call('/admin/qq-bindings/verify','POST',{username:'alice_qq',code:code2,qq:'123456789'},alice.cookie)).status).toBe(403);
    expect((await call('/admin/qq-bindings/123456789','GET',undefined,alice.cookie)).status).toBe(403);
    // Replaced code, wrong username, and invalid QQ are rejected
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'alice_qq',code:code1,qq:'123456789'})).status).toBe(422);
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'bob_qq',code:code2,qq:'123456789'})).status).toBe(422);
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'alice_qq',code:code2,qq:'0012'})).status).toBe(422);
    // Valid bot verification succeeds (case-insensitive username & normalized code) and emits account.changed
    const verifyRes=await bot('/admin/qq-bindings/verify','POST',{username:'ALICE_QQ',code:code2.toLowerCase().replace(/-/g,''),qq:'123456789'});
    expect(verifyRes.status).toBe(200);
    expect(await verifyRes.json()).toMatchObject({ok:true,username:'alice_qq',qq:'123456789'});
    // Replay of the same credential fails
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'alice_qq',code:code2,qq:'123456789'})).status).toBe(422);
    // Private SSE event recorded for Alice only
    const events=db.prepare("SELECT owner_id,kind FROM sync_events WHERE kind='account.changed'").all() as any[];
    expect(events).toEqual([{owner_id:alice.boot.user.id,kind:'account.changed'}]);
    // Bootstrap exposes bound QQ & same-origin avatar proxy returns image
    const boot=await (await call('/bootstrap','GET',undefined,alice.cookie)).json() as any;
    expect(BootstrapSchema.safeParse(boot).success).toBe(true);
    expect(boot.user).toMatchObject({username:'alice_qq',qq:'123456789'});
    expect(boot.user.qqAvatarUrl).toMatch(/^\/api\/me\/qq-avatar\?v=\d+$/);
    const avatarRes=await call('/me/qq-avatar','GET',undefined,alice.cookie);
    expect(avatarRes.status).toBe(200);
    expect(avatarRes.headers.get('content-type')).toBe('image/png');
    // Bot lookup resolves bound QQ
    const lookupRes=await bot('/admin/qq-bindings/123456789');
    expect(lookupRes.status).toBe(200);
    expect(await lookupRes.json()).toMatchObject({username:'alice_qq',qq:'123456789'});
    // Another account cannot hijack an already-bound QQ (409)
    const bobCode=(await (await call('/me/qq-bind-code','POST',{},bob.cookie)).json() as any).code as string;
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'bob_qq',code:bobCode,qq:'123456789'})).status).toBe(409);
    // Expired token is rejected
    db.prepare('UPDATE qq_bind_tokens SET expires_at=0 WHERE user_id=?').run(bob.boot.user.id);
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'bob_qq',code:bobCode,qq:'987654321'})).status).toBe(422);
    // Self-service unbind removes binding and restores 404 on avatar & lookup
    expect((await call('/me/qq-binding','DELETE',{},alice.cookie)).status).toBe(200);
    expect((await call('/me/qq-avatar','GET',undefined,alice.cookie)).status).toBe(404);
    expect((await bot('/admin/qq-bindings/123456789')).status).toBe(404);
  });
  it('draws daily bot group cards, enforces quotas, preserves web packs, and pushes save.changed via event-driven SSE',async()=>{
    const {call,login,db,app,service,hub}=await fixture();
    const adminUser=await login('draw_admin'),player=await login('draw_player');
    db.prepare("INSERT INTO user_roles VALUES (?,'admin')").run(adminUser.boot.user.id);
    const botToken=(await (await call('/admin/tokens','POST',{label:'astrbot-draw',expiresInDays:7},adminUser.cookie)).json() as any).token as string;
    const bot=(path:string,method='GET',body?:any)=>app.request(`http://localhost:8787/api${path}`,{
      method,headers:{authorization:`Bearer ${botToken}`,'content-type':'application/json'},
      ...(body===undefined?{}:{body:JSON.stringify(body)}),
    });
    // Ordinary user cannot call bot draw endpoint; unbound QQ returns 404
    expect((await call('/admin/bot/draw-group','POST',{qq:'22334455',count:1,dailyLimit:3},player.cookie)).status).toBe(403);
    expect((await bot('/admin/bot/draw-group','POST',{qq:'22334455',count:1,dailyLimit:3})).status).toBe(404);
    // Bind player's QQ via single-use credential
    const code=(await (await call('/me/qq-bind-code','POST',{},player.cookie)).json() as any).code as string;
    expect((await bot('/admin/qq-bindings/verify','POST',{username:'draw_player',code,qq:'22334455'})).status).toBe(200);
    // Seed an existing web save with group packs to confirm bot draws never consume web pack stock
    expect((await call('/save','PUT',{timeline:player.boot.timeline,generation:null,expectedRevision:0,schemaVersion:1,mutationId:randomUUID(),
      payload:{keys:[],favorites:[],draws:5,packs:{'base:1':4,'group:1':2}}},player.cookie)).status).toBe(200);
    // Empty pool returns structured empty_pool without consuming quota
    const empty=await (await bot('/admin/bot/draw-group','POST',{qq:'22334455',count:1,dailyLimit:3})).json() as any;
    expect(empty).toMatchObject({status:'empty_pool',usedToday:0,remaining:3,poolSize:0,drawn:[]});
    // Publish a group card into the shared pool
    const changes:any=patch(source());delete changes.answers;
    let own:any=await (await call('/me/group-card/draft','PATCH',{timeline:adminUser.boot.timeline,expectedDraftRevision:0,baseMemberRevision:0,patch:changes},adminUser.cookie)).json();
    own=await (await call('/me/group-card/publish','POST',{timeline:adminUser.boot.timeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:0,mutationId:randomUUID()},adminUser.cookie)).json();
    // Subscribe player SSE before bot draw to prove instant event-driven save.changed push
    const sub=hub.subscribe(player.boot.user.id,service.cursor());
    const single=await (await bot('/admin/bot/draw-group','POST',{qq:'22334455',count:1,dailyLimit:3})).json() as any;
    expect(single).toMatchObject({status:'ok',username:'draw_player',usedToday:1,remaining:2,poolSize:1});
    expect(single.drawn).toHaveLength(1);
    expect(single.drawn[0].isNew).toBe(true);
    expect(single.drawn[0].tagsResolved.length).toBeGreaterThan(0);
    await new Promise(r=>queueMicrotask(()=>r(undefined)));
    expect(sub.client.queue.some(e=>e.kind==='save.changed'&&e.owner_id===player.boot.user.id)).toBe(true);
    sub.close();
    // Verify newly collected card synced into player's web binder without touching web pack stock or draws
    const updatedSave=service.save(player.boot.user.id)!.payload!;
    expect(updatedSave.keys).toContain(`${own.card.id}:240`);
    expect(updatedSave.packs['group:1']).toBe(2);
    expect(updatedSave.draws).toBe(5);
    // Exceeding remaining daily quota (2 left, ask for 3) does not consume quota
    const exceeded=await (await bot('/admin/bot/draw-group','POST',{qq:'22334455',count:3,dailyLimit:3})).json() as any;
    expect(exceeded).toMatchObject({status:'quota_exceeded',usedToday:1,remaining:2,drawn:[]});
    // drawAll draws the remaining 2 cards
    const rest=await (await bot('/admin/bot/draw-group','POST',{qq:'22334455',count:3,dailyLimit:3,drawAll:true})).json() as any;
    expect(rest).toMatchObject({status:'ok',usedToday:3,remaining:0});
    expect(rest.drawn).toHaveLength(2);
    expect(rest.drawn.every((d:any)=>d.isNew===false)).toBe(true);
    // Further draws return quota_exhausted
    const exhausted=await (await bot('/admin/bot/draw-group','POST',{qq:'22334455',count:1,dailyLimit:3})).json() as any;
    expect(exhausted).toMatchObject({status:'quota_exhausted',usedToday:3,remaining:0,drawn:[]});
  });
  it('ranks all registered non-guest accounts by level and progress while protecting guest and QQ privacy boundaries',async()=>{
    const {call,login,db,app}=await fixture();
    // Unauthenticated guests cannot read leaderboard or leaderboard avatars
    expect((await call('/leaderboard')).status).toBe(401);
    expect((await call('/leaderboard/avatar/rank_one')).status).toBe(401);

    const u1=await login('rank_one'),u2=await login('rank_two'),u3=await login('rank_three'),u4=await login('rank_four');
    db.prepare("INSERT INTO user_roles VALUES (?,'admin')").run(u1.boot.user.id);
    // Save different levels & charge values (u4 intentionally has no save yet -> defaults to level 1, charge 0)
    const putSave=(u:any,payload:any)=>call('/save','PUT',{
      timeline:u.boot.timeline,generation:null,expectedRevision:0,schemaVersion:1,mutationId:randomUUID(),payload,
    },u.cookie);
    expect((await putSave(u1,{keys:['1:120','2:240','3:300'],draws:45,level:{lv:7,charge:4},tierCounts:[1,1,0,0,1],trophy:{seen:{open:1,ur:1},n:{hotMax:6,dryMax:3},kinds:['base','gold']}})).status).toBe(200);
    expect((await putSave(u2,{keys:['1:120','2:240'],draws:30,level:{lv:7,charge:8},tierCounts:[1,0,0,1,0],trophy:{seen:{open:1,ssr:1},n:{hotMax:4,dryMax:2},kinds:['base']}})).status).toBe(200);
    expect((await putSave(u3,{keys:['1:120'],draws:18,level:{lv:4,charge:2},tierCounts:[0,0,0,0,0]})).status).toBe(200);

    // Bind QQ for u2 via bot credential so avatar proxy can be verified without exposing raw QQ
    const botToken=(await (await call('/admin/tokens','POST',{label:'lb-bot',expiresInDays:7},u1.cookie)).json() as any).token as string;
    const bindCode=(await (await call('/me/qq-bind-code','POST',{},u2.cookie)).json() as any).code as string;
    const verifyRes=await app.request('http://localhost:8787/api/admin/qq-bindings/verify',{
      method:'POST',headers:{authorization:`Bearer ${botToken}`,'content-type':'application/json'},
      body:JSON.stringify({username:'rank_two',code:bindCode,qq:'55667788'}),
    });
    expect(verifyRes.status).toBe(200);

    // Authenticated user fetches leaderboard
    const res=await call('/leaderboard','GET',undefined,u3.cookie);
    expect(res.status).toBe(200);
    const body=await res.json() as any;
    expect(LeaderboardSchema.safeParse(body).success).toBe(true);
    expect(body.totalUsers).toBe(4);
    expect(body.totalUr).toBe(1);
    expect(body.maxLevel).toBe(7);
    expect(body.selfRank).toBe(3);
    expect(body.items.map((x:any)=>[x.rank,x.username,x.level,x.charge,x.cardsCount,x.draws,x.urCount,x.ssrCount,x.tierCountsExact,x.isSelf])).toEqual([
      [1,'rank_two',7,8,2,30,0,1,true,false],
      [2,'rank_one',7,4,3,45,1,0,true,false],
      [3,'rank_three',4,2,1,18,0,0,false,true],
      [4,'rank_four',1,0,0,0,0,0,true,false],
    ]);
    expect(body.items[1]).toMatchObject({tierCounts:[1,1,0,0,1],trophiesCount:2,packKindsCount:2,hotMax:6,dryMax:3});
    expect(body.items[0].odds).toHaveLength(5);
    expect(body.items[0].odds[4]).toBeGreaterThan(body.items[3].odds[4]);
    // Raw QQ number is never leaked in leaderboard JSON; bound user gets same-origin avatar proxy
    expect(JSON.stringify(body)).not.toContain('55667788');
    expect(body.items[0].avatarUrl).toMatch(/^\/api\/leaderboard\/avatar\/rank_two\?v=\d+$/);
    expect(body.items[1].avatarUrl).toBeNull();

    const avatarOk=await call('/leaderboard/avatar/rank_two','GET',undefined,u3.cookie);
    expect(avatarOk.status).toBe(200);
    expect(avatarOk.headers.get('content-type')).toBe('image/png');
    expect((await call('/leaderboard/avatar/rank_one','GET',undefined,u3.cookie)).status).toBe(404);
  });
  it('converts existing stored birthdays in group_members and group_cards to zodiac signs idempotently without changing scores or tiers',async()=>{
    const {call,login,db,service}=await fixture();
    const u1=await login('zodiac_u1'),u2=await login('zodiac_u2');
    const publishUser=async(u:any,name:string,birthday:string)=>{
      const base=source();
      const draftPatch:any=patch({...base,name,birthday});
      delete draftPatch.answers;
      const dRes=await call('/me/group-card/draft','PATCH',{timeline:u.boot.timeline,expectedDraftRevision:0,baseMemberRevision:0,patch:draftPatch},u.cookie);
      expect(dRes.status).toBe(200);
      const own=await dRes.json() as any;
      const pRes=await call('/me/group-card/publish','POST',{timeline:u.boot.timeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:own.memberRevision,mutationId:randomUUID()},u.cookie);
      expect(pRes.status).toBe(200);
      return await pRes.json() as any;
    };
    await publishUser(u1,'阿牛','05月20日');
    await publishUser(u2,'阿密','保密');
    const poolBefore=service.pool();
    const card1Before=poolBefore.cards.find((c:any)=>c.name==='阿牛');
    const card2Before=poolBefore.cards.find((c:any)=>c.name==='阿密');
    expect(card1Before.birthday).toBe('金牛座');
    expect(card2Before.birthday).toBe('保密');

    // Simulate legacy database rows storing raw date strings prior to zodiac rollout
    const legacyRow=db.prepare('SELECT id,uid,source,draft FROM group_members WHERE owner_id=?').get(u1.boot.user.id) as any;
    const src=JSON.parse(legacyRow.source); src.birthday='1999-12-25';
    const drf=JSON.parse(legacyRow.draft); drf.birthday='12月25日';
    db.prepare('UPDATE group_members SET source=?, draft=? WHERE id=?').run(JSON.stringify(src),JSON.stringify(drf),legacyRow.id);
    const legacyCardRow=db.prepare('SELECT card FROM group_cards WHERE uid=?').get(legacyRow.uid) as any;
    const legacyCard=JSON.parse(legacyCardRow.card); legacyCard.birthday='1999-12-25';
    db.prepare('UPDATE group_cards SET card=? WHERE uid=?').run(JSON.stringify(legacyCard),legacyRow.uid);

    const mig1=service.migrateBirthdaysToZodiac();
    expect(mig1.updatedMembers).toBe(1);
    expect(mig1.poolRebuilt).toBe(true);

    const afterRow=db.prepare('SELECT source,draft FROM group_members WHERE id=?').get(legacyRow.id) as any;
    expect(JSON.parse(afterRow.source).birthday).toBe('摩羯座');
    expect(JSON.parse(afterRow.draft).birthday).toBe('摩羯座');
    const poolAfter=service.pool();
    const card1After=poolAfter.cards.find((c:any)=>c.name==='阿牛');
    expect(card1After.birthday).toBe('摩羯座');
    expect(card1After.score).toBe(card1Before.score);
    expect(card1After.tier).toBe(card1Before.tier);
    expect(poolAfter.cards.find((c:any)=>c.name==='阿密').birthday).toBe('保密');

    // Second run is a strict no-op (does not bump pool_revision)
    const mig2=service.migrateBirthdaysToZodiac();
    expect(mig2.updatedMembers).toBe(0);
    expect(mig2.poolRebuilt).toBe(false);
    expect(mig2.poolRevision).toBe(mig1.poolRevision);
  });
  it('omits unchanged save payload on conditional /api/bootstrap and returns full payload on revision mismatch',async()=>{
    const {call,login}=await fixture(),u=await login('cond_boot');
    const saveRes=await call('/save','PUT',{
      timeline:u.boot.timeline,generation:null,expectedRevision:0,schemaVersion:1,mutationId:randomUUID(),
      payload:{keys:['1000001:120'],draws:1,packs:{'base:1':9}},
    },u.cookie);
    expect(saveRes.status).toBe(200);
    const saved=await saveRes.json() as any;

    const fullBoot=await (await call('/bootstrap','GET',undefined,u.cookie)).json() as any;
    expect(BootstrapSchema.safeParse(fullBoot).success).toBe(true);
    expect(fullBoot.save.payload.keys).toEqual(['1000001:120']);
    expect(fullBoot.save.unchanged).toBeUndefined();

    const hitBoot=await (await call(
      `/bootstrap?knownTimeline=${encodeURIComponent(u.boot.timeline)}&knownGeneration=${encodeURIComponent(saved.generation)}&knownRevision=${saved.revision}`,
      'GET',undefined,u.cookie,
    )).json() as any;
    expect(BootstrapSchema.safeParse(hitBoot).success).toBe(true);
    expect(hitBoot.save).toEqual({
      generation:saved.generation,revision:saved.revision,schemaVersion:1,payload:null,unchanged:true,
    });

    const staleBoot=await (await call(
      `/bootstrap?knownTimeline=${encodeURIComponent(u.boot.timeline)}&knownGeneration=${encodeURIComponent(saved.generation)}&knownRevision=0`,
      'GET',undefined,u.cookie,
    )).json() as any;
    expect(staleBoot.save.payload.keys).toEqual(['1000001:120']);
    expect(staleBoot.save.unchanged).toBeUndefined();
  });
});
