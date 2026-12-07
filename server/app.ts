// Source: docs/decisions/0006-self-hosted-sqlite-and-revisioned-sync.md
import { OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { compress } from 'hono/compress';
import { streamSSE } from 'hono/streaming';
import { getCookie, setCookie } from 'hono/cookie';
import { HTTPException } from 'hono/http-exception';
import { betterAuth } from 'better-auth';
import { hashPassword } from 'better-auth/crypto';
import type Database from 'better-sqlite3';
import { DomainError } from './db';
import { Service } from './service';
import { computeGroupCardsPure } from '../src/core/group-psychometrics';
import { groupScoringDeps } from '../src/core/group-scoring';
import { EventHub } from './events';
import { DataError } from '../src/core/cloud-contract';
import { createHmac, randomBytes } from 'node:crypto';
import { Identity } from './identity';
import { createCaptcha } from './captcha';
import { PASSWORD_MIN, PASSWORD_MAX } from '../src/core/account-contract';
import { routes } from './api-schema';

export interface ServerOptions {
  db: Database.Database; origin: string; secret: string;
  captcha?: typeof createCaptcha;
  fetchQqAvatar?: (qq: string) => Promise<{ body: Uint8Array; contentType: string }>;
}
async function defaultFetchQqAvatar(qq: string): Promise<{ body: Uint8Array; contentType: string }> {
  const response = await fetch(`https://q1.qlogo.cn/g?b=qq&nk=${encodeURIComponent(qq)}&s=100`, {
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new DomainError(503, '暂时无法获取 QQ 头像');
  const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
  if (!contentType.startsWith('image/')) throw new DomainError(503, '头像格式无效');
  const body = new Uint8Array(await response.arrayBuffer());
  if (!body.byteLength || body.byteLength > 512 * 1024) throw new DomainError(503, '头像体积异常');
  return { body, contentType };
}
export function createApplication(options: ServerOptions) {
  const { db, origin, secret } = options;
  const auth = betterAuth({
    database: db, baseURL: origin, secret, trustedOrigins: [origin],
    session: { cookieCache: { enabled: false } },
    // IP tracking disables Better Auth's limiter; the boundary applies durable account/global budgets.
    rateLimit: { enabled: false },
    advanced: { useSecureCookies: new URL(origin).protocol === 'https:',ipAddress:{disableIpTracking:true} },
    emailAndPassword:{enabled:true,disableSignUp:true,requireEmailVerification:false,minPasswordLength:PASSWORD_MIN,maxPasswordLength:PASSWORD_MAX},
    logger: { disabled: true },
  });
  let hub!: EventHub;
  const service = new Service(db, () => hub?.notify());
  const identity = new Identity(db,secret);
  hub = new EventHub(db,()=>service.state().timeline);
  const app = new OpenAPIHono({defaultHook:(result,c)=>{
    if(!result.success)return c.json({error:result.error.issues[0]?.message||'请求内容无效'},422);
  }});
  app.openAPIRegistry.registerComponent('securitySchemes','SessionCookie',{type:'apiKey',in:'cookie',name:'better-auth.session_token',
    description:'HttpOnly session cookie. HTTPS uses the __Secure- prefix. Mutations also require the exact same Origin.'});
  app.openAPIRegistry.registerComponent('securitySchemes','AdminBearer',{type:'http',scheme:'bearer',
    description:'Administrator API credential, limited to invitation management, QQ binding verification/lookup, and bot daily group-card draws; current role, expiry, and revocation are checked on every request.'});
  app.openAPIRegistry.registerComponent('securitySchemes','CaptchaBinding',{type:'apiKey',in:'cookie',name:'100bcards-captcha',
    description:'Short-lived HttpOnly browser binding issued with GET /api/auth/captcha; required to redeem that image challenge.'});
  const apiCompress = compress();
  app.use('/api/*', async (c, next) => {
    if (c.req.path === '/api/events' || c.req.path.endsWith('/image') || c.req.path.includes('/avatar')) {
      await next();
      return;
    }
    return apiCompress(c, next);
  });
  app.use('/api/*', async (c, next) => {
    c.header('Cache-Control', 'no-store');
    c.header('X-Content-Type-Options', 'nosniff');
    if (!['GET','HEAD'].includes(c.req.method)) {
      const requestOrigin=c.req.header('origin');
      const bearerAdmin=!requestOrigin&&!!c.req.header('authorization')&&/^\/api\/admin\/(?:invitations(?:\/\d+)?|qq-bindings\/verify|bot\/draw-group)$/.test(c.req.path);
      if ((!bearerAdmin&&requestOrigin!==origin) || !c.req.header('content-type')?.startsWith('application/json')) return c.json({ error: '请求来源或格式无效' }, 403);
    }
    await next();
  });
  app.use('/api/*', bodyLimit({ maxSize: 2_100_000, onError: c => c.json({ error: '数据过大，原有存档已保留' }, 413) }));
  const rate=(action:string,key:string,individual:number,global:number)=>{
    const digest=createHmac('sha256',secret).update(key).digest('hex');
    if(!service.authBudget(`${action}:global`,global)||!service.authBudget(`${action}:${digest}`,individual))throw new DomainError(429,'请求较多，请一分钟后再试');
  };
  let passwordWork=0;
  const passwordJob=async<T,>(work:()=>Promise<T>)=>{
    if(passwordWork>=2)throw new DomainError(503,'登录服务繁忙，请稍后重试');
    passwordWork++;try{return await work();}finally{passwordWork--;}
  };
  const authRequest=(req:Request,path:string,value:unknown)=>{
    const headers=new Headers(req.headers);headers.delete('content-length');
    return auth.handler(new Request(`${origin}/api/auth${path}`,{method:'POST',headers,body:JSON.stringify(value)}));
  };
  app.openapi(routes.captcha,c=>{
    let binding=getCookie(c,'100bcards-captcha');
    if(!binding||!/^[a-f0-9]{64}$/.test(binding)){
      binding=randomBytes(32).toString('hex');
      setCookie(c,'100bcards-captcha',binding,{httpOnly:true,secure:new URL(origin).protocol==='https:',sameSite:'Strict',path:'/api/auth',maxAge:600});
    }
    rate('captcha',binding,10,120);
    const image=(options.captcha??createCaptcha)();
    return c.json(identity.captcha(binding,image.answer,image.image),200);
  });
  app.openapi(routes.captchaImage,c=>c.body(new Uint8Array(identity.captchaImage(c.req.valid('param').id)),200,{'Content-Type':'image/png'}));
  app.openapi(routes.register,async c=>{
    const value=c.req.valid('json'),username=identity.username(value.username);
    rate('register',username,5,60);
    return passwordJob(async()=>{
      identity.consumeCaptcha(value.captchaId,getCookie(c,'100bcards-captcha')??'',value.captchaAnswer);
      if(!identity.availableInvite(value.invitation))throw new DomainError(422,'邀请码无效、已使用或已过期');
      const hash=await hashPassword(value.password);
      return c.json(identity.register(username,hash,value.invitation),201);
    });
  });
  app.openapi(routes.login,async c=>{
    const value=c.req.valid('json'),username=identity.username(value.username);
    rate('login',username,10,120);
    return passwordJob(async()=>{
      const response=await authRequest(c.req.raw,'/sign-in/email',{email:identity.loginEmail(username),password:value.password});
      if(!response.ok)throw new DomainError(response.status>=500?503:400,'账号或密码不正确');
      for(const cookie of response.headers.getSetCookie())c.header('Set-Cookie',cookie,{append:true});
      return c.json({ok:true as const},200);
    });
  });
  app.openapi(routes.logout,async c=>{
    const response=await authRequest(c.req.raw,'/sign-out',{});
    if(!response.ok)throw new DomainError(401,'请重新登录');
    for(const cookie of response.headers.getSetCookie())c.header('Set-Cookie',cookie,{append:true});
    return c.json({ok:true as const},200);
  });
  // No raw Better Auth endpoint is exposed; signup must pass invitation and CAPTCHA checks.
  app.all('/api/auth/*',c=>c.json({error:'接口不存在'},404));
  const session = (req: Request) => auth.api.getSession({ headers: req.headers });
  const budgets=new Map<string,{at:number;count:number}>();
  const owner = async (req: Request) => {
    const current = await session(req);
    if (!current||!identity.user(current.user.id)) throw new DomainError(401, '请先登录，未同步修改仍保留在本机');
    if(!['GET','HEAD'].includes(req.method)){
      const now=Date.now();
      if(budgets.size>1000)for(const [id,b] of budgets)if(now-b.at>60_000)budgets.delete(id);
      let budget=budgets.get(current.user.id);
      if(!budget||now-budget.at>=60_000){budget={at:now,count:0};budgets.set(current.user.id,budget);}
      if(++budget.count>120)throw new DomainError(429,'修改频率较快，草稿已保留，请稍后再试');
    }
    return current.user.id;
  };
  const administrator=async(req:Request,allowBearer=false)=>{
    const token=req.headers.get('authorization');
    if(token){
      if(!allowBearer||!/^Bearer \S+$/.test(token))throw new DomainError(403,'此凭证没有操作权限');
      const actor=identity.bearer(token.slice(7));if(!actor)throw new DomainError(401,'管理员凭证已失效');
      return actor;
    }
    const actor=await owner(req);if(!identity.isAdmin(actor))throw new DomainError(403,'需要管理员权限');
    return actor;
  };
  app.openapi(routes.bootstrap, async c => {
    const current = await session(c.req.raw);
    const q = c.req.valid('query');
    return c.json(db.transaction(() => {
      const state = service.state();
      return { timeline: state.timeline, poolRevision: state.pool_revision, cursor: service.cursor(),
        user: current ? identity.user(current.user.id) : null,
        admin: current ? identity.isAdmin(current.user.id) : false,
        save: current ? service.saveConditional(current.user.id, { timeline: q.knownTimeline, generation: q.knownGeneration, revision: q.knownRevision }, state.timeline) : null };
    })(),200);
  });
  app.openapi(routes.pool, c => {
    const pool = service.pool(), etag = `"${pool.timeline}:${pool.revision}"`;
    c.header('ETag', etag); c.header('Cache-Control', 'no-cache');
    return c.req.header('if-none-match') === etag ? c.body(null, 304) : c.json(pool,200);
  });
  app.openapi(routes.saveRead, async c => c.json(service.save(await owner(c.req.raw)),200));
  app.openapi(routes.saveWrite, async c => c.json(service.writeSave(await owner(c.req.raw), c.req.valid('json')),200));
  app.openapi(routes.saveReset, async c => c.json(service.writeSave(await owner(c.req.raw), c.req.valid('json'), true),200));
  app.openapi(routes.ownRead, async c => c.json(service.own(await owner(c.req.raw)),200));
  app.openapi(routes.draftWrite, async c => c.json(service.draft(await owner(c.req.raw), c.req.valid('json')),200));
  app.openapi(routes.draftDiscard, async c => c.json(service.draft(await owner(c.req.raw), c.req.valid('json'), true),200));
  app.openapi(routes.preview, async c => c.json(service.preview(await owner(c.req.raw), c.req.valid('json')),200));
  app.openapi(routes.publish, async c => c.json(service.publish(await owner(c.req.raw), c.req.valid('json')),200));
  app.openapi(routes.withdraw, async c => c.json(service.publish(await owner(c.req.raw), c.req.valid('json'), true),200));
  app.openapi(routes.accountDelete, async c => {
    const current=await session(c.req.raw);
    if(!current)throw new DomainError(401,'请先登录');
    if(Date.now()-new Date(current.session.createdAt).getTime()>300_000)throw new DomainError(403,'删除账号前请退出并重新登录');
    const value=c.req.valid('json');service.assertTimeline(value.timeline);
    if(value.confirmation!=='DELETE')throw new DomainError(422,'请明确确认删除账号');
    const member=service.member(current.user.id),poolRevision=service.state().pool_revision;
    const projections=computeGroupCardsPure(service.roster().filter(r=>r.uid!==member?.uid),groupScoringDeps);
    db.transaction(()=>{
      if(service.state().pool_revision!==poolRevision)throw new DomainError(409,'卡池已更新，请重新确认');
      if(member){
        db.prepare('UPDATE group_members SET published=0,source=NULL,draft=?,deterministic=?,member_revision=member_revision+1 WHERE uid=?').run(JSON.stringify({}),JSON.stringify({}),member.uid);
      }
      db.prepare('DELETE FROM user WHERE id=?').run(current.user.id);
      if(member)service.rebuildPool(projections);
    }).immediate();
    return c.json({ok:true as const},200);
  });
  app.openapi(routes.qqBindCodeCreate,async c=>{
    const userId=await owner(c.req.raw);
    rate('qq-bind-code',userId,10,120);
    return c.json(identity.issueQqBindCode(userId),201);
  });
  app.openapi(routes.qqUnbind,async c=>{
    const userId=await owner(c.req.raw);
    const result=identity.unbindQq(userId);
    if(result.changed)service.event(userId,'account.changed',Date.now());
    return c.json({ok:true as const},200);
  });
  const avatarCache = new Map<string, { body: Uint8Array; contentType: string; expiresAt: number }>();
  const fetchCachedQqAvatar = async (qq: string) => {
    const now = Date.now();
    const hit = avatarCache.get(qq);
    if (hit && hit.expiresAt > now) return hit;
    const fresh = await (options.fetchQqAvatar ?? defaultFetchQqAvatar)(qq);
    if (avatarCache.size >= 200) {
      for (const [k, v] of avatarCache) if (v.expiresAt <= now) avatarCache.delete(k);
      if (avatarCache.size >= 200) avatarCache.clear();
    }
    const entry = { ...fresh, expiresAt: now + 10 * 60_000 };
    avatarCache.set(qq, entry);
    return entry;
  };
  app.openapi(routes.qqAvatar,async c=>{
    const userId=await owner(c.req.raw);
    const profile=identity.user(userId);
    if(!profile?.qq)throw new DomainError(404,'当前账号尚未绑定 QQ');
    const avatar=await fetchCachedQqAvatar(profile.qq);
    c.header('Cache-Control','private, max-age=300');
    return c.body(avatar.body as any,200,{'Content-Type':avatar.contentType});
  });
  app.openapi(routes.leaderboard,async c=>{
    const userId=await owner(c.req.raw);
    return c.json(service.leaderboard(userId),200);
  });
  app.openapi(routes.leaderboardAvatar,async c=>{
    await owner(c.req.raw);
    const qq=service.lookupLeaderboardAvatarQq(c.req.valid('param').username);
    if(!qq)throw new DomainError(404,'该用户暂未绑定头像');
    const avatar=await fetchCachedQqAvatar(qq);
    c.header('Cache-Control','private, max-age=300');
    return c.body(avatar.body as any,200,{'Content-Type':avatar.contentType});
  });
  app.openapi(routes.qqBindVerify,async c=>{
    const actor=await administrator(c.req.raw,true),value=c.req.valid('json');
    rate('qq-bind-verify',`${actor}:${value.username.toLowerCase()}`,15,200);
    const bound=identity.verifyQqBinding(actor,value.username,value.code,value.qq);
    service.event(bound.userId,'account.changed',bound.boundAt);
    return c.json({ok:true as const,username:bound.username,qq:bound.qq,boundAt:bound.boundAt},200);
  });
  app.openapi(routes.qqBindLookup,async c=>{
    await administrator(c.req.raw,true);
    const found=identity.lookupQqBinding(c.req.valid('param').qq);
    return c.json({username:found.username,qq:found.qq,boundAt:found.boundAt},200);
  });
  app.openapi(routes.botDrawGroup,async c=>{
    const actor=await administrator(c.req.raw,true),value=c.req.valid('json');
    rate('bot-draw',`${actor}:${value.qq}`,30,300);
    const bound=identity.lookupQqBinding(value.qq);
    return c.json(service.drawBotGroupCards(bound.userId,bound.username,value.count,value.dailyLimit,!!value.drawAll),200);
  });
  app.openapi(routes.inviteList,async c=>{
    await administrator(c.req.raw,true);return c.json(identity.listInvites(c.req.valid('query').before),200);
  });
  app.openapi(routes.inviteIssue,async c=>{
    const actor=await administrator(c.req.raw,true),value=c.req.valid('json');
    rate('admin-invites',actor,10,100);
    return c.json(identity.issueInvites(actor,value.count,value.expiresInDays),201);
  });
  app.openapi(routes.inviteRevoke,async c=>c.json(identity.revokeInvite(await administrator(c.req.raw,true),c.req.valid('param').id),200));
  app.openapi(routes.tokenList,async c=>c.json({items:identity.listTokens(await administrator(c.req.raw))},200));
  app.openapi(routes.tokenIssue,async c=>{
    const actor=await administrator(c.req.raw),value=c.req.valid('json');
    return c.json(identity.issueToken(actor,value.label,value.expiresInDays),201);
  });
  app.openapi(routes.tokenRevoke,async c=>c.json(identity.revokeToken(await administrator(c.req.raw),c.req.valid('param').id),200));
  const connections = new Map<string, number>();
  app.openapi(routes.events, async c => {
    const current = await session(c.req.raw);
    const key = current?.user.id ?? 'guest';
    if ((connections.get(key) ?? 0) >= (current ? 5 : 100)) return c.json({ error: '连接过多' }, 429);
    const cursor = c.req.header('last-event-id') || c.req.query('since') || '';
    const timeline=service.state().timeline;
    const subscription=hub.subscribe(current?.user.id??null,cursor);
    let seq=Number(cursor.slice(cursor.lastIndexOf(':')+1));
    c.header('X-Accel-Buffering', 'no');
    connections.set(key, (connections.get(key) ?? 0) + 1);
    return streamSSE(c, async stream => {
      const write=async(event:any)=>{
        let timer:ReturnType<typeof setTimeout>|undefined;
        try{await Promise.race([stream.writeSSE(event),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Slow event stream')),10_000);})]);}
        finally{clearTimeout(timer);}
      };
      try {
        let heartbeat = 0;
        stream.onAbort(() => subscription.close());
        while (!stream.aborted) {
          if(subscription.client.reset){await write({event:'resync',data:'{}'});break;}
          const rows=subscription.client.queue.splice(0);
          if (current && (Date.now()-heartbeat>15_000||rows.some(r=>r.owner_id)) && !(await session(c.req.raw))) { await write({ event: 'auth.expired', data: '{}' }); break; }
          for (const row of rows) {
            seq = row.seq;
            if (row.owner_id !== null && row.owner_id !== current?.user.id) continue;
            await write({ id: `${timeline}:${seq}`, event: row.kind, data: JSON.stringify({ revision: row.revision }) });
          }
          const now=Date.now();
          if (now - heartbeat >= 15_000) {
            await write({ id: `${timeline}:${seq}`, event: 'heartbeat', data: '{}' }); heartbeat = now;
          }
          const waitMs = Math.max(250, 15_000 - (Date.now() - heartbeat));
          await hub.wait(subscription.client, waitMs);
        }
      } finally { subscription.close();connections.set(key, Math.max(0, (connections.get(key) ?? 1) - 1)); }
    }, () => {});
  });
  app.onError((err, c) => {
    if (err instanceof DomainError) return c.json({ error: err.message }, err.status as any);
    if ((err as any).code?.startsWith('SQLITE_BUSY')) return c.json({ error: '服务繁忙，修改仍保留，请稍后重试' }, 503);
    if (err instanceof DataError) return c.json({ error: err.message }, 422);
    if(err instanceof HTTPException&&err.status===400)return c.json({error:'请求 JSON 格式无效'},422);
    return c.json({ error: '服务暂时不可用，原有数据已保留' }, 500);
  });
  const openapi=()=>app.getOpenAPI31Document({openapi:'3.1.0',info:{title:'100bcards API',version:'1.0.0',
    description:'Invitation-only accounts, revisioned local-first saves, automatic group cards, and scoped invitation administration.'},servers:[{url:'/'}]});
  app.openapi(routes.schema,c=>{const document=openapi();return c.json({...document,paths:document.paths??{}},200);});
  app.all('/api/*', c => c.json({ error: '接口不存在' }, 404));
  return { app, auth, service, identity, hub, openapi, prune:()=>{service.prune();identity.prune();}, dispose:()=>hub.close() };
}
