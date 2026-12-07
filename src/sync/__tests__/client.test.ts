import { afterEach, describe, expect, it, vi } from 'vitest';
import { CloudClient } from '../client';
import { emptyDraft } from '../../core/cloud-contract';

afterEach(()=>vi.unstubAllGlobals());
function fixture() {
  const client=new CloudClient(),state=client as any;
  state.record={owner:'alice',seq:2,ackSeq:1,save:{draws:2},timeline:'test',revision:1,generation:'g',
    own:null,draft:emptyDraft(),draftDirty:false};
  state.boot={user:{id:'alice'},timeline:'test',save:null,cursor:'test:0'};
  state.persist=async()=>{};
  vi.stubGlobal('navigator',{onLine:true});
  return {client,state};
}
describe('sync acknowledgements',()=>{
  it('ignores save and private-card responses from a superseded login',async()=>{
    const {client,state}=fixture();
    let respond!:(value:any)=>void;
    state.api=()=>new Promise(resolve=>{respond=resolve;});
    const saving=client.flush();
    await vi.waitFor(()=>expect(respond).toBeTypeOf('function'));
    state.epoch++;
    respond({revision:2,generation:'g',updatedAt:1});await saving;
    expect(state.record.ackSeq).toBe(1);
    const refreshing=client.refreshOwn();
    state.epoch++;respond({draftRevision:4,draft:emptyDraft()});await refreshing;
    expect(state.record.own).toBeNull();
  });
  it('clears a recovered network error for clean local-only play',async()=>{
    const {client,state}=fixture();
    state.record.owner='guest';
    state.view={...state.view,status:'error',message:'连接超时'};
    state.api=async()=>({user:null,save:null,timeline:'test',cursor:'test:0'});
    state.refreshPool=async()=>{};
    state.events={close(){}};
    await client.reconcile();
    expect(client.getSnapshot()).toMatchObject({status:'local',message:''});
  });
  it('reconciles a notification arriving during an existing refresh',async()=>{
    const {client,state}=fixture();
    state.record.owner='guest';state.events={close(){}};
    let revision=0,release!:()=>void;
    state.api=async()=>({user:{id:'alice'},save:{revision:++revision},timeline:'test',cursor:'test:0'});
    state.refreshPool=()=>revision===1?new Promise<void>(resolve=>{release=resolve;}):Promise.resolve();
    const first=client.reconcile();
    await vi.waitFor(()=>expect(release).toBeTypeOf('function'));
    await client.reconcile();release();await first;
    await vi.waitFor(()=>expect(client.getSnapshot().remote?.revision).toBe(2));
  });
  it('recovers an uncertain draft acknowledgement without a false conflict',async()=>{
    const {client,state}=fixture();
    state.record.draftDirty=true;
    const own={draftRevision:2,memberRevision:0,draft:structuredClone(state.record.draft)};
    state.api=async(_path:string,method:string)=>{
      if(method==='PATCH')throw Object.assign(new Error('stale'),{status:409});
      return own;
    };
    await client.flushDraft();
    expect(state.record.draftDirty).toBe(false);
    expect(client.getSnapshot().draftConflict).toBe(false);
    expect(client.getSnapshot().own?.draftRevision).toBe(2);
  });
  it('keeps an open editor and pending publication when another device changes its draft',async()=>{
    const {client,state}=fixture();
    const local=structuredClone(state.record.draft);
    state.view={...state.view,editor:true};
    state.record.own={draftRevision:1,memberRevision:0};
    state.record.publishIntent=JSON.stringify(local);
    state.api=async()=>({draftRevision:2,memberRevision:0,draft:{...local,name:'另一设备'}});
    await client.refreshOwn();
    expect(client.getSnapshot().draftConflict).toBe(true);
    expect(state.record.draft).toEqual(local);
    expect(state.record.own.draftRevision).toBe(1);
  });
  it('requires draft recovery across a restored server timeline',async()=>{
    const {client,state}=fixture();
    state.record.own={draftRevision:9,memberRevision:3};
    state.record.ownTimeline='abandoned-history';
    state.api=async()=>({draftRevision:2,memberRevision:1,draft:emptyDraft()});
    await client.refreshOwn();
    expect(client.getSnapshot().draftConflict).toBe(true);
    expect(state.record.own.draftRevision).toBe(9);
  });
  it('keeps an uncertain publish identity for retry and cancels it on new edits',async()=>{
    const {client,state}=fixture();
    state.record.draft={...emptyDraft(),name:'测试',consent:true,answers:[2,2,2,2,2,2,2,2,2,2,2,2,0,0,0,0,0,0,0,0]};
    state.record.own={draftRevision:1,memberRevision:0};
    state.api=async()=>{throw new Error('network interrupted');};
    await expect(client.publishDraft()).rejects.toThrow('network interrupted');
    const request=structuredClone(state.record.publishRequest);
    await expect(client.publishDraft()).rejects.toThrow('network interrupted');
    expect(state.record.publishRequest).toEqual(request);
    client.stageDraft({...state.record.draft,wish:'新的愿望'});
    expect(state.record.publishRequest).toBeUndefined();
    expect(state.record.publishIntent).toBeUndefined();
    clearTimeout(state.draftTimer);
    state.record.draftDirty=false;
    state.api=async()=>{throw Object.assign(new Error('stale publication'),{status:409});};
    await expect(client.publishDraft()).rejects.toThrow('stale publication');
    expect(client.getSnapshot().draftConflict).toBe(true);
  });
  it('hydrates local save cleanly when conditional /api/bootstrap reports unchanged save',async()=>{
    const {client,state}=fixture();
    state.record.seq=1;state.record.ackSeq=1;
    state.record.save={keys:['1000001:120'],draws:1,tierCounts:[1,0,0,0,0]};
    state.record.timeline='11111111-1111-4111-8111-111111111111';
    state.record.generation='22222222-2222-4222-8222-222222222222';
    state.record.revision=7;
    state.events={close(){}};
    state.refreshPool=async()=>{};
    state.refreshOwn=async()=>{};
    let requestedPath='';
    state.api=async(path:string)=>{
      requestedPath=path;
      return {
        user:{id:'alice'},admin:false,timeline:state.record.timeline,poolRevision:1,cursor:'t:1',
        save:{generation:state.record.generation,revision:7,schemaVersion:1,payload:null,unchanged:true},
      };
    };
    await client.reconcile();
    expect(requestedPath).toContain('knownRevision=7');
    expect(client.getSnapshot().status).toBe('synced');
    expect(client.getSnapshot().remote?.payload).toEqual(state.record.save);
  });
});
