import type Database from 'better-sqlite3';
import { createHash, createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { ACCOUNT_PATTERN, INVITE_BATCH_MAX, QQ_BIND_TTL_MS, QQ_PATTERN, normalizeAccount, normalizeQq } from '../src/core/account-contract';
import { DomainError } from './db';

const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const DAY=86400_000,INVITE_ALPHABET='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export class Identity {
  constructor(readonly db:Database.Database,private secret:string){}
  private audit(actor:string,action:string,target:string){
    this.db.prepare('INSERT INTO admin_actions(actor_id,action,target_id,created_at) VALUES (?,?,?,?)').run(actor,action,target,Date.now());
  }
  username(value:string) {
    const username=normalizeAccount(value);
    if(!new RegExp(`^${ACCOUNT_PATTERN}$`).test(username))throw new DomainError(422,'账号需为 3–32 位字母、数字或下划线');
    return username;
  }
  qq(value:string) {
    const qq=normalizeQq(value);
    if(!new RegExp(`^${QQ_PATTERN}$`).test(qq))throw new DomainError(422,'QQ 号需为 5–12 位有效数字');
    return qq;
  }
  user(id:string) {
    const row=this.db.prepare(`SELECT a.username,u.name,u.id,b.qq,b.bound_at AS boundAt
      FROM user_accounts a JOIN user u ON u.id=a.user_id LEFT JOIN user_qq_bindings b ON b.user_id=u.id WHERE u.id=?`).get(id) as any;
    return row?{id:row.id,username:row.username,name:row.name,qq:row.qq??null,qqBoundAt:row.boundAt??null,
      qqAvatarUrl:row.qq?`/api/me/qq-avatar?v=${row.boundAt}`:null}:null;
  }
  loginEmail(username:string) {
    const row=this.db.prepare('SELECT u.email FROM user_accounts a JOIN user u ON u.id=a.user_id WHERE a.username=?').get(this.username(username)) as any;
    return row?.email??`${digest(normalizeAccount(username))}@accounts.invalid`;
  }
  isAdmin(owner:string) {return !!this.db.prepare("SELECT 1 FROM user_roles WHERE user_id=? AND role='admin'").get(owner);}
  private inviteHash(code:string){return digest(code.replace(/-/g,'').trim().toUpperCase());}
  availableInvite(code:string) {
    return this.db.prepare('SELECT id FROM invitations WHERE code_hash=? AND used_at IS NULL AND revoked_at IS NULL AND expires_at>?').get(this.inviteHash(code),Date.now()) as {id:number}|undefined;
  }
  register(username:string,passwordHash:string,invitation:string) {
    username=this.username(username);
    return this.db.transaction(()=>{
      const invite=this.availableInvite(invitation);if(!invite)throw new DomainError(422,'邀请码无效、已使用或已过期');
      if(this.db.prepare('SELECT 1 FROM user_accounts WHERE username=?').get(username))throw new DomainError(409,'这个账号已被使用');
      const id=randomUUID(),now=Date.now();
      this.db.prepare('INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES (?,?,?,1,?,?)').run(id,username,`${id}@accounts.invalid`,now,now);
      this.db.prepare('INSERT INTO user_accounts VALUES (?,?)').run(id,username);
      this.db.prepare('INSERT INTO account(id,accountId,providerId,userId,password,createdAt,updatedAt) VALUES (?,?,?,?,?,?,?)').run(randomUUID(),id,'credential',id,passwordHash,now,now);
      this.db.prepare('UPDATE invitations SET used_at=?,used_by=? WHERE id=?').run(now,id,invite.id);
      return {username};
    }).immediate();
  }
  issueInvites(actor:string|null,count:number,expiresInDays:number) {
    if(!Number.isInteger(count)||count<1||count>INVITE_BATCH_MAX||!Number.isInteger(expiresInDays)||expiresInDays<1||expiresInDays>30)throw new DomainError(422,'数量应为 1–100，期限应为 1–30 天');
    return this.db.transaction(()=>{
      const now=Date.now(),expiresAt=now+expiresInDays*DAY;
      const codes=Array.from({length:count},()=>{
        const raw=Array.from({length:20},()=>INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]).join(''),code=raw.match(/.{4}/g)!.join('-');
        this.db.prepare('INSERT INTO invitations(code_hash,code_hint,created_by,created_at,expires_at) VALUES (?,?,?,?,?)').run(this.inviteHash(code),`${raw.slice(0,4)}-••••-${raw.slice(-4)}`,actor,now,expiresAt);
        return code;
      });
      this.audit(actor??'operator','issue-invitations',String(count));
      return {codes,expiresAt};
    }).immediate();
  }
  listInvites(before?:number) {
    const rows=this.db.prepare(`SELECT id,code_hint AS hint,created_at AS createdAt,expires_at AS expiresAt,used_at AS usedAt,revoked_at AS revokedAt
      FROM invitations WHERE id<? ORDER BY id DESC LIMIT 101`).all(before??Number.MAX_SAFE_INTEGER) as any[];
    return {items:rows.slice(0,100),nextCursor:rows.length>100?rows[99].id:null};
  }
  revokeInvite(actor:string,id:number) {
    return this.db.transaction(()=>{
      if(!this.db.prepare('SELECT 1 FROM invitations WHERE id=?').get(id))throw new DomainError(404,'邀请码不存在');
      this.db.prepare('UPDATE invitations SET revoked_at=? WHERE id=? AND used_at IS NULL AND revoked_at IS NULL').run(Date.now(),id);
      this.audit(actor,'revoke-invitation',String(id));return {ok:true as const};
    }).immediate();
  }
  issueToken(owner:string,label:string,expiresInDays:number) {
    return this.db.transaction(()=>{
      const active=this.db.prepare('SELECT count(*) AS n FROM admin_tokens WHERE owner_id=? AND revoked_at IS NULL AND expires_at>?').get(owner,Date.now()) as any;
      if(active.n>=20)throw new DomainError(422,'请先撤销不用的 API 凭证');
      const id=randomUUID(),token=`100b_admin_${randomBytes(32).toString('base64url')}`,now=Date.now(),expiresAt=now+expiresInDays*DAY;
      this.db.prepare('INSERT INTO admin_tokens VALUES (?,?,?,?,?,?,?,NULL)').run(id,owner,digest(token),label,token.slice(0,17),now,expiresAt);
      this.audit(owner,'issue-admin-token',id);return {id,token,expiresAt};
    }).immediate();
  }
  bearer(token:string) {
    const row=this.db.prepare(`SELECT t.owner_id AS owner FROM admin_tokens t JOIN user_roles r ON r.user_id=t.owner_id
      WHERE t.token_hash=? AND t.revoked_at IS NULL AND t.expires_at>? AND r.role='admin'`).get(digest(token),Date.now()) as any;
    return row?.owner as string|undefined;
  }
  listTokens(owner:string) {
    return this.db.prepare('SELECT id,label,prefix,created_at AS createdAt,expires_at AS expiresAt,revoked_at AS revokedAt FROM admin_tokens WHERE owner_id=? ORDER BY created_at DESC LIMIT 100').all(owner) as any[];
  }
  revokeToken(owner:string,id:string) {
    return this.db.transaction(()=>{
      const result=this.db.prepare('UPDATE admin_tokens SET revoked_at=COALESCE(revoked_at,?) WHERE owner_id=? AND id=?').run(Date.now(),owner,id);
      if(!result.changes)throw new DomainError(404,'凭证不存在');
      this.audit(owner,'revoke-admin-token',id);return {ok:true as const};
    }).immediate();
  }
  captcha(binding:string,answer:string,image:Buffer) {
    const id=randomUUID(),expiresAt=Date.now()+120_000;
    this.db.prepare('INSERT INTO captcha_challenges VALUES (?,?,?,?,?)').run(id,this.captchaHash(answer),digest(binding),image,expiresAt);
    return {id,expiresAt,imageUrl:`/api/auth/captcha/${id}/image`};
  }
  captchaImage(id:string) {
    const row=this.db.prepare('SELECT image FROM captcha_challenges WHERE id=? AND expires_at>?').get(id,Date.now()) as any;
    if(!row)throw new DomainError(404,'图片验证码已过期');return row.image as Buffer;
  }
  private captchaHash(answer:string){return createHmac('sha256',this.secret).update(answer.trim().toUpperCase()).digest('hex');}
  consumeCaptcha(id:string,binding:string,answer:string) {
    const valid=this.db.transaction(()=>{
      const row=this.db.prepare('SELECT * FROM captcha_challenges WHERE id=? AND binding_hash=?').get(id,digest(binding)) as any;
      if(!row)return false;
      this.db.prepare('DELETE FROM captcha_challenges WHERE id=?').run(id);
      return row.expires_at>Date.now()&&timingSafeEqual(Buffer.from(row.answer_hash,'hex'),Buffer.from(this.captchaHash(answer),'hex'));
    }).immediate();
    if(!valid)throw new DomainError(422,'图片验证码不正确或已过期，请刷新后重试');
  }
  private bindCodeHash(code:string){
    const clean=code.replace(/[^A-Za-z0-9]/g,'').toUpperCase();
    return digest(clean.startsWith('QQ')?clean:`QQ${clean}`);
  }
  issueQqBindCode(userId:string) {
    return this.db.transaction(()=>{
      const now=Date.now(),expiresAt=now+QQ_BIND_TTL_MS;
      const raw=Array.from({length:8},()=>INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]).join('');
      const code=`QQ-${raw.slice(0,4)}-${raw.slice(4)}`;
      this.db.prepare('DELETE FROM qq_bind_tokens WHERE user_id=? AND used_at IS NULL').run(userId);
      this.db.prepare('INSERT INTO qq_bind_tokens(id,user_id,code_hash,code_hint,created_at,expires_at,used_at) VALUES (?,?,?,?,?,?,NULL)')
        .run(randomUUID(),userId,this.bindCodeHash(code),`QQ-${raw.slice(0,2)}••-••${raw.slice(-2)}`,now,expiresAt);
      return {code,expiresAt};
    }).immediate();
  }
  verifyQqBinding(actor:string,username:string,code:string,qq:string) {
    const normalizedUser=this.username(username),normalizedQq=this.qq(qq);
    return this.db.transaction(()=>{
      const now=Date.now();
      const account=this.db.prepare('SELECT user_id AS id,username FROM user_accounts WHERE username=?').get(normalizedUser) as {id:string;username:string}|undefined;
      if(!account)throw new DomainError(422,'绑定凭证无效、已过期或与账号不匹配');
      const token=this.db.prepare('SELECT id FROM qq_bind_tokens WHERE user_id=? AND code_hash=? AND used_at IS NULL AND expires_at>?')
        .get(account.id,this.bindCodeHash(code),now) as {id:string}|undefined;
      if(!token)throw new DomainError(422,'绑定凭证无效、已过期或与账号不匹配');
      const existing=this.db.prepare('SELECT user_id AS userId FROM user_qq_bindings WHERE qq=?').get(normalizedQq) as {userId:string}|undefined;
      if(existing&&existing.userId!==account.id)throw new DomainError(409,'该 QQ 号已绑定其他账号');
      this.db.prepare('UPDATE qq_bind_tokens SET used_at=? WHERE id=?').run(now,token.id);
      this.db.prepare(`INSERT INTO user_qq_bindings(user_id,qq,bound_at,bound_by) VALUES (?,?,?,?)
        ON CONFLICT(user_id) DO UPDATE SET qq=excluded.qq,bound_at=excluded.bound_at,bound_by=excluded.bound_by`)
        .run(account.id,normalizedQq,now,actor);
      this.audit(actor,'verify-qq-binding',`${account.id}:${normalizedQq}`);
      return {userId:account.id,username:account.username,qq:normalizedQq,boundAt:now};
    }).immediate();
  }
  unbindQq(userId:string) {
    return this.db.transaction(()=>{
      const result=this.db.prepare('DELETE FROM user_qq_bindings WHERE user_id=?').run(userId);
      this.db.prepare('DELETE FROM qq_bind_tokens WHERE user_id=? AND used_at IS NULL').run(userId);
      return {ok:true as const,changed:result.changes>0};
    }).immediate();
  }
  lookupQqBinding(qq:string) {
    const normalizedQq=this.qq(qq);
    const row=this.db.prepare(`SELECT a.user_id AS userId,a.username,b.qq,b.bound_at AS boundAt
      FROM user_qq_bindings b JOIN user_accounts a ON a.user_id=b.user_id WHERE b.qq=?`).get(normalizedQq) as {userId:string;username:string;qq:string;boundAt:number}|undefined;
    if(!row)throw new DomainError(404,'该 QQ 号尚未绑定账号');
    return row;
  }
  prune(){
    const now=Date.now();
    this.db.prepare('DELETE FROM captcha_challenges WHERE id IN (SELECT id FROM captcha_challenges WHERE expires_at<? LIMIT 1000)').run(now);
    this.db.prepare('DELETE FROM qq_bind_tokens WHERE id IN (SELECT id FROM qq_bind_tokens WHERE expires_at<? LIMIT 1000)').run(now);
  }
}
