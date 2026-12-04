import { GROUP_ID_BASE } from '../data/group-questions';
import { hashNormal, strHash32 } from './group-psychometrics';
import { LOCAL_GROUP_UID, type GameSave } from './cloud-contract';

export function remapLegacyGroups(raw: GameSave): GameSave {
  const roster=Array.isArray(raw.groupRoster)?raw.groupRoster:[];
  const ids=new Map<number,number>();
  roster.forEach((r:any,i:number)=>{if(r.uid<LOCAL_GROUP_UID)ids.set(r.uid,LOCAL_GROUP_UID+i);});
  if(!ids.size)return raw;
  const rewrite=(v:any):any=>{
    if(typeof v==='string'){
      const match=/^(\d+):(\d+)$/.exec(v);
      if(match){const uid=ids.get(Number(match[1])-GROUP_ID_BASE);if(uid!==undefined)return `${GROUP_ID_BASE+uid}:${match[2]}`;}
      return v;
    }
    if(Array.isArray(v))return v.map(rewrite);
    if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[rewrite(k),rewrite(x)]));
    return v;
  };
  const next=rewrite(raw);
  next.groupRoster=roster.map((r:any)=>({...r,uid:ids.get(r.uid)??r.uid,deterministic:r.deterministic??{
    luck:hashNormal(String(r.avatar?.qq||r.name||r.uid)),
    flavor:Array.from({length:6},(_,i)=>0.015+strHash32(`${r.name}:${i}`)%16/1000),talent:r.uid,
  }}));
  return next;
}
