import { describe, expect, it } from 'vitest';
import { cleanSave, emptyDraft, publicProjection, validateDraft } from '../cloud-contract';
import { remapLegacyGroups } from '../legacy-cloud';
import { GROUP_ID_BASE, GROUP_QUESTIONS } from '../../data/group-questions';
import { computeGroupCardsPure } from '../group-psychometrics';
import { groupScoringDeps } from '../group-scoring';

describe('cloud data contracts and legacy preservation',()=>{
  it('uses semantic options including zero and the existing flat pixel/sky format',()=>{
    const draft={...emptyDraft(),name:'群友',consent:true,answers:GROUP_QUESTIONS.map(q=>q.opts[0].v),
      avatar:{...emptyDraft().avatar,mode:'qq' as const,qq:'123456',qqUrl:'https://example.test/avatar',sky:4,pxGrid:Array(676).fill('#123456')}};
    const valid=validateDraft(draft,true);
    expect(valid.answers[18]).toBe(0);expect(valid.avatar.pxGrid).toHaveLength(676);
    expect(valid.avatar).not.toHaveProperty('qq');expect(valid.avatar).not.toHaveProperty('qqUrl');
    expect(()=>validateDraft({...draft,answers:draft.answers.map((v,i)=>i===3?999:v)},true)).toThrow();
    expect(()=>validateDraft({...draft,avatar:{...draft.avatar,pxGrid:['url(x)']}},true)).toThrow();
  });
  it('strips questionnaires from cloud saves and rejects nested unsafe fields',()=>{
    expect(cleanSave({keys:[],packs:{'base:1':10},skipAnim:true,groupRoster:[{answers:[1],avatar:{qq:'123456'}}]})).toEqual({keys:[],packs:{'base:1':10},skipAnim:true});
    expect(()=>cleanSave({keys:[],skipAnim:'yes'})).toThrow();
    expect(()=>cleanSave({keys:[],packs:{'base:1':-1}})).toThrow();
    expect(()=>cleanSave({keys:[],localGroupCards:[{avatar:{qqUrl:'private'}}]})).toThrow();
    expect(()=>cleanSave({keys:[],cardWishes:{password:1}})).toThrow();
    expect(()=>cleanSave({keys:[],cardWishes:{'1:12':Number.NaN}})).toThrow();
    expect(()=>cleanSave({keys:['bad-key']})).toThrow();
    const bigKeys=Array.from({length:10_000},(_,i)=>`${1_000_000_000+i}:${i%900}`);
    const bigClean=cleanSave({keys:bigKeys,favorites:bigKeys.slice(0,200),cardWishes:{[bigKeys[0]]:3},tierCounts:[7000,2000,700,250,50]});
    expect(bigClean.keys).toHaveLength(10_000);
    expect(bigClean.tierCounts).toEqual([7000,2000,700,250,50]);
    expect(publicProjection({id:1,groupUid:1,x:Infinity,answers:[1],deterministic:{luck:0},avatar:{mode:'custom',qq:'123456'},attributes:[{name:'体质',z:2,score:90}]})).toMatchObject({id:1,x:null,avatar:{mode:'custom'},attributes:[{name:'体质',score:90}]});
    expect(publicProjection({id:1,groupUid:1,avatar:{},answers:[1]})).not.toHaveProperty('answers');
  });
  it('remaps every legacy reference without changing derived attributes/talents',()=>{
    const member={uid:1,name:'旧群友',role:'',answers:GROUP_QUESTIONS.map(q=>q.opts[0].v),avatar:{mode:'custom' as const,qq:'123456'},createdAt:1};
    const oldKey=`${GROUP_ID_BASE+1}:240`;
    const before=computeGroupCardsPure([member],groupScoringDeps).get(GROUP_ID_BASE+1)!;
    const migrated=remapLegacyGroups({groupRoster:[member],keys:[oldKey],favorites:[oldKey],pending:{cards:[oldKey]},cardWishes:{[oldKey]:1}});
    const newKey=`${GROUP_ID_BASE+500000}:240`;
    expect(migrated.keys).toEqual([newKey]);expect(migrated.favorites).toEqual([newKey]);
    expect(migrated.pending.cards).toEqual([newKey]);expect(migrated.cardWishes[newKey]).toBe(1);
    const after=computeGroupCardsPure(migrated.groupRoster,groupScoringDeps).get(GROUP_ID_BASE+500000)!;
    for(const field of ['attributes','score','tags','tier'])expect(after[field]).toEqual(before[field]);
    const renamed={...migrated.groupRoster[0],name:'改名后',avatar:{mode:'custom' as const}};
    const cosmetic=computeGroupCardsPure([renamed],groupScoringDeps).get(GROUP_ID_BASE+500000)!;
    expect(cosmetic.attributes).toEqual(before.attributes);expect(cosmetic.tier).toBe(before.tier);
  });
});
