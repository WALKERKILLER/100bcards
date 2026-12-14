import { describe, expect, it } from 'vitest';
import {
  HOK_ID_BASE,
  HOK_LUCK_CAP,
  HOK_SHARDS_BY_TIER,
  HOK_SKIN_COUNT,
  HOK_SKINS,
  applyHokDrawOutcome,
  computeHokTrophyStats,
  defaultHokState,
  drawHokSkin,
  getHokPersonById,
  getHokUrSkins,
  hasAllFiveHokLanes,
  hokCardKey,
  hokPersonId,
  hokShopCost,
  hokSkinToPerson,
  isHokId,
  redeemHokCrystal,
  redeemHokShopOffer,
  refreshHokShop,
  sanitizeHokState,
} from '../hok-pack';
import { hokNeed } from '../market-rules';

describe('hok-pack core mechanics', () => {
  it('maps all 728 skins to valid numeric card keys inside HOK_ID_BASE namespace', () => {
    expect(HOK_SKIN_COUNT).toBe(728);
    expect(getHokUrSkins().length).toBeGreaterThanOrEqual(40);
    const seen = new Set<string>();
    for (const skin of HOK_SKINS) {
      const pid = hokPersonId(skin.heroId, skin.skinIndex);
      expect(isHokId(pid)).toBe(true);
      const key = hokCardKey(skin);
      expect(/^\d{1,12}:0$/.test(key)).toBe(true);
      expect(seen.has(key)).toBe(false);
      seen.add(key);
      const person = hokSkinToPerson(skin);
      expect(person.isHok).toBe(true);
      expect(person.attributes).toHaveLength(6);
      expect(person.wish.length).toBeGreaterThan(4);
    }
    expect(isHokId(HOK_ID_BASE - 1)).toBe(false);
    expect(getHokPersonById(hokPersonId(106, 3))?.name).toBe('天鹅之梦');
  });

  it('triggers quality upgrade (品质跃迁) to a higher-tier skin of the same hero when proc hits', () => {
    // Force R tier (weights=[0,1,0,0,0]) and upgradeChance=1
    const res = drawHokSkin([0, 1, 0, 0, 0], () => 0.1, 1);
    expect(res.upgradedFrom).not.toBeNull();
    expect(res.skin.tier).toBeGreaterThan(res.upgradedFrom!.fromTier);
    expect(res.person.hokSkin.heroId).toBe(res.skin.heroId);
  });

  it('converts duplicate skins into shards and awards an Honor Crystal every 60 draws', () => {
    const sampleUr = getHokUrSkins()[0];
    const sampleSr = HOK_SKINS.find((s) => s.tier === 2)!;
    const owned = new Set([hokCardKey(sampleUr)]);

    // Start at 58 luck -> 2 draws should hit 60 -> +1 crystal, luck resets to 0
    const start = { ...defaultHokState(), luck: HOK_LUCK_CAP - 2 };
    const outcome = applyHokDrawOutcome(
      start,
      [
        { skin: sampleUr, upgradedFrom: null }, // duplicate UR -> +30 shards
        { skin: sampleSr, upgradedFrom: { fromName: 'test', fromTier: 1, fromTag: '勇者' } }, // new SR -> 0 shards
      ],
      owned,
    );

    expect(outcome.shardsGained).toBe(HOK_SHARDS_BY_TIER[4]);
    expect(outcome.crystalsGained).toBe(1);
    expect(outcome.upgradeCount).toBe(1);
    expect(outcome.nextState.shards).toBe(30);
    expect(outcome.nextState.luck).toBe(0);
    expect(outcome.nextState.crystals).toBe(1);
    expect(outcome.outcomes[0].isNew).toBe(false);
    expect(outcome.outcomes[1].isNew).toBe(true);
  });

  it('refreshes 4 unowned shard-shop offers and redeems both shard shop & Honor Crystal UR', () => {
    const owned = new Set<string>();
    const refreshed = refreshHokShop({ ...defaultHokState(), shards: 200, crystals: 1 }, '3m#100', owned, () => 0.25);
    expect(refreshed.shopOffers).toHaveLength(4);
    const firstSkin = getHokPersonById(refreshed.shopOffers[0])!.hokSkin;
    const cost = hokShopCost(firstSkin);

    const shopRedeemed = redeemHokShopOffer(refreshed, 0, owned);
    expect(shopRedeemed).not.toBeNull();
    expect(shopRedeemed!.nextState.shards).toBe(200 - cost);
    expect(shopRedeemed!.nextState.shopClaimed).toEqual([0]);
    // Double redeem is blocked
    expect(redeemHokShopOffer(shopRedeemed!.nextState, 0, owned)).toBeNull();

    // Crystal self-select UR
    const targetUr = getHokUrSkins()[0];
    const urPid = hokPersonId(targetUr.heroId, targetUr.skinIndex);
    const urRedeemed = redeemHokCrystal(shopRedeemed!.nextState, urPid, owned);
    expect(urRedeemed).not.toBeNull();
    expect(urRedeemed!.nextState.crystals).toBe(0);
    expect(urRedeemed!.skin.tier).toBe(4);
    // Non-UR rejected
    expect(redeemHokCrystal({ ...defaultHokState(), crystals: 1 }, refreshed.shopOffers[0], owned)).toBeNull();
  });

  it('sanitizes persisted HOK state and unlocks first milestone at Lv.1', () => {
    expect(hokNeed({})).toBe(1);
    expect(hokNeed({ hokClaimLevel: 1 })).toBe(10);
    expect(hokNeed({ hokClaimLevel: 10 })).toBe(20);

    const clean = sanitizeHokState({ shards: -5, luck: 99, crystals: 2, shopSlot: '3m#1', shopOffers: [123, hokPersonId(106, 3)], shopClaimed: [0, 9] });
    expect(clean.shards).toBe(0);
    expect(clean.luck).toBe(HOK_LUCK_CAP - 1);
    expect(clean.crystals).toBe(2);
    expect(clean.shopOffers).toEqual([hokPersonId(106, 3)]);
    expect(clean.shopClaimed).toEqual([0]);
  });

  it('computes all 12 Honor of Kings trophy metrics accurately', () => {
    // Pick a 1-skin hero (影 558) + representative UR/couple/zodiac/esports/collab skins across all 5 lanes
    const sampleSkins = [
      HOK_SKINS.find((s) => s.heroId === 558)!, // 影 (1 skin total -> triggers heroFull=1)
      HOK_SKINS.find((s) => s.heroId === 106 && s.name === '天鹅之梦')!, // 中路 UR
      HOK_SKINS.find((s) => s.heroId === 106 && s.name === '纯白花嫁')!, // 中路 情侣
      HOK_SKINS.find((s) => s.heroId === 109 && s.name === '愿照·众生和')!, // 中路 蛇年限定
      HOK_SKINS.find((s) => s.heroId === 123 && s.name === '怒海麟威')!, // 对抗路 FMVP
      HOK_SKINS.find((s) => s.heroId === 112 && s.name === '江户川柯南')!, // 发育路 UR + 柯南联动
      HOK_SKINS.find((s) => s.heroId === 505 && s.name === '拾光映像')!, // 游走 UR
    ];
    const keys = [...sampleSkins.map(hokCardKey), '12345:240']; // mix with regular human card
    const stats = computeHokTrophyStats(keys);
    expect(stats.total).toBe(sampleSkins.length);
    expect(stats.heroFull).toBe(1);
    expect(stats.heroMax).toBe(2); // 小乔 has 2
    expect(stats.laneMin).toBe(1); // all 5 lanes covered at least once
    expect(stats.ur).toBe(3);
    expect(stats.couple).toBeGreaterThanOrEqual(1);
    expect(stats.zodiac).toBeGreaterThanOrEqual(1);
    expect(stats.esports).toBeGreaterThanOrEqual(1);
    expect(stats.collab).toBeGreaterThanOrEqual(1);
    expect(hasAllFiveHokLanes(sampleSkins)).toBe(true);
    expect(hasAllFiveHokLanes(sampleSkins.slice(0, 4))).toBe(false);
  });
});
