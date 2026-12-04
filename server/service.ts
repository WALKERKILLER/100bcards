import type Database from 'better-sqlite3';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { cleanSave, emptyDraft, publicProjection, validateDraft, object, withdrawnGroupCard, type GroupDraft, type OwnCard, type PublicCard } from '../src/core/cloud-contract';
import { computeGroupCardsPure, hashNormal, strHash32 } from '../src/core/group-psychometrics';
import { groupScoringDeps } from '../src/core/group-scoring';
import { GROUP_ABILITIES, GROUP_ID_BASE } from '../src/data/group-questions';
import { BASE_ABILITIES } from '../src/data/abilities.js';
import { conflict, DomainError } from './db';

const GROUP_TIER_WEIGHTS = [1.0, 1.05, 0.85, 0.55, 0.28];
const cnyDayKey = (now = Date.now()) => new Date(now + 8 * 3600_000).toISOString().slice(0, 10);
function resolveTagNames(card: PublicCard) {
  return (card.tags || []).map((tag: { i: number; tier: number }) => {
    const name =
      tag.i >= 10000
        ? GROUP_ABILITIES[tag.i - 10000]?.name
        : BASE_ABILITIES[tag.i]?.name;
    return { name: name || '未知天赋', tier: tag.tier };
  });
}

export class Service {
  constructor(readonly db: Database.Database, private onEvent?: () => void) {}
  state() { return this.db.prepare('SELECT timeline,pool_revision FROM server_state WHERE id=1').get() as { timeline: string; pool_revision: number }; }
  assertTimeline(value: unknown) { if (value !== this.state().timeline) conflict(); }
  event(owner: string | null, kind: string, revision: number) {
    this.db.prepare('INSERT INTO sync_events(owner_id,kind,revision,created_at) VALUES (?,?,?,?)').run(owner, kind, revision, Date.now());
    if (this.onEvent) queueMicrotask(() => this.onEvent?.());
  }
  cursor() { return `${this.state().timeline}:${(this.db.prepare('SELECT coalesce(max(seq),0) AS seq FROM sync_events').get() as any).seq}`; }
  authBudget(key:string,max:number) {
    const now=Date.now();
    return this.db.transaction(()=>{
      const old=this.db.prepare('SELECT started_at,count FROM auth_budgets WHERE key=?').get(key) as any;
      if(old&&now-old.started_at<60_000&&old.count>=max)return false;
      this.db.prepare(`INSERT INTO auth_budgets VALUES (?,?,1) ON CONFLICT(key) DO UPDATE SET
        started_at=CASE WHEN ?-started_at>=60000 THEN ? ELSE started_at END,
        count=CASE WHEN ?-started_at>=60000 THEN 1 ELSE count+1 END`).run(key,now,now,now,now);
      return true;
    }).immediate();
  }
  cachedReceipt(owner: string, operation: string, body: any) {
    this.assertTimeline(body.timeline);
    if (typeof body.mutationId !== 'string' || !/^[\w-]{16,80}$/.test(body.mutationId)) throw new DomainError(422, '请求标识无效');
    const hash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const old = this.db.prepare('SELECT hash,result FROM mutation_receipts WHERE owner_id=? AND operation=? AND mutation_id=?').get(owner, operation, body.mutationId) as any;
    if (old) {
      if (hash !== old.hash) throw new DomainError(422, '请求标识不能重复用于不同修改');
      return JSON.parse(old.result);
    }
    return undefined;
  }
  receipt(owner: string, operation: string, body: any, work: () => any) {
    const cached=this.cachedReceipt(owner,operation,body);
    if(cached!==undefined)return cached;
    const hash=createHash('sha256').update(JSON.stringify(body)).digest('hex');
    const result = work();
    this.db.prepare('INSERT INTO mutation_receipts VALUES (?,?,?,?,?,?)').run(owner, operation, body.mutationId, hash, JSON.stringify(result), Date.now());
    return result;
  }
  save(owner: string) {
    const row = this.db.prepare('SELECT * FROM player_saves WHERE owner_id=?').get(owner) as any;
    return row ? { generation: row.generation, revision: row.revision, schemaVersion: row.schema_version, payload: row.payload ? JSON.parse(row.payload) : null } : null;
  }
  writeSave(owner: string, body: any, reset = false) {
    const payload = reset ? null : cleanSave(body.payload);
    if (body.schemaVersion !== 1) throw new DomainError(422, '存档版本不支持');
    return this.db.transaction(() => this.receipt(owner, reset ? 'reset-save' : 'save', body, () => {
      const old = this.save(owner);
      if (old ? old.revision !== body.expectedRevision || old.generation !== body.generation : body.expectedRevision !== 0 || body.generation != null) conflict();
      const generation = reset || !old ? randomUUID() : old.generation;
      const revision = (old?.revision ?? 0) + 1;
      const updatedAt=Date.now();
      this.db.prepare(`INSERT INTO player_saves VALUES (?,?,?,?,?,?,?) ON CONFLICT(owner_id) DO UPDATE SET generation=excluded.generation,revision=excluded.revision,schema_version=excluded.schema_version,payload=excluded.payload,deleted=excluded.deleted,updated_at=excluded.updated_at`)
        .run(owner, generation, revision, 1, payload ? JSON.stringify(payload) : null, reset ? 1 : 0, updatedAt);
      this.event(owner, 'save.changed', revision);
      return { generation, revision, schemaVersion: 1, updatedAt };
    })).immediate();
  }
  member(owner: string) { return this.db.prepare('SELECT * FROM group_members WHERE owner_id=?').get(owner) as any; }
  own(owner: string): OwnCard | null {
    const r = this.member(owner);
    if (!r) return null;
    const card = this.db.prepare('SELECT card FROM group_cards WHERE uid=?').get(r.uid) as any;
    return { id: r.id, uid: r.uid, memberRevision: r.member_revision, draftRevision: r.draft_revision,
      baseMemberRevision: r.base_revision, published: !!r.published, source: r.source ? JSON.parse(r.source) : null,
      draft: JSON.parse(r.draft), card: card ? JSON.parse(card.card) : null };
  }
  draft(owner: string, body: any, discard = false) {
    this.assertTimeline(body.timeline);
    return this.db.transaction(() => {
      let row = this.member(owner);
      if (!row) {
        if (body.expectedDraftRevision !== 0 || (body.baseMemberRevision ?? 0) !== 0) conflict();
        const seed = randomUUID();
        const deterministic = { luck: hashNormal(seed), flavor: Array.from({ length: 6 }, (_, i) => 0.015 + strHash32(`${seed}:${i}`) % 16 / 1000), talent: strHash32(seed) };
        this.db.prepare('INSERT INTO group_members(id,owner_id,draft,deterministic,created_at) VALUES (?,?,?,?,?)')
          .run(randomUUID(), owner, JSON.stringify(emptyDraft()), JSON.stringify(deterministic), Date.now());
        row = this.member(owner);
      }
      if (row.draft_revision !== body.expectedDraftRevision || row.member_revision !== body.baseMemberRevision) conflict();
      let draft = discard ? (row.source ? JSON.parse(row.source) : emptyDraft()) : JSON.parse(row.draft);
      if (!discard) {
        if (!object(body.patch)) throw new DomainError(422, '草稿修改无效');
        const allowed = ['name','role','wish','birthday','mbti','avatar','consent','questionnaireVersion'];
        for (const key of Object.keys(body.patch)) {
          if (allowed.includes(key)) draft[key] = body.patch[key];
          else if (key !== 'answerChanges') throw new DomainError(422, '草稿字段不支持');
        }
        if (body.patch.answerChanges !== undefined) {
          if (!Array.isArray(body.patch.answerChanges) || body.patch.answerChanges.length > 20) throw new DomainError(422, '答案修改无效');
          const seen = new Set();
          for (const change of body.patch.answerChanges) {
            if (!object(change) || !Number.isInteger(change.questionId) || change.questionId < 1 || change.questionId > 20 || seen.has(change.questionId)) throw new DomainError(422, '题目标识无效');
            seen.add(change.questionId); draft.answers[change.questionId - 1] = change.optionValue;
          }
        }
      }
      draft = validateDraft(draft);
      this.db.prepare('UPDATE group_members SET draft=?,draft_revision=draft_revision+1,base_revision=member_revision WHERE owner_id=?').run(JSON.stringify(draft), owner);
      this.event(owner, 'group-card.private.changed', row.draft_revision + 1);
      return this.own(owner)!;
    }).immediate();
  }
  roster(candidate?: { uid: number; draft: GroupDraft; published: boolean }) {
    const rows = this.db.prepare('SELECT * FROM group_members WHERE published=1 ORDER BY uid').all() as any[];
    const members = candidate ? rows.filter(r => r.uid !== candidate.uid) : rows;
    if (candidate?.published) members.push({ ...this.db.prepare('SELECT * FROM group_members WHERE uid=?').get(candidate.uid) as any, source: JSON.stringify(candidate.draft) });
    return members.sort((a, b) => a.uid - b.uid).map(r => ({ ...JSON.parse(r.source), uid: r.uid, createdAt: r.created_at, deterministic: JSON.parse(r.deterministic) }));
  }
  preview(owner: string, body: any) {
    this.assertTimeline(body.timeline);
    const row = this.member(owner);
    if (!row || row.draft_revision !== body.expectedDraftRevision) conflict();
    const draft = validateDraft(JSON.parse(row.draft), true);
    const cards = computeGroupCardsPure(this.roster({ uid: row.uid, draft, published: true }), groupScoringDeps);
    return { card: publicProjection(cards.get(GROUP_ID_BASE + row.uid)!), poolRevision: this.state().pool_revision };
  }
  publish(owner: string, body: any, withdraw = false) {
    const operation=withdraw?'withdraw':'publish';
    const cached=this.cachedReceipt(owner,operation,body);if(cached!==undefined)return cached;
    const initial=this.member(owner);
    if(!initial||initial.member_revision!==body.expectedMemberRevision||initial.draft_revision!==body.expectedDraftRevision)conflict();
    const draft=withdraw?JSON.parse(initial.source??initial.draft):validateDraft(JSON.parse(initial.draft),true);
    const poolRevision=this.state().pool_revision;
    const roster=this.roster({uid:initial.uid,draft,published:!withdraw});
    if(roster.length>500)throw new DomainError(422,'卡池已达到当前容量上限');
    const projections=computeGroupCardsPure(roster,groupScoringDeps);
    return this.db.transaction(() => this.receipt(owner, operation, body, () => {
      const r = this.member(owner);
      if (!r || r.member_revision !== body.expectedMemberRevision || r.draft_revision !== body.expectedDraftRevision || r.base_revision !== r.member_revision || this.state().pool_revision!==poolRevision) conflict();
      if (!!r.published === !withdraw && (withdraw || r.source === JSON.stringify(draft))) return this.own(owner);
      const revision = r.member_revision + 1;
      this.db.prepare('UPDATE group_members SET source=?,published=?,member_revision=?,base_revision=? WHERE owner_id=?')
        .run(JSON.stringify(draft), withdraw ? 0 : 1, revision, revision, owner);
      this.rebuildPool(projections);
      this.event(owner, 'group-card.private.changed', revision);
      return this.own(owner);
    })).immediate();
  }
  rebuildPool(cards: Map<number,Record<string,unknown>>) {
    const put = this.db.prepare('INSERT INTO group_cards VALUES (?,?) ON CONFLICT(uid) DO UPDATE SET card=excluded.card');
    for (const [id, card] of cards) put.run(id - GROUP_ID_BASE, JSON.stringify(publicProjection(card)));
    for (const row of this.db.prepare('SELECT uid FROM group_members WHERE published=0 AND member_revision>0').all() as { uid: number }[]) {
      put.run(row.uid, JSON.stringify(withdrawnGroupCard(row.uid)));
    }
    this.db.prepare('UPDATE server_state SET pool_revision=pool_revision+1 WHERE id=1').run();
    this.event(null, 'pool.changed', this.state().pool_revision);
  }
  recomputePublishedPool() {
    const projections = computeGroupCardsPure(this.roster(), groupScoringDeps);
    return this.db.transaction(() => {
      this.rebuildPool(projections);
      const summary = [...projections.values()].map((c) => ({
        uid: Number(c.groupUid),
        name: String(c.name ?? ''),
        tier: Number(c.tier ?? 0),
        score: Number(c.score ?? 0),
      }));
      return { poolRevision: this.state().pool_revision, count: summary.length, cards: summary };
    }).immediate();
  }
  pool() { return this.db.transaction(() => ({
    timeline: this.state().timeline, revision: this.state().pool_revision,
    cards: (this.db.prepare('SELECT card FROM group_cards ORDER BY uid').all() as any[]).map(x => JSON.parse(x.card)),
  }))(); }
  drawBotGroupCards(userId: string, username: string, count: number, dailyLimit: number, drawAll = false) {
    return this.db.transaction(() => {
      const now = Date.now();
      const dayKey = cnyDayKey(now);
      const quotaRow = this.db
        .prepare('SELECT used_count AS usedCount FROM bot_daily_draws WHERE user_id=? AND day_key=?')
        .get(userId, dayKey) as { usedCount: number } | undefined;
      const usedToday = quotaRow?.usedCount ?? 0;
      const remainingBefore = Math.max(0, dailyLimit - usedToday);
      const cards = (this.db.prepare('SELECT card FROM group_cards ORDER BY uid').all() as { card: string }[])
        .map((r) => JSON.parse(r.card) as PublicCard)
        .filter((c) => !c.withdrawn);
      if (!cards.length) {
        return { status: 'empty_pool' as const, username, dayKey, dailyLimit, usedToday, remaining: remainingBefore, poolSize: 0, saveRevision: null, drawn: [] };
      }
      if (remainingBefore <= 0) {
        return { status: 'quota_exhausted' as const, username, dayKey, dailyLimit, usedToday, remaining: 0, poolSize: cards.length, saveRevision: null, drawn: [] };
      }
      const requested = drawAll ? remainingBefore : count;
      if (requested > remainingBefore) {
        return { status: 'quota_exceeded' as const, username, dayKey, dailyLimit, usedToday, remaining: remainingBefore, poolSize: cards.length, saveRevision: null, drawn: [] };
      }
      const oldSave = this.save(userId);
      const payload = oldSave?.payload
        ? structuredClone(oldSave.payload)
        : { keys: [], favorites: [], draws: 0, packs: { 'base:1': 10 }, baseLimited: true };
      if (!Array.isArray(payload.keys)) payload.keys = [];
      const ownedSet = new Set<string>(payload.keys);
      const drawn: Array<{ card: PublicCard; isNew: boolean; tagsResolved: Array<{ name: string; tier: number }> }> = [];
      let addedAny = false;
      for (let step = 0; step < requested; step++) {
        let totalWeight = 0;
        const weights = cards.map((card) => {
          const key = `${card.id}:${card.age}`;
          const tierWeight = GROUP_TIER_WEIGHTS[card.tier] ?? 1;
          const weight = tierWeight * (ownedSet.has(key) ? 1 : 1.8);
          totalWeight += weight;
          return weight;
        });
        let pick = (randomInt(0, 1_000_000) / 1_000_000) * totalWeight;
        let chosen = cards[cards.length - 1];
        for (let i = 0; i < cards.length; i++) {
          pick -= weights[i];
          if (pick < 0) {
            chosen = cards[i];
            break;
          }
        }
        const key = `${chosen.id}:${chosen.age}`;
        const isNew = !ownedSet.has(key);
        if (isNew) {
          ownedSet.add(key);
          payload.keys.push(key);
          addedAny = true;
        }
        drawn.push({ card: chosen, isNew, tagsResolved: resolveTagNames(chosen) });
      }
      let saveRevision = oldSave?.revision ?? null;
      if (addedAny || !oldSave?.payload) {
        const cleaned = cleanSave(payload);
        const generation = oldSave?.generation ?? randomUUID();
        const nextRevision = (oldSave?.revision ?? 0) + 1;
        this.db.prepare(`INSERT INTO player_saves VALUES (?,?,?,?,?,?,?)
          ON CONFLICT(owner_id) DO UPDATE SET generation=excluded.generation,revision=excluded.revision,schema_version=excluded.schema_version,payload=excluded.payload,deleted=0,updated_at=excluded.updated_at`)
          .run(userId, generation, nextRevision, 1, JSON.stringify(cleaned), 0, now);
        this.event(userId, 'save.changed', nextRevision);
        saveRevision = nextRevision;
      }
      const nextUsed = usedToday + requested;
      this.db.prepare(`INSERT INTO bot_daily_draws(user_id,day_key,used_count,updated_at) VALUES (?,?,?,?)
        ON CONFLICT(user_id,day_key) DO UPDATE SET used_count=excluded.used_count,updated_at=excluded.updated_at`)
        .run(userId, dayKey, nextUsed, now);
      return {
        status: 'ok' as const,
        username,
        dayKey,
        dailyLimit,
        usedToday: nextUsed,
        remaining: Math.max(0, dailyLimit - nextUsed),
        poolSize: cards.length,
        saveRevision,
        drawn,
      };
    }).immediate();
  }
  prune() {
    const oldDay = cnyDayKey(Date.now() - 14 * 86400_000);
    this.db.prepare('DELETE FROM auth_budgets WHERE rowid IN (SELECT rowid FROM auth_budgets WHERE started_at<? LIMIT 1000)').run(Date.now()-86400_000);
    this.db.prepare('DELETE FROM sync_events WHERE seq IN (SELECT seq FROM sync_events WHERE created_at<? LIMIT 1000)').run(Date.now() - 86400_000);
    this.db.prepare('DELETE FROM mutation_receipts WHERE rowid IN (SELECT rowid FROM mutation_receipts WHERE created_at<? LIMIT 1000)').run(Date.now() - 7 * 86400_000);
    this.db.prepare('DELETE FROM bot_daily_draws WHERE day_key<?').run(oldDay);
  }
}
