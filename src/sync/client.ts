import { cleanSave, cleanSaveWithJson, emptyDraft, validateDraft, type Bootstrap, type GameSave, type GroupDraft, type OwnCard, type Pool, type SaveHead } from '../core/cloud-contract';
import type { operations } from './api-types';

export type ApiBody<K extends keyof operations> = operations[K] extends {requestBody:{content:{'application/json':infer T}}}?T:never;
export type ApiResult<K extends keyof operations> = operations[K] extends {responses:infer R}
  ?R[keyof R & (200|201)] extends {content:{'application/json':infer T}}?T:never:never;

export interface EnginePort {
  captureSave(): GameSave;
  setCatalog(pool: Pool): void;
  refreshGroup(): void;
  isBusy(): boolean;
}
interface LocalRecord {
  owner: string; seq: number; ackSeq: number; save: GameSave | null;
  timeline: string; revision: number; generation: string | null;
  own: OwnCard | null; draft: GroupDraft | null; draftDirty: boolean;
  ownTimeline?: string;
  pending?: { body: any; seq: number }; publishIntent?: string;
  publishRequest?: any;
}
export interface CloudView {
  enabled: boolean; ready: boolean; user: Bootstrap['user']; owner: string; status: string;
  message: string; own: OwnCard | null; draft: GroupDraft | null; draftConflict: boolean;
  conflict: SaveHead | null; remote: SaveHead | null; lastSync: number | null;
  editor: boolean; locked: boolean; admin: boolean;
  poolStale: boolean;
}
class ApiError extends Error { constructor(public status: number, message: string) { super(message); } }
const ACTIVE = '100bcards-active-owner-v1', GUEST = 'guest';
const enabled = import.meta.env.VITE_CLOUD_ENABLED === 'true';
const key = (owner: string) => `100bcards-owner:${owner}`;
const derivedKey = (owner: string) => `100bcards-derived:${owner}`;
const mirrorKey = (owner: string) => `100bcards-progress:${owner}`;
const fresh = (owner: string): LocalRecord => ({ owner, seq:0, ackSeq:0, save:null, timeline:'', revision:0, generation:null, own:null, draft:null, draftDirty:false });
const clone = <T,>(v: T): T => structuredClone(v);
function openLocal(): Promise<IDBDatabase> {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('100bcards-cloud-v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('records');
    request.onsuccess=()=>resolve(request.result); request.onerror=()=>reject(new Error('无法打开本地同步存储'));
  });
}
function localGet<T>(db: IDBDatabase, name: string): Promise<T | null> {
  return new Promise((resolve,reject)=>{const r=db.transaction('records').objectStore('records').get(name);r.onsuccess=()=>resolve(r.result??null);r.onerror=()=>reject(new Error('读取本地档案失败'));});
}
function localGetMany(db: IDBDatabase, names: string[]): Promise<any[]> {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('records'),store=tx.objectStore('records'),results=new Array(names.length).fill(null);
    names.forEach((n,i)=>{const r=store.get(n);r.onsuccess=()=>{results[i]=r.result??null;};});
    tx.oncomplete=()=>resolve(results);
    tx.onerror=tx.onabort=()=>reject(new Error('读取本地档案失败'));
  });
}
function localPut(db: IDBDatabase, name: string, value: unknown): Promise<void> {
  return new Promise((resolve,reject)=>{const tx=db.transaction('records','readwrite');tx.objectStore('records').put(value,name);tx.oncomplete=()=>resolve();tx.onerror=tx.onabort=()=>reject(new Error('本地存储空间不足，请先导出备份'));});
}
export class CloudClient {
  private db!: IDBDatabase;
  private record = fresh(GUEST);
  private boot: Bootstrap | null = null;
  private pool: Pool | null = null;
  private derived: unknown = null;
  private poolRefresh?: Promise<void>;
  private poolAgain = false;
  private engine: EnginePort | null = null;
  private legacyInitial: GameSave | null = null;
  private listeners = new Set<()=>void>();
  private serial: Promise<void> = Promise.resolve();
  private saving = false;
  private draftSaving = false;
  private reconciling = false;
  private reconcileAgain = false;
  private authenticating = false;
  private publishing = false;
  private closing = false;
  private epoch = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private retryDelay=1000;
  private remoteTimer?: ReturnType<typeof setTimeout>;
  private timer?: ReturnType<typeof setTimeout>;
  private draftTimer?: ReturnType<typeof setTimeout>;
  private maxTimer?: ReturnType<typeof setTimeout>;
  private mirrorTimer?: ReturnType<typeof setTimeout>;
  private persistTimer?: ReturnType<typeof setTimeout>;
  private commitTimer?: ReturnType<typeof setTimeout>;
  private derivedTimer?: ReturnType<typeof setTimeout>;
  private pendingDerived: unknown = null;
  private pendingSave: GameSave | null = null;
  private mirrorQuotaWarned = false;
  private lastSaveJson: string | null = null;
  private persistedSeq = 0;
  private events?: EventSource;
  private view: CloudView = {enabled,ready:!enabled,user:null,owner:GUEST,status:'local',message:'',own:null,draft:null,draftConflict:false,conflict:null,remote:null,lastSync:null,editor:false,locked:false,admin:false,poolStale:enabled};
  subscribe = (fn:()=>void) => {this.listeners.add(fn);return()=>{this.listeners.delete(fn);};};
  getSnapshot = () => this.view;
  private update(patch: Partial<CloudView>) {
    this.view={...this.view,...patch}; for(const fn of this.listeners)fn();
    this.engine?.refreshGroup();
  }
  private fail(error: unknown) {
    const e=error as ApiError;
    const message=e.name==='TimeoutError'?'连接超时，修改已保留，稍后会自动重试':
      e.name==='TypeError'?'网络暂不可用，修改已保留在此设备':e instanceof Error?e.message:'同步未完成，本机修改已保留';
    this.update({status:e.status===409?'conflict':navigator.onLine?'error':'offline',message});
    if(!navigator.onLine||e.status>=500||e.name==='TypeError'||e.name==='TimeoutError')this.update({poolStale:true});
    if(e.status===401){if(this.boot)this.boot.user=null;this.update({user:null,admin:false});}
    if(!this.closing&&navigator.onLine&&!this.retryTimer&&(e.status===429||e.status>=500||e.name==='TypeError'||e.name==='TimeoutError')){
      this.retryTimer=setTimeout(()=>{this.retryTimer=undefined;void this.reconcile();},this.retryDelay);
      this.retryDelay=Math.min(30_000,this.retryDelay*2);
    }
  }
  async api<T>(path: string, method='GET', value?: unknown): Promise<T> {
    const response=await fetch(`/api${path}`,{method,credentials:'same-origin',cache:'no-store',
      headers:value===undefined?{}:{'Content-Type':'application/json'},...(value===undefined?{}:{body:JSON.stringify(value)}),signal:AbortSignal.timeout(10_000)});
    if(!response.ok){let message='服务暂不可用，本机数据已保留';try{const body=await response.json();message=typeof body.error==='string'?body.error:typeof body.message==='string'?body.message:message;}catch{}throw new ApiError(response.status,message);}
    return response.json();
  }
  private async persist() {
    if(this.closing)return;
    clearTimeout(this.persistTimer);this.persistTimer=undefined;
    if(!this.db)return;
    const record={...this.record};
    this.serial=this.serial.catch(()=>{}).then(()=>localPut(this.db,key(record.owner),record));
    try{
      await this.serial;
      if(record.owner===this.record.owner&&record.seq>this.persistedSeq){
        this.persistedSeq=record.seq;
        // Once IndexedDB holds the latest large save, clear any bulky localStorage mirror to avoid synchronous startup parsing.
        if((this.lastSaveJson?.length??0)>120_000){
          try{localStorage.removeItem(mirrorKey(record.owner));}catch{}
        }
      }
    }catch(e){this.fail(e);throw e;}
  }
  private schedulePersist() {
    if(this.closing||this.persistTimer)return;
    this.persistTimer=setTimeout(()=>{
      this.persistTimer=undefined;
      void this.persist().catch(()=>{});
    },120);
  }
  private mirror(forceOnExit = false) {
    clearTimeout(this.mirrorTimer);this.mirrorTimer=undefined;
    if(!this.record.save)return;
    if(!forceOnExit&&this.record.seq<=this.persistedSeq)return;
    try{
      const saveJson=this.lastSaveJson??(this.lastSaveJson=JSON.stringify(this.record.save));
      // Large saves (>120KB) rely on async IndexedDB during play to avoid synchronous main-thread disk flushes on mobile WebViews;
      // only write a crash-recovery mirror on pagehide/visibilitychange if IndexedDB has not yet persisted this seq.
      if(!forceOnExit&&saveJson.length>120_000)return;
      const payload=`{"seq":${this.record.seq},"save":${saveJson}}`;
      if(payload.length>900_000)return;
      localStorage.setItem(mirrorKey(this.record.owner),payload);
      this.mirrorQuotaWarned=false;
    }catch{
      if(!this.mirrorQuotaWarned){
        this.mirrorQuotaWarned=true;
        this.update({message:'本地快速备份空间不足，档案仍通过设备存储保存'});
      }
    }
  }
  private scheduleMirror() {
    if(this.closing)return;
    if((this.lastSaveJson?.length??0)>120_000)return;
    clearTimeout(this.mirrorTimer);
    this.mirrorTimer=setTimeout(()=>{this.mirror(false);},1200);
  }
  async initialize() {
    if(!enabled)return;
    try{
      if(!navigator.locks){this.update({ready:true,locked:true,message:'当前浏览器不支持安全的多标签页存档，请使用新版浏览器'});return;}
      const acquired=new Promise<boolean>(resolve=>{
        void navigator.locks.request('100bcards-player',{ifAvailable:true},async lock=>{
          resolve(!!lock);if(lock)await new Promise<void>(()=>{});
        });
      });
      if(!await acquired){this.update({ready:true,locked:true});return;}
      this.db=await openLocal();
      let owner=localStorage.getItem(ACTIVE)||GUEST;
      const [storedRecord, storedPool, storedDerived] = await localGetMany(this.db, [key(owner), 'public-pool', derivedKey(owner)]);
      this.record=(storedRecord as LocalRecord | null)||fresh(owner);
      this.pool=(storedPool as Pool | null)||null;
      this.derived=storedDerived??null;
      this.persistedSeq=this.record.seq;
      let needsPersist=false;
      if(this.record.own&&!this.record.ownTimeline){this.record.ownTimeline=this.record.timeline;needsPersist=true;}
      if(owner===GUEST&&!this.record.save)this.legacyInitial=JSON.parse(localStorage.getItem('human-archive-pixel-2')||'null');
      const rawMirror=localStorage.getItem(mirrorKey(owner));
      if(rawMirror){
        const mirror=JSON.parse(rawMirror);
        if(mirror&&mirror.seq>this.record.seq){
          const cleaned=cleanSaveWithJson(mirror.save);
          this.record.seq=mirror.seq;this.record.save=cleaned.save;this.lastSaveJson=cleaned.json;
          needsPersist=true;
        }else if(rawMirror.length>120_000){
          // Clean up stale bulky localStorage mirror already superseded by IndexedDB.
          try{localStorage.removeItem(mirrorKey(owner));}catch{}
        }
      }
      // Migrate legacy synchronous localStorage derived cache into IndexedDB silently.
      if(!this.derived){
        const legacyDerivedKey=`100bcards-derived-v1:100bcards-engine:${owner}`;
        try{
          const rawDerived=localStorage.getItem(legacyDerivedKey);
          if(rawDerived){
            this.derived=JSON.parse(rawDerived);
            this.writeDerived(this.derived);
            localStorage.removeItem(legacyDerivedKey);
          }
        }catch{}
      }
      if(needsPersist)await this.persist();
      this.update({ready:true,owner:this.record.owner,own:this.record.own,draft:this.record.draft,status:this.record.owner===GUEST?'local':'offline'});
      void this.reconcile();
      window.addEventListener('online',()=>void this.reconcile());
      window.addEventListener('pagehide',()=>{this.commitPendingSave(true);if(this.record.seq>this.persistedSeq)this.mirror(true);if(this.persistTimer)void this.persist().catch(()=>{});this.flushDerived();});
      document.addEventListener('visibilitychange',()=>{
        if(document.hidden){this.commitPendingSave(true);if(this.record.seq>this.persistedSeq)this.mirror(true);if(this.persistTimer)void this.persist().catch(()=>{});this.flushDerived();}
        else void this.reconcile();
      });
      setInterval(()=>{if(!document.hidden&&!this.events)void this.reconcile();},30_000);
    }catch(e){this.update({ready:true,locked:true,message:(e as Error).message,status:'error'});}
  }
  private needsTierBackfill(save: GameSave | null): boolean {
    if (!save) return true;
    const tc = save.tierCounts;
    if (!Array.isArray(tc) || tc.length !== 5) return true;
    const keysLen = Array.isArray(save.keys) ? save.keys.length : 0;
    const sum = tc.reduce((a: number, b: number) => a + (Number(b) || 0), 0);
    return keysLen > 0 && sum === 0;
  }
  private maybeBackfillTiers() {
    if (!enabled || !this.engine || this.reconciling || this.view.conflict || this.view.locked || this.closing) return false;
    if (!this.boot?.user || this.boot.user.id !== this.record.owner) return false;
    if (this.record.seq !== this.record.ackSeq || !this.needsTierBackfill(this.record.save)) return false;
    this.writeSave(this.engine.captureSave());
    void this.flush();
    return true;
  }
  attach(engine: EnginePort) {
    this.engine=engine;if(this.pool)engine.setCatalog(this.pool);
    if(enabled&&!this.record.save)this.writeSave(engine.captureSave());
    this.maybeBackfillTiers();
    if(this.record.owner!==GUEST&&this.record.seq>this.record.ackSeq&&!this.view.conflict)this.schedule();
  }
  initialSave() {return this.record.save??this.legacyInitial;}
  catalog() {return this.pool;}
  initialDerived() {return this.derived;}
  private flushDerived() {
    clearTimeout(this.derivedTimer);this.derivedTimer=undefined;
    if(this.closing||!this.db||this.pendingDerived===null)return;
    const payload=this.pendingDerived,owner=this.record.owner;
    this.pendingDerived=null;
    this.derived=payload;
    void localPut(this.db,derivedKey(owner),payload).catch(()=>{});
  }
  writeDerived = (data: unknown) => {
    if(!enabled||this.closing||!this.db)return;
    this.derived=data;
    this.pendingDerived=data;
    if(!this.derivedTimer){
      this.derivedTimer=setTimeout(()=>this.flushDerived(),500);
    }
  };
  private commitPendingSave(immediatePersist = false) {
    clearTimeout(this.commitTimer);this.commitTimer=undefined;
    const draft=this.pendingSave;
    if(!draft||!enabled||this.view.locked||this.closing)return;
    this.pendingSave=null;
    const { save: next, json: nextJson } = cleanSaveWithJson(draft);
    const prevJson=this.lastSaveJson??(this.record.save?JSON.stringify(this.record.save):'');
    if(nextJson===prevJson){this.lastSaveJson=prevJson;return;}
    this.lastSaveJson=nextJson;
    this.record.save=next;this.record.seq++;
    this.scheduleMirror();
    if(immediatePersist)void this.persist().catch(()=>{});
    else this.schedulePersist();
    if(this.record.owner!==GUEST){
      const nextStatus=this.view.conflict?'conflict':'pending';
      if(this.view.status!==nextStatus)this.update({status:nextStatus});
      this.schedule();
    }
  }
  writeSave = (save: GameSave) => {
    if(!enabled||this.view.locked||this.closing)return;
    this.pendingSave=save;
    if(!this.commitTimer){
      this.commitTimer=setTimeout(()=>this.commitPendingSave(false),120);
    }
    if(this.record.owner!==GUEST){
      const nextStatus=this.view.conflict?'conflict':'pending';
      if(this.view.status!==nextStatus)this.update({status:nextStatus});
      this.schedule();
    }
  };
  private schedule() {
    clearTimeout(this.timer);this.timer=setTimeout(()=>void this.flush(),2000);
    this.maxTimer??=setTimeout(()=>{this.maxTimer=undefined;void this.flush();},10_000);
  }
  async flush() {
    this.commitPendingSave(false);
    if(this.saving||this.closing||this.view.locked||this.view.conflict||!this.boot?.user||this.boot.user.id!==this.record.owner||this.record.seq===this.record.ackSeq||!this.record.save)return;
    this.saving=true;this.update({status:'syncing'});
    const owner=this.record.owner,epoch=this.epoch;
    try{
      let pending=this.record.pending;
      if(!pending){
        pending={seq:this.record.seq,body:{timeline:this.record.timeline,generation:this.record.generation,expectedRevision:this.record.revision,schemaVersion:1,mutationId:crypto.randomUUID(),payload:clone(this.record.save)}};
        this.record.pending=pending;await this.persist();
      }
      const result=await this.api<{generation:string;revision:number;updatedAt:number}>('/save','PUT',pending.body);
      if(owner!==this.record.owner||epoch!==this.epoch)return;
      this.record.revision=result.revision;this.record.generation=result.generation;this.record.ackSeq=pending.seq;delete this.record.pending;
      await this.persist();this.update({status:this.record.seq>this.record.ackSeq?'pending':'synced',lastSync:result.updatedAt,message:''});
      if(this.record.seq>this.record.ackSeq)this.schedule();
    }catch(e){
      if(epoch!==this.epoch)return;
      if((e as ApiError).status===409){try{const remote=await this.api<SaveHead>('/save');if(epoch===this.epoch)this.update({conflict:remote});}catch{}}
      if(epoch!==this.epoch)return;
      this.fail(e);
    }finally{this.saving=false;}
  }
  async refreshPool() {
    if(this.poolRefresh){this.poolAgain=true;return this.poolRefresh;}
    this.poolRefresh=(async()=>{
      do{
        this.poolAgain=false;
        const headers: Record<string, string> = {};
        if(this.pool?.timeline&&Number.isInteger(this.pool.revision)){
          headers['If-None-Match']=`"${this.pool.timeline}:${this.pool.revision}"`;
        }
        const response=await fetch('/api/group-pool',{method:'GET',credentials:'same-origin',cache:'no-store',headers,signal:AbortSignal.timeout(10_000)});
        if(response.status===304){
          this.update({poolStale:false});
          continue;
        }
        if(!response.ok){
          let message='服务暂不可用，本机数据已保留';
          try{const body=await response.json();message=typeof body.error==='string'?body.error:typeof body.message==='string'?body.message:message;}catch{}
          throw new ApiError(response.status,message);
        }
        const pool=await response.json() as Pool;
        if(this.pool?.timeline!==pool.timeline||this.pool.revision<pool.revision){
          await localPut(this.db,'public-pool',pool);this.pool=pool;this.engine?.setCatalog(pool);
        }
        this.update({poolStale:false});
      }while(this.poolAgain);
    })();
    try{await this.poolRefresh;}finally{this.poolRefresh=undefined;}
  }
  async refreshOwn() {
    if(!this.boot?.user||this.boot.user.id!==this.record.owner)return;
    const epoch=this.epoch;
    const own=await this.api<OwnCard|null>('/me/group-card');
    if(epoch!==this.epoch)return;
    if(this.record.own&&this.record.ownTimeline&&this.record.ownTimeline!==this.boot?.timeline){
      this.update({draftConflict:true,message:'服务器档案历史已变化，本机草稿已保留，请对比后继续'});return;
    }
    if(own&&this.record.own&&(own.draftRevision<this.record.own.draftRevision||own.memberRevision<this.record.own.memberRevision))return;
    if((this.record.draftDirty||this.view.editor||this.record.publishIntent)&&own&&own.draftRevision!==this.record.own?.draftRevision&&JSON.stringify(own.draft)!==JSON.stringify(this.record.draft)){
      this.update({draftConflict:true,message:'另一设备已更新群友草稿，本机修改仍保留'});return;
    }
    if(own&&JSON.stringify(own.draft)===JSON.stringify(this.record.draft))this.record.draftDirty=false;
    this.record.own=own;this.record.ownTimeline=this.boot?.timeline;
    if(!this.record.draftDirty)this.record.draft=own?.draft??null;
    await this.persist();this.update({own:this.record.own,draft:this.record.draft});
  }
  private connect() {
    this.events?.close();this.events=undefined;
    if(!this.boot||document.hidden)return;
    const events=new EventSource(`/api/events?since=${encodeURIComponent(this.boot.cursor)}`);this.events=events;
    events.addEventListener('pool.changed',()=>void this.refreshPool().catch(e=>this.fail(e)));
    events.addEventListener('save.changed',()=>{if(!this.saving)void this.reconcile();});
    events.addEventListener('group-card.private.changed',()=>{if(!this.draftSaving)void this.refreshOwn().catch(e=>this.fail(e));});
    events.addEventListener('account.changed',()=>void this.reconcile());
    for(const kind of ['resync','auth.expired'])events.addEventListener(kind,()=>{events.close();this.events=undefined;void this.reconcile();});
    events.onerror=()=>{events.close();this.events=undefined;this.update({poolStale:true});};
  }
  async reconcile() {
    this.commitPendingSave(false);
    if(this.closing||this.authenticating)return;
    if(this.reconciling){this.reconcileAgain=true;return;}
    this.reconciling=true;
    const epoch=this.epoch;
    try{
      let bootPath='/bootstrap';
      if(this.record.owner!==GUEST&&this.record.save&&this.record.timeline&&this.record.generation&&this.record.revision>0){
        const params=new URLSearchParams({
          knownTimeline:this.record.timeline,
          knownGeneration:this.record.generation,
          knownRevision:String(this.record.revision),
        });
        bootPath=`/bootstrap?${params.toString()}`;
      }
      const boot=await this.api<Bootstrap>(bootPath);if(epoch!==this.epoch)return;
      if(boot.save?.unchanged&&boot.user?.id===this.record.owner&&this.record.save){
        boot.save={...boot.save,payload:this.record.save};
      }
      this.boot=boot;
      if(boot.user&&this.record.owner!==GUEST&&boot.user.id!==this.record.owner){
        await this.persist();localStorage.setItem(ACTIVE,GUEST);location.reload();return;
      }
      this.update({user:boot.user,admin:boot.admin,remote:boot.save});
      await this.refreshPool();
      if(epoch!==this.epoch)return;
      if(boot.user?.id===this.record.owner){
        const remote=boot.save;
        if(remote&&(remote.revision!==this.record.revision||remote.generation!==this.record.generation||boot.timeline!==this.record.timeline)){
          if(this.record.pending){
            await this.flush(); // Reconcile an uncertain acknowledged write by its original mutation ID.
            clearTimeout(this.remoteTimer);this.remoteTimer=setTimeout(()=>void this.reconcile(),1000);
          }else if(this.record.seq>this.record.ackSeq||boot.timeline!==this.record.timeline||!remote.payload){
            this.update({conflict:remote,status:'conflict',message:'云端进度已变化，请选择保留哪份'});
          }else if(!this.engine?.isBusy()&&!this.view.editor){await this.resolve('cloud',remote);return;}
          else{clearTimeout(this.remoteTimer);this.remoteTimer=setTimeout(()=>void this.reconcile(),1000);}
        }else await this.flush();
        if(epoch!==this.epoch)return;
        await this.refreshOwn();
        if(epoch!==this.epoch)return;
        if(this.record.draftDirty&&!this.view.draftConflict)await this.flushDraft();
        if(epoch!==this.epoch)return;
        if(this.record.publishIntent&&!this.view.draftConflict&&!this.publishing)await this.publishDraft();
        if(epoch!==this.epoch)return;
        if(!this.view.conflict&&this.record.seq===this.record.ackSeq&&!this.record.draftDirty&&!this.record.publishIntent){
          if(this.engine&&this.needsTierBackfill(this.record.save)){
            this.writeSave(this.engine.captureSave());
            await this.flush();
          }else{
            this.update({status:'synced',...(!this.view.draftConflict?{message:''}:{})});
          }
        }
      }else if(!boot.user&&this.record.owner!==GUEST){
        this.update({status:'offline',message:'请登录此档案所属账号以继续同步'});
      }else if(this.record.owner===GUEST)this.update({status:'local',message:''});
      if(!this.events)this.connect();
      this.retryDelay=1000;
    }catch(e){if(epoch===this.epoch)this.fail(e);}
    finally{
      this.reconciling=false;
      if(this.reconcileAgain){this.reconcileAgain=false;queueMicrotask(()=>void this.reconcile());}
    }
  }
  async captcha() {return this.api<ApiResult<'createCaptcha'>>('/auth/captcha');}
  async register(value:ApiBody<'registerAccount'>) {
    await this.api<ApiResult<'registerAccount'>>('/auth/register','POST',value);
    try{await this.signIn(value.username,value.password);}
    catch{throw new Error('账号已创建，请切换到登录并使用刚才的账号和密码');}
  }
  async signIn(username: string,password: string) {
    this.authenticating=true;this.epoch++;this.events?.close();this.events=undefined;this.boot=null;
    try{
      const body:ApiBody<'loginAccount'>={username,password};
      await this.api<ApiResult<'loginAccount'>>('/auth/login','POST',body);
      this.boot=await this.api<Bootstrap>('/bootstrap');this.update({user:this.boot.user,admin:this.boot.admin,remote:this.boot.save});
      if(this.record.owner!==GUEST&&this.boot.user?.id!==this.record.owner){
        await this.persist();localStorage.setItem(ACTIVE,GUEST);location.reload();
      }
    }finally{this.authenticating=false;}
    void this.reconcile();
  }
  async enroll(choice:'device'|'cloud') {
    this.commitPendingSave(false);
    if(!this.boot?.user)throw new Error('请先登录');
    if(this.engine?.isBusy())throw new Error('请先完成当前抽卡或保存编辑内容');
    if(this.record.owner!==GUEST&&this.record.owner!==this.boot.user.id&&choice==='device')throw new Error('请先切回此档案所属账号');
    const target=await localGet<LocalRecord>(this.db,key(this.boot.user.id))||fresh(this.boot.user.id);
    if(target.save&&target.seq>target.ackSeq)throw new Error('该账号在此设备还有待同步进度，请先切换到该档案处理');
    const remote=this.boot.save;
    const save=choice==='cloud'?remote?.payload:this.engine?.captureSave();
    if(!save)throw new Error('没有可载入的存档');
    if(choice==='device'&&remote)await localPut(this.db,`recovery:${target.owner}:${crypto.randomUUID()}`,{local:clone(target),remote:clone(remote)});
    Object.assign(target,{save:cleanSave(save),timeline:this.boot.timeline,generation:remote?.generation??null,revision:remote?.revision??0,seq:target.seq+1});
    target.ackSeq=choice==='cloud'?target.seq:target.seq-1;
    await localPut(this.db,key(target.owner),target);
    try{localStorage.setItem(mirrorKey(target.owner),JSON.stringify({seq:target.seq,save:target.save}));}catch{}
    localStorage.setItem(ACTIVE,target.owner);location.reload();
  }
  async resumeAccount() {
    if(!this.boot?.user)throw new Error('请先登录');
    const target=await localGet<LocalRecord>(this.db,key(this.boot.user.id));
    if(!target?.save)throw new Error('此设备尚无该账号档案，请选择本机或云端进度');
    await this.persist();localStorage.setItem(ACTIVE,this.boot.user.id);location.reload();
  }
  async resolve(choice:'device'|'cloud',remote=this.view.conflict) {
    this.commitPendingSave(false);
    if(!remote||!this.boot)return;
    const epoch=this.epoch;this.assertOwner(epoch);
    if(this.engine?.isBusy()||this.view.editor)throw new Error('请先完成当前抽卡或离开编辑页');
    await localPut(this.db,`recovery:${this.record.owner}:${crypto.randomUUID()}`,{local:clone(this.record),remote:clone(remote)});
    this.assertOwner(epoch);
    if(choice==='cloud'){
      if(!remote.payload)throw new Error('云存档已重置；本机备份已保留，可选择重新上传');
      this.record.save=cleanSave(remote.payload);this.lastSaveJson=JSON.stringify(this.record.save);this.record.seq++;this.record.ackSeq=this.record.seq;
    }else this.record.seq++;
    this.record.timeline=this.boot.timeline;this.record.revision=remote.revision;this.record.generation=remote.generation;delete this.record.pending;
    await this.persist();this.mirror();this.update({conflict:null,message:'',status:'pending'});
    if(choice==='cloud')location.reload();else await this.flush();
  }
  async logout() {
    this.commitPendingSave(false);
    if(this.engine?.isBusy()||this.view.editor)throw new Error('请先保存编辑内容并完成当前抽卡');
    this.authenticating=true;this.epoch++;this.events?.close();this.events=undefined;
    try{await this.persist();await this.api('/auth/logout','POST',{});
      localStorage.setItem(ACTIVE,GUEST);location.reload();
    }finally{this.authenticating=false;}
  }
  createQqBindCode() {
    return this.api<ApiResult<'createQqBindCode'>>('/me/qq-bind-code','POST',{});
  }
  async unbindQq() {
    await this.api<ApiResult<'unbindOwnQq'>>('/me/qq-binding','DELETE',{});
    await this.reconcile();
  }
  edit(draft?: GroupDraft) {
    if(!this.boot?.user||this.boot.user.id!==this.record.owner)throw new Error('请登录并启用该账号的云存档，再编辑你的群友卡');
    if(draft){this.record.draft=clone(draft);}
    this.update({editor:true,draft:this.record.draft??this.record.own?.draft??emptyDraft()});
  }
  endEdit(){this.update({editor:false});}
  stageDraft(value: GroupDraft) {
    this.assertOwner();
    const next=validateDraft(value);
    if(JSON.stringify(next)===JSON.stringify(this.record.draft))return;
    this.record.draft=next;this.record.draftDirty=true;delete this.record.publishIntent;delete this.record.publishRequest;
    this.update({draft:this.record.draft,message:'草稿保存中…'});
    void this.persist().then(()=>{if(this.record.draft===next)this.update({message:'草稿已暂存在本机'});}).catch(()=>{});
    clearTimeout(this.draftTimer);this.draftTimer=setTimeout(()=>void this.flushDraft().catch(e=>this.fail(e)),1500);
  }
  async flushDraft() {
    if(!this.record.draftDirty||!this.record.draft||this.draftSaving)return;
    if(this.view.draftConflict)throw new Error('请先处理其他设备的草稿更新');
    const epoch=this.epoch;this.assertOwner(epoch);
    this.draftSaving=true;const sent=clone(this.record.draft);
    try{
      await this.persist();this.assertOwner(epoch);
      const {answers,...fields}=sent;
      const own=await this.api<OwnCard>('/me/group-card/draft','PATCH',{timeline:this.boot?.timeline,
        expectedDraftRevision:this.record.own?.draftRevision??0,baseMemberRevision:this.record.own?.memberRevision??0,
        patch:{...fields,answerChanges:answers.map((optionValue,i)=>({questionId:i+1,optionValue}))}}).catch(async e=>{
          if((e as ApiError).status!==409)throw e;
          const remote=await this.api<OwnCard|null>('/me/group-card');
          if(!remote||JSON.stringify(remote.draft)!==JSON.stringify(sent))throw e;
          return remote;
        });
      this.assertOwner(epoch);
      this.record.own=own;this.record.ownTimeline=this.boot?.timeline;this.record.draftDirty=JSON.stringify(this.record.draft)!==JSON.stringify(sent);
      await this.persist();this.update({own,draft:this.record.draft,message:'草稿已保存'});
    }catch(e){if(epoch===this.epoch){if((e as ApiError).status===409)this.update({draftConflict:true});this.fail(e);}throw e;}
    finally{this.draftSaving=false;}
  }
  async publishDraft(): Promise<OwnCard> {
    const epoch=this.epoch;this.assertOwner(epoch);
    if(this.publishing)throw new Error('卡片正在发布，请稍候');
    if(!this.record.draft)throw new Error('没有可发布的草稿');
    validateDraft(this.record.draft,true);
    this.publishing=true;
    const intent=JSON.stringify(this.record.draft);
    try{
      if(this.record.publishIntent&&this.record.publishIntent!==intent){
        this.update({draftConflict:true});throw new Error('待发布草稿与当前版本不同，请先对比修改');
      }
      this.record.publishIntent=intent;await this.persist();
      while(this.draftSaving)await new Promise(r=>setTimeout(r,30));
      this.assertOwner(epoch);
      if(!this.record.publishRequest)await this.flushDraft();
      this.assertOwner(epoch);
      if(this.record.publishIntent!==intent)throw new Error('草稿已更新，请重新保存发布');
      const own=this.record.own!;
      const request=this.record.publishRequest??{timeline:this.boot?.timeline,
        expectedDraftRevision:own.draftRevision,expectedMemberRevision:own.memberRevision,mutationId:crypto.randomUUID()};
      this.record.publishRequest=request;await this.persist();
      const result=await this.api<OwnCard>('/me/group-card/publish','POST',request);
      this.assertOwner(epoch);
      if(!this.record.own||result.memberRevision>=this.record.own.memberRevision)this.record.own=result;
      const unchanged=this.record.publishIntent===intent;
      if(unchanged){delete this.record.publishIntent;delete this.record.publishRequest;}
      await this.persist();await this.refreshPool();
      this.update({own:this.record.own,message:unchanged?'卡片已更新到卡池':'卡片已更新，最新改动仍留在草稿',...(unchanged?{editor:false}:{})});return this.record.own;
    }catch(e){if(epoch===this.epoch){if((e as ApiError).status===409)this.update({draftConflict:true});this.fail(e);}throw e;}
    finally{this.publishing=false;}
  }
  async previewDraft() {
    const epoch=this.epoch;this.assertOwner(epoch);
    if(!this.record.draft)throw new Error('请先完成草稿');
    validateDraft(this.record.draft,true);
    while(this.draftSaving)await new Promise(r=>setTimeout(r,30));
    this.assertOwner(epoch);
    await this.flushDraft();
    this.assertOwner(epoch);
    return this.api<{card:any;poolRevision:number}>('/me/group-card/preview','POST',{
      timeline:this.boot?.timeline,expectedDraftRevision:this.record.own?.draftRevision});
  }
  async discardDraft() {
    const epoch=this.epoch;this.assertOwner(epoch);
    while(this.draftSaving)await new Promise(r=>setTimeout(r,30));
    this.assertOwner(epoch);
    clearTimeout(this.draftTimer);
    await localPut(this.db,`draft-recovery:${this.record.owner}:${crypto.randomUUID()}`,this.record.draft);
    const remote=await this.api<OwnCard|null>('/me/group-card');
    this.assertOwner(epoch);
    if(remote&&(remote.draftRevision!==(this.record.own?.draftRevision??0)||remote.memberRevision!==(this.record.own?.memberRevision??0))){
      this.update({draftConflict:true});throw new Error('另一设备已修改草稿，请先对比后再放弃');
    }
    if(!remote){this.record.draft=null;this.record.own=null;}
    else{
      const own=await this.api<OwnCard>('/me/group-card/draft','DELETE',{timeline:this.boot?.timeline,expectedDraftRevision:remote.draftRevision,baseMemberRevision:remote.memberRevision});
      this.assertOwner(epoch);this.record.own=own;
      this.record.draft=this.record.own.draft;
    }
    this.record.draftDirty=false;this.record.ownTimeline=this.boot?.timeline;delete this.record.publishIntent;delete this.record.publishRequest;await this.persist();
    this.update({own:this.record.own,draft:this.record.draft,draftConflict:false,editor:false,message:'已恢复为公开版本'});
  }
  async compareDraft() {this.assertOwner();return this.api<OwnCard|null>('/me/group-card');}
  async chooseDraft(local:boolean) {
    const epoch=this.epoch;this.assertOwner(epoch);
    const saved=clone(this.record.draft),remote=await this.compareDraft();
    this.assertOwner(epoch);
    await localPut(this.db,`draft-recovery:${this.record.owner}:${crypto.randomUUID()}`,{local:saved,remote:remote?.draft??null});
    this.record.own=remote;this.record.ownTimeline=this.boot?.timeline;this.record.draft=local?saved:remote?.draft??emptyDraft();this.record.draftDirty=local;
    delete this.record.publishIntent;delete this.record.publishRequest;
    this.update({own:remote,draft:this.record.draft,draftConflict:false});
    await this.persist();if(local)await this.flushDraft();
  }
  async withdraw() {
    const epoch=this.epoch;this.assertOwner(epoch);
    const own=this.record.own;if(!own)return;
    const result=await this.api<OwnCard>('/me/group-card/withdraw','POST',{timeline:this.boot?.timeline,expectedDraftRevision:own.draftRevision,expectedMemberRevision:own.memberRevision,mutationId:crypto.randomUUID()});
    this.assertOwner(epoch);this.record.own=result;
    await this.persist();await this.refreshPool();this.update({own:this.record.own,message:'卡片已撤回'});
  }
  async resetCloud() {
    if(!this.boot?.user||this.record.owner!==this.boot.user.id)throw new Error('请先切换到当前账号');
    if(this.engine?.isBusy()||this.view.editor||this.saving)throw new Error('请先完成当前操作');
    await localPut(this.db,`recovery:${this.record.owner}:${crypto.randomUUID()}`,clone(this.record));
    await this.api('/save/reset','POST',{timeline:this.boot.timeline,generation:this.record.generation,
      expectedRevision:this.record.revision,schemaVersion:1,mutationId:crypto.randomUUID()});
    delete this.record.pending;await this.persist();
    this.update({conflict:await this.api<SaveHead>('/save'),status:'conflict',message:'云存档已重置，可选择重新上传本机进度'});
  }
  private assertOwner(epoch=this.epoch){
    if(epoch!==this.epoch||!this.boot?.user||this.boot.user.id!==this.record.owner)throw new Error('请使用此档案所属账号登录，修改已保留在本机');
  }
  async deleteAccount() {
    if(!this.boot?.user||this.record.owner!==this.boot.user.id)throw new Error('请先切换到当前账号');
    if(this.engine?.isBusy()||this.view.editor||this.saving||this.draftSaving)throw new Error('请先完成当前操作');
    this.closing=true;clearTimeout(this.timer);clearTimeout(this.draftTimer);clearTimeout(this.maxTimer);clearTimeout(this.remoteTimer);clearTimeout(this.mirrorTimer);clearTimeout(this.persistTimer);clearTimeout(this.commitTimer);clearTimeout(this.derivedTimer);this.pendingSave=null;this.pendingDerived=null;
    try{await this.api('/account/delete','POST',{timeline:this.boot.timeline,confirmation:'DELETE'});}catch(e){this.closing=false;throw e;}
    this.events?.close();
    await this.serial;
    const owner=this.record.owner;
    await new Promise<void>((resolve,reject)=>{
      const tx=this.db.transaction('records','readwrite'),store=tx.objectStore('records'),cursor=store.openCursor();
      cursor.onsuccess=()=>{const c=cursor.result;if(!c)return;if(String(c.key)===key(owner)||String(c.key)===derivedKey(owner)||String(c.key).startsWith(`recovery:${owner}:`)||String(c.key).startsWith(`draft-recovery:${owner}:`))c.delete();c.continue();};
      tx.oncomplete=()=>resolve();tx.onerror=()=>reject(new Error('账号已删除，请手动清除此设备的账号缓存'));
    });
    localStorage.removeItem(mirrorKey(owner));localStorage.removeItem(`100bcards-engine:${owner}`);
    localStorage.setItem(ACTIVE,GUEST);location.reload();
  }
  leaderboard = () => this.api<ApiResult<'readLeaderboard'>>('/leaderboard');
  exportData(kind:'save'|'draft'|'cloud'='save') {
    const raw=kind==='draft'?this.record.draft:kind==='cloud'?this.view.conflict?.payload:this.engine?.captureSave()??this.record.save;
    const value=kind==='save'&&raw?cleanSave(raw):raw;
    const url=URL.createObjectURL(new Blob([JSON.stringify(value)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download=`100bcards-${kind}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  async exportRecoveries() {
    const owner=this.record.owner;
    const records=await new Promise<any[]>((resolve,reject)=>{
      const result:any[]=[];const r=this.db.transaction('records').objectStore('records').openCursor();
      r.onsuccess=()=>{const c=r.result;if(!c){resolve(result);return;}
        if(String(c.key).startsWith(`recovery:${owner}:`)||String(c.key).startsWith(`draft-recovery:${owner}:`))result.push({key:c.key,value:c.value});c.continue();};
      r.onerror=()=>reject(new Error('恢复副本读取失败'));
    });
    const url=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='100bcards-local-recovery.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
}
export const cloud = new CloudClient();
