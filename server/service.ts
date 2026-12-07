import type Database from 'better-sqlite3';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { cleanSave, emptyDraft, publicProjection, validateDraft, object, withdrawnGroupCard, type GroupDraft, type OwnCard, type PublicCard } from '../src/core/cloud-contract';
import { computeGroupCardsPure, hashNormal, strHash32 } from '../src/core/group-psychometrics';
import { groupScoringDeps } from '../src/core/group-scoring';
import { levelOdds } from '../src/core/level-odds';
import { normalizeBirthdayToZodiac } from '../src/core/zodiac';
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
  saveConditional(owner: string, known?: { timeline?: string; generation?: string; revision?: number }, currentTimeline?: string) {
    if (known?.timeline && known.timeline === currentTimeline && known.generation && known.revision !== undefined) {
      const meta = this.db.prepare('SELECT generation,revision,schema_version,deleted FROM player_saves WHERE owner_id=?').get(owner) as any;
      if (!meta) return null;
      if (!meta.deleted && meta.generation === known.generation && meta.revision === known.revision) {
        return { generation: meta.generation, revision: meta.revision, schemaVersion: meta.schema_version, payload: null, unchanged: true as const };
      }
    }
    return this.save(owner);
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
  migrateBirthdaysToZodiac() {
    return this.db.transaction(() => {
      const rows = this.db
        .prepare('SELECT id, uid, source, draft, published FROM group_members')
        .all() as Array<{ id: string; uid: number; source: string | null; draft: string; published: number }>;
      const upd = this.db.prepare('UPDATE group_members SET source=?, draft=? WHERE id=?');
      let updatedMembers = 0;
      let needsPoolRebuild = false;

      for (const row of rows) {
        let changed = false;
        let sourceStr = row.source;
        let draftStr = row.draft;

        if (sourceStr) {
          const parsed = JSON.parse(sourceStr) as Record<string, any>;
          if (typeof parsed.birthday === 'string') {
            const next = normalizeBirthdayToZodiac(parsed.birthday);
            if (next !== parsed.birthday) {
              parsed.birthday = next;
              sourceStr = JSON.stringify(parsed);
              changed = true;
              if (row.published) needsPoolRebuild = true;
            }
          }
        }
        if (draftStr) {
          const parsed = JSON.parse(draftStr) as Record<string, any>;
          if (typeof parsed.birthday === 'string') {
            const next = normalizeBirthdayToZodiac(parsed.birthday);
            if (next !== parsed.birthday) {
              parsed.birthday = next;
              draftStr = JSON.stringify(parsed);
              changed = true;
            }
          }
        }
        if (changed) {
          upd.run(sourceStr, draftStr, row.id);
          updatedMembers += 1;
        }
      }

      if (!needsPoolRebuild) {
        const cardRows = this.db.prepare('SELECT card FROM group_cards').all() as Array<{ card: string }>;
        for (const cr of cardRows) {
          const card = JSON.parse(cr.card) as Record<string, any>;
          if (!card.withdrawn && typeof card.birthday === 'string') {
            if (normalizeBirthdayToZodiac(card.birthday) !== card.birthday) {
              needsPoolRebuild = true;
              break;
            }
          }
        }
      }

      if (needsPoolRebuild) {
        const projections = computeGroupCardsPure(this.roster(), groupScoringDeps);
        this.rebuildPool(projections);
      }

      return {
        updatedMembers,
        poolRebuilt: needsPoolRebuild,
        poolRevision: this.state().pool_revision,
      };
    }).immediate();
  }
  recomputePublishedPool() {
    this.migrateBirthdaysToZodiac();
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
          if (Array.isArray(payload.tierCounts) && payload.tierCounts.length === 5 && chosen.tier >= 0 && chosen.tier < 5) {
            payload.tierCounts[chosen.tier] = (Number(payload.tierCounts[chosen.tier]) || 0) + 1;
          }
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
  leaderboard(viewerId: string) {
    const rows = this.db.prepare(`
      SELECT
        ua.user_id,
        ua.username,
        ps.payload,
        ps.deleted,
        qb.qq AS bound_qq,
        qb.bound_at AS qq_bound_at,
        gc.card AS group_card
      FROM user_accounts ua
      LEFT JOIN player_saves ps ON ps.owner_id = ua.user_id
      LEFT JOIN user_qq_bindings qb ON qb.user_id = ua.user_id
      LEFT JOIN group_members gm ON gm.owner_id = ua.user_id AND gm.published = 1
      LEFT JOIN group_cards gc ON gc.uid = gm.uid
    `).all() as Array<{
      user_id: string;
      username: string;
      payload: string | null;
      deleted: number | null;
      bound_qq: string | null;
      qq_bound_at: number | null;
      group_card: string | null;
    }>;

    const groupTierById = new Map<number, number>();
    for (const r of this.db.prepare('SELECT card FROM group_cards').all() as Array<{ card: string }>) {
      try {
        const c = JSON.parse(r.card);
        if (Number.isInteger(c?.id) && Number.isInteger(c?.tier) && c.tier >= 0 && c.tier <= 4) {
          groupTierById.set(c.id, c.tier);
        }
      } catch {}
    }
    const UR_STEPS = [1, 3, 6];
    const SSR_STEPS = [1, 5, 15, 25];

    const entries = rows.map(row => {
      let save: any = null;
      if (row.payload && !row.deleted) {
        try { save = JSON.parse(row.payload); } catch { save = null; }
      }
      const rawLv = save?.level?.lv;
      const rawCharge = save?.level?.charge;
      const level = Number.isSafeInteger(rawLv) && rawLv >= 1 ? rawLv : 1;
      const charge = Number.isInteger(rawCharge) && rawCharge >= 0 && rawCharge < 10 ? rawCharge : 0;
      const keys: string[] = Array.isArray(save?.keys) ? save.keys : [];
      const cardsCount = keys.length;
      const draws = Number.isSafeInteger(save?.draws) && save.draws >= 0 ? save.draws : 0;

      const rawTiers = save?.tierCounts;
      const hasValidTiers =
        Array.isArray(rawTiers) &&
        rawTiers.length === 5 &&
        rawTiers.every((n: unknown) => Number.isSafeInteger(n) && (n as number) >= 0);
      const tierSum = hasValidTiers ? (rawTiers as number[]).reduce((s, n) => s + n, 0) : 0;

      let tierCounts: [number, number, number, number, number] | null = null;
      let tierCountsExact = false;
      if (hasValidTiers && (cardsCount === 0 ? tierSum === 0 : tierSum > 0)) {
        tierCounts = [rawTiers[0], rawTiers[1], rawTiers[2], rawTiers[3], rawTiers[4]];
        tierCountsExact = true;
      } else if (cardsCount === 0) {
        tierCounts = [0, 0, 0, 0, 0];
        tierCountsExact = true;
      }

      const trophySeen = save?.trophy?.seen && typeof save.trophy.seen === 'object' ? save.trophy.seen : {};
      const trophyN = save?.trophy?.n && typeof save.trophy.n === 'object' ? save.trophy.n : {};
      const trophiesCount = Object.values(trophySeen).reduce<number>(
        (sum, v) => sum + (Number.isSafeInteger(v) && (v as number) > 0 ? (v as number) : 0),
        0,
      );
      const packKindsCount = Array.isArray(save?.trophy?.kinds) ? save.trophy.kinds.length : 0;
      const hotMax = Number.isSafeInteger(trophyN.hotMax) && trophyN.hotMax >= 0 ? trophyN.hotMax : 0;
      const dryMax = Number.isSafeInteger(trophyN.dryMax) && trophyN.dryMax >= 0 ? trophyN.dryMax : 0;

      let urCount = tierCounts ? tierCounts[4] : 0;
      let ssrCount = tierCounts ? tierCounts[3] : 0;
      if (!tierCounts) {
        let groupUr = 0;
        let groupSsr = 0;
        for (const k of keys) {
          const id = Number(String(k).split(':')[0]);
          const gt = groupTierById.get(id);
          if (gt === 4) groupUr++;
          else if (gt === 3) groupSsr++;
        }
        const urRung = Number.isInteger(trophySeen.ur) ? trophySeen.ur : 0;
        const ssrRung = Number.isInteger(trophySeen.ssr) ? trophySeen.ssr : 0;
        urCount = Math.max(groupUr, urRung > 0 ? UR_STEPS[Math.min(urRung, UR_STEPS.length) - 1] : 0);
        ssrCount = Math.max(groupSsr, ssrRung > 0 ? SSR_STEPS[Math.min(ssrRung, SSR_STEPS.length) - 1] : 0);
      }

      let cardName: string | null = null;
      let cardTier: number | null = null;
      if (row.group_card) {
        try {
          const parsed = JSON.parse(row.group_card);
          if (typeof parsed?.name === 'string' && parsed.name.trim()) cardName = parsed.name.trim();
          if (Number.isInteger(parsed?.tier) && parsed.tier >= 0 && parsed.tier <= 4) cardTier = parsed.tier;
        } catch {}
      }

      const avatarUrl = row.bound_qq
        ? `/api/leaderboard/avatar/${encodeURIComponent(row.username)}?v=${row.qq_bound_at ?? 0}`
        : null;

      return {
        username: row.username,
        cardName,
        cardTier,
        level,
        charge,
        cardsCount,
        draws,
        tierCounts,
        tierCountsExact,
        urCount,
        ssrCount,
        odds: levelOdds(level),
        trophiesCount,
        packKindsCount,
        hotMax,
        dryMax,
        avatarUrl,
        isSelf: row.user_id === viewerId,
      };
    });

    entries.sort((a, b) =>
      (b.level - a.level)
      || (b.charge - a.charge)
      || (b.cardsCount - a.cardsCount)
      || (b.draws - a.draws)
      || a.username.toLowerCase().localeCompare(b.username.toLowerCase()),
    );

    let selfRank: number | null = null;
    let totalUr = 0;
    const items = entries.map((entry, idx) => {
      const rank = idx + 1;
      if (entry.isSelf) selfRank = rank;
      totalUr += entry.urCount;
      return { rank, ...entry };
    });

    return {
      totalUsers: items.length,
      totalUr,
      maxLevel: items[0]?.level ?? 1,
      selfRank,
      updatedAt: Date.now(),
      items,
    };
  }
  lookupLeaderboardAvatarQq(username: string): string | null {
    const row = this.db.prepare(`
      SELECT qb.qq
      FROM user_accounts ua
      JOIN user_qq_bindings qb ON qb.user_id = ua.user_id
      WHERE ua.username = ? COLLATE NOCASE
    `).get(username) as { qq: string } | undefined;
    return row?.qq ?? null;
  }
  prune() {
    const oldDay = cnyDayKey(Date.now() - 14 * 86400_000);
    this.db.prepare('DELETE FROM auth_budgets WHERE rowid IN (SELECT rowid FROM auth_budgets WHERE started_at<? LIMIT 1000)').run(Date.now()-86400_000);
    this.db.prepare('DELETE FROM sync_events WHERE seq IN (SELECT seq FROM sync_events WHERE created_at<? LIMIT 1000)').run(Date.now() - 86400_000);
    this.db.prepare('DELETE FROM mutation_receipts WHERE rowid IN (SELECT rowid FROM mutation_receipts WHERE created_at<? LIMIT 1000)').run(Date.now() - 7 * 86400_000);
    this.db.prepare('DELETE FROM bot_daily_draws WHERE day_key<?').run(oldDay);
  }
}
