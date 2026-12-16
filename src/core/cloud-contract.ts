import { GROUP_QUESTIONS, MBTI_LIST, STUDIO_SKINS, STUDIO_HAIRS, STUDIO_CLOTHS,
  STUDIO_HEADS, STUDIO_BODIES, STUDIO_HATS, STUDIO_ITEMS, STUDIO_SCENES, STUDIO_SKIES } from '../data/group-questions';
import type { GroupAvatar } from './types';
import { ATTRIBUTE_NAMES, TOTAL_POPULATION } from './group-scoring';
import { GROUP_ID_BASE } from '../data/group-questions';
import { normalizeBirthdayToZodiac } from './zodiac';

export const QUESTIONNAIRE_VERSION = 1;
export class DataError extends Error {}
export const LOCAL_GROUP_UID = 500_000;
export type GameSave = Record<string, any>;
export type PublicCard = Record<string, any> & { id: number; groupUid: number };
export interface GroupDraft {
  questionnaireVersion: number;
  name: string; role: string; wish: string; birthday: string; mbti: string;
  answers: (number | null)[];
  avatar: GroupAvatar;
  consent: boolean;
}
export interface OwnCard {
  id: string; uid: number; memberRevision: number; draftRevision: number; baseMemberRevision: number;
  published: boolean; source: GroupDraft | null; draft: GroupDraft; card: PublicCard | null;
}
export interface SaveHead { generation: string; revision: number; schemaVersion: number; payload: GameSave | null; unchanged?: boolean; }
export interface Bootstrap {
  timeline: string; cursor: string; poolRevision: number;
  user: { id: string; name: string; username: string; qq: string | null; qqBoundAt: number | null; qqAvatarUrl: string | null } | null;
  admin: boolean; save: SaveHead | null;
}
export interface Pool { timeline: string; revision: number; cards: PublicCard[]; }
export function withdrawnGroupCard(uid:number): PublicCard {
  return {id:GROUP_ID_BASE+uid,groupUid:uid,isGroup:true,withdrawn:true,name:'已撤回的群友',role:'',wish:'',
    place:'群友限定',nation:'群友限定',region:'东亚',profile:'chinaModern',art:'modern',era:'',birth:2000,month:0,year:2026,
    age:240,maxAge:240,life:null,remaining:null,birthday:'',mbti:'',
    attributes:ATTRIBUTE_NAMES.map(name=>({name,score:1,rank:TOTAL_POPULATION,scoreRank:TOTAL_POPULATION,tier:0})),
    tags:[],tier:0,score:0,x:null,avatar:{mode:'custom',scene:'modern',sky:0}};
}
export const emptyDraft = (): GroupDraft => ({
  questionnaireVersion: QUESTIONNAIRE_VERSION, name: '', role: '', wish: '', birthday: '', mbti: '',
  answers: Array(20).fill(null), consent: false,
  avatar: { mode: 'custom', female: false, skin: '#ffe0c4', head: 'short', hair: '#2a2228',
    body: 'shirt', cloth: '#3d528c', hat: '', glasses: false, item: 'book', scene: 'modern', sky: 0 },
});
export function object(value: unknown): value is Record<string, any> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function validateDraft(value: unknown, complete = false): GroupDraft {
  if (!object(value) || value.questionnaireVersion !== QUESTIONNAIRE_VERSION) throw new DataError('问卷版本不匹配，请刷新后检查答案');
  const text = (key: string, max: number) => {
    if (typeof value[key] !== 'string' || value[key].length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value[key])) throw new DataError('档案字段无效');
    return value[key].trim();
  };
  const name = text('name', 20), role = text('role', 16), wish = text('wish', 48), rawBirthday = text('birthday', 20), mbti = text('mbti', 4);
  const birthday = complete ? normalizeBirthdayToZodiac(rawBirthday) : rawBirthday;
  if (mbti && !(MBTI_LIST as readonly string[]).includes(mbti)) throw new DataError('MBTI 无效');
  if (!Array.isArray(value.answers) || value.answers.length !== 20) throw new DataError('问卷答案格式无效');
  const answers = value.answers.map((v, i) => {
    if (v === null && !complete) return null;
    if (!GROUP_QUESTIONS[i].opts.some((o) => o.v === v)) throw new DataError('请完成所有题目并检查选项');
    return v as number;
  });
  if (!object(value.avatar)) throw new DataError('形象数据无效');
  const a = value.avatar;
  if (!['custom', 'qq'].includes(a.mode)) throw new DataError('形象模式无效');
  const avatar: GroupAvatar = { mode: a.mode };
  const palettes: Record<string, readonly string[]> = {
    skin: STUDIO_SKINS, hair: STUDIO_HAIRS, cloth: STUDIO_CLOTHS,
    head: STUDIO_HEADS.map(x => x[0]), body: STUDIO_BODIES.map(x => x[0]),
    hat: STUDIO_HATS.map(x => x[0]), item: STUDIO_ITEMS.map(x => x[0]), scene: STUDIO_SCENES.map(x => x[0]),
  };
  for (const [key, allowed] of Object.entries(palettes)) {
    if (a[key] !== undefined) {
      if (!allowed.includes(a[key])) throw new DataError('形象选项无效');
      (avatar as any)[key] = a[key];
    }
  }
  if (a.sky !== undefined) {
    if (!STUDIO_SKIES.some(([value])=>value===a.sky)) throw new DataError('天色无效');
    avatar.sky = a.sky;
  }
  for (const key of ['female', 'glasses'] as const) {
    if (a[key] !== undefined && typeof a[key] !== 'boolean') throw new DataError('形象选项无效');
    avatar[key] = a[key] ?? false;
  }
  if (a.pxGrid != null) {
    if (!Array.isArray(a.pxGrid) || a.pxGrid.length !== 676 || a.pxGrid.some((c: unknown) =>
      c !== null && (typeof c !== 'string' || !/^#[\da-f]{6}$/i.test(c)))) throw new DataError('像素头像格式无效');
    avatar.pxGrid = a.pxGrid;
  }
  if (complete && (!name || value.consent !== true)) throw new DataError('请填写昵称并同意云端处理与公开授权');
  if (complete && a.mode === 'qq' && !avatar.pxGrid) throw new DataError('头像尚未固化为像素图，请本地上传图片或选择自己捏脸后再发布');
  // Source identifiers are intentionally omitted from all cloud DTOs.
  return { questionnaireVersion: QUESTIONNAIRE_VERSION, name, role, wish, birthday, mbti, answers, avatar, consent: value.consent === true };
}
const SAVE_FIELDS = new Set(['keys','favorites','pending','draws','sound','skipAnim','guideSeen','wishHistory','cardWishes','drama','packs','baseLimited','chests','pity','pitySR','urPity','currentPack','market','gifted','pastLives','nameOverrides','freeUsed','giftDay','trophy','level','parked','localGroupCards','tierCounts','hok','xmasClaimYear']);
const FORBIDDEN_SAVE_KEYS = new Set(['__proto__','prototype','constructor','qq','qqUrl','answers','deterministic','password','token','session']);
const textEncoder = new TextEncoder();
function isValidCardKey(k: unknown): k is string {
  if (typeof k !== 'string') return false;
  const len = k.length;
  if (len < 3 || len > 17) return false;
  let colon = -1;
  for (let i = 0; i < len; i++) {
    const c = k.charCodeAt(i);
    if (c === 58) {
      if (colon !== -1) return false;
      colon = i;
    } else if (c < 48 || c > 57) {
      return false;
    }
  }
  return colon >= 1 && colon <= 12 && len - colon - 1 >= 1 && len - colon - 1 <= 4;
}
export function cleanSaveWithJson(value: unknown): { save: GameSave; json: string } {
  if (!object(value)) throw new DataError('存档格式无效');
  const result: GameSave = {};
  for (const key in value) {
    if (Object.prototype.hasOwnProperty.call(value, key) && SAVE_FIELDS.has(key)) {
      result[key] = value[key];
    }
  }
  const keys = result.keys;
  if (!Array.isArray(keys) || keys.length > 100_000) throw new DataError('卡片列表无效');
  for (let i = 0; i < keys.length; i++) {
    if (!isValidCardKey(keys[i])) throw new DataError('卡片列表无效');
  }
  const walk = (v: any, depth: number) => {
    if (depth > 16 || (typeof v === 'string' && v.length > 100_000) || (typeof v === 'number' && !Number.isFinite(v))) {
      throw new DataError('存档内容超出限制');
    }
    if (!v || typeof v !== 'object') return;
    if (Array.isArray(v)) {
      for (let i = 0; i < v.length; i++) walk(v[i], depth + 1);
      return;
    }
    for (const k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
      if (FORBIDDEN_SAVE_KEYS.has(k)) throw new DataError('存档含不允许上传的字段');
      walk(v[k], depth + 1);
    }
  };
  for (const key in result) {
    if (!Object.prototype.hasOwnProperty.call(result, key) || key === 'keys') continue;
    const child = result[key];
    if (key === 'favorites' && Array.isArray(child)) {
      for (let i = 0; i < child.length; i++) {
        const item = child[i];
        if (typeof item === 'string') {
          if (item.length > 100_000) throw new DataError('存档内容超出限制');
        } else {
          walk(item, 2);
        }
      }
      continue;
    }
    if (key === 'cardWishes' && object(child)) {
      for (const k in child) {
        if (!Object.prototype.hasOwnProperty.call(child, k)) continue;
        if (FORBIDDEN_SAVE_KEYS.has(k)) throw new DataError('存档含不允许上传的字段');
        const v = child[k];
        if (typeof v === 'number') {
          if (!Number.isFinite(v)) throw new DataError('存档内容超出限制');
        } else {
          walk(v, 2);
        }
      }
      continue;
    }
    walk(child, 1);
  }
  const serialized = JSON.stringify(result);
  if (serialized.length > 2_000_000 || (serialized.length > 650_000 && textEncoder.encode(serialized).length > 2_000_000)) {
    throw new DataError('存档过大，已保留本地进度，请先导出备份');
  }
  for (const key of ['draws','chests']) if (result[key] !== undefined && (!Number.isSafeInteger(result[key]) || result[key] < 0)) throw new DataError('存档数值无效');
  if (result.skipAnim !== undefined && typeof result.skipAnim !== 'boolean') throw new DataError('存档选项无效');
  if (result.tierCounts !== undefined && (!Array.isArray(result.tierCounts) || result.tierCounts.length !== 5 || result.tierCounts.some(v => !Number.isSafeInteger(v) || v < 0))) throw new DataError('稀有度统计无效');
  if (result.packs && (!object(result.packs) || Object.values(result.packs).some(v => !Number.isSafeInteger(v) || v < 0))) throw new DataError('库存无效');
  return { save: result, json: serialized };
}
export function cleanSave(value: unknown): GameSave {
  return cleanSaveWithJson(value).save;
}
export function publicProjection(card: Record<string, any>): PublicCard {
  const fields=['id','isGroup','groupUid','name','role','place','nation','region','profile','era','birth','month','year','age','life','remaining','maxAge','female','birthday','mbti','wish','wishKind','wishId','attributes','tags','x','score','tier','art','withdrawn'];
  const rest=Object.fromEntries(fields.filter(k=>card[k]!==undefined).map(k=>[k,card[k]]));
  const avatar = { ...card.avatar };
  delete avatar.qq; delete avatar.qqUrl;
  const attributes=(card.attributes||[]).map(({z:_internal,...a}:any)=>a);
  return { ...rest, id: card.id, groupUid: card.groupUid, x:Number.isFinite(card.x)?card.x:null,attributes,avatar };
}
