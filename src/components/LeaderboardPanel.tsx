import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { cloud, type ApiResult } from '../sync/client';
import { formatOddsPercent } from '../core/level-odds';

type LeaderboardData = ApiResult<'readLeaderboard'>;
type LeaderboardEntry = LeaderboardData['items'][number];

const RARITY_KEYS = ['N', 'R', 'SR', 'SSR', 'UR'] as const;

function deriveTraits(entry: LeaderboardEntry): string[] {
  const tags: string[] = [];
  if (entry.urCount >= 3) tags.push('多张 UR');
  else if (entry.urCount >= 1) tags.push('持有 UR');
  if (entry.tierCounts && entry.tierCounts.every(n => n > 0)) tags.push('全稀有度');
  if (entry.hotMax >= 7) tags.push(`连红 ${entry.hotMax}`);
  if (entry.dryMax >= 8) tags.push(`连白 ${entry.dryMax}`);
  if (entry.draws >= 100 && tags.length < 3) tags.push('开包大户');
  if (entry.packKindsCount >= 10 && tags.length < 3) tags.push(`尝鲜 ${entry.packKindsCount} 种`);
  if (!tags.length && entry.draws < 10) tags.push('刚起步');
  return tags.slice(0, 3);
}

function PlayerAvatar({
  entry,
  size,
  failed,
  onFail,
}: {
  entry: LeaderboardEntry;
  size: 'lg' | 'md' | 'sm';
  failed: boolean;
  onFail: () => void;
}) {
  const initial = (entry.cardName || entry.username || '档').slice(0, 1).toUpperCase();
  const rankCls = entry.rank <= 3 ? ` rank-${entry.rank}` : '';
  return (
    <span className={`lb-avatar size-${size}${rankCls}`} aria-hidden="true">
      {entry.avatarUrl && !failed ? (
        <img src={entry.avatarUrl} alt="" loading="lazy" onError={onFail} />
      ) : (
        <span className="lb-monogram">{initial}</span>
      )}
    </span>
  );
}

function ChargePips({ charge, rank }: { charge: number; rank: number }) {
  const tone = rank <= 3 ? ` rank-${rank}` : '';
  return (
    <span className={`lb-pips${tone}`} aria-label={`当前等级进度 ${charge} / 10`}>
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} className={i < charge ? 'on' : undefined} />
      ))}
    </span>
  );
}

function RankEmblem({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <span className="lb-emblem rank-1" aria-hidden="true">
        <svg viewBox="0 0 28 20" fill="none">
          <path
            d="M2.5 16.5 1.5 6.2l6.2 4.6L14 2.4l6.3 8.4 6.2-4.6-1 10.3Z"
            fill="url(#lbCrownG)"
            stroke="#8a560c"
            strokeWidth="1.2"
            strokeLinejoin="round"
          />
          <circle cx="14" cy="2.4" r="1.7" fill="#fff5cc" stroke="#996112" strokeWidth=".9" />
          <circle cx="1.9" cy="5.8" r="1.3" fill="#ffe699" stroke="#996112" strokeWidth=".8" />
          <circle cx="26.1" cy="5.8" r="1.3" fill="#ffe699" stroke="#996112" strokeWidth=".8" />
          <defs>
            <linearGradient id="lbCrownG" x1="2" y1="2" x2="26" y2="17" gradientUnits="userSpaceOnUse">
              <stop stopColor="#fff4c4" />
              <stop offset=".45" stopColor="#f0bd4f" />
              <stop offset="1" stopColor="#b5771b" />
            </linearGradient>
          </defs>
        </svg>
      </span>
    );
  }
  if (rank === 2) {
    return (
      <span className="lb-emblem rank-2" aria-hidden="true">
        <svg viewBox="0 0 20 20" fill="none">
          <path d="M10 1.8 12.1 7.6 18.2 8 13.4 11.9 15 17.8 10 14.3 5 17.8 6.6 11.9 1.8 8 7.9 7.6Z" fill="url(#lbSilverG)" stroke="#62728d" strokeWidth="1.1" strokeLinejoin="round" />
          <defs>
            <linearGradient id="lbSilverG" x1="2" y1="2" x2="18" y2="18" gradientUnits="userSpaceOnUse">
              <stop stopColor="#ffffff" />
              <stop offset=".5" stopColor="#ced8e8" />
              <stop offset="1" stopColor="#8595b0" />
            </linearGradient>
          </defs>
        </svg>
      </span>
    );
  }
  return (
    <span className="lb-emblem rank-3" aria-hidden="true">
      <svg viewBox="0 0 20 20" fill="none">
        <path d="M10 2.2 16.8 10 10 17.8 3.2 10Z" fill="url(#lbBronzeG)" stroke="#8c5328" strokeWidth="1.15" strokeLinejoin="round" />
        <path d="M10 5.8 13.4 10 10 14.2 6.6 10Z" fill="#fff3e2" opacity=".65" />
        <defs>
          <linearGradient id="lbBronzeG" x1="3" y1="2" x2="17" y2="18" gradientUnits="userSpaceOnUse">
            <stop stopColor="#ffe5c8" />
            <stop offset=".5" stopColor="#d99a62" />
            <stop offset="1" stopColor="#9c5e2e" />
          </linearGradient>
        </defs>
      </svg>
    </span>
  );
}

function PlayerTelemetry({
  entry,
  onClose,
}: {
  entry: LeaderboardEntry;
  onClose?: () => void;
}) {
  const counts = entry.tierCounts;
  const totalTracked = counts ? counts.reduce((s, n) => s + n, 0) : 0;
  const traits = deriveTraits(entry);
  const srPlus = counts ? counts[2] + counts[3] + counts[4] : 0;
  const srPlusPct = totalTracked > 0 ? ((srPlus / totalTracked) * 100).toFixed(1) : null;

  return (
    <div className="lb-telemetry" role="region" aria-label={`${entry.username} 数值面板`}>
      <div className="lb-tel-head">
        <div className="lb-tel-title">
          <strong>{entry.username}</strong>
          <span className="lb-tel-rank">第 {entry.rank} 名 · {entry.level} 级 ({entry.charge}/10)</span>
        </div>
        <div className="lb-tel-traits">
          {traits.map(tag => (
            <span key={tag} className="lb-trait-pill">{tag}</span>
          ))}
          {onClose && (
            <button type="button" className="lb-tel-close" onClick={onClose} aria-label="收起面板">
              收起
            </button>
          )}
        </div>
      </div>

      {/* 1. 稀有度持有分布与实际出卡占比 */}
      <div className="lb-tel-block">
        <div className="lb-tel-label-row">
          <span>图鉴稀有度分布</span>
          {counts && totalTracked > 0 ? (
            <small>SR+ 占比 {srPlusPct}%（共 {totalTracked} 张）</small>
          ) : (
            <small>{entry.cardsCount > 0 ? '待该玩家下次登录同步分布' : '暂无已收录卡片'}</small>
          )}
        </div>
        {counts && totalTracked > 0 ? (
          <>
            <div className="lb-spectrum" aria-hidden="true">
              {counts.map((cnt, idx) =>
                cnt > 0 ? (
                  <i
                    key={RARITY_KEYS[idx]}
                    className={`t-${RARITY_KEYS[idx]}`}
                    style={{ flexGrow: cnt }}
                  />
                ) : null,
              )}
            </div>
            <div className="lb-tier-grid">
              {[4, 3, 2, 1, 0].map(idx => {
                const cnt = counts[idx];
                const share = totalTracked > 0 ? (cnt / totalTracked) * 100 : 0;
                const shareLabel =
                  cnt === 0 ? '0%' : share >= 10 ? `${share.toFixed(0)}%` : `${share.toFixed(1)}%`;
                return (
                  <div key={RARITY_KEYS[idx]} className={`lb-tier-cell t-${RARITY_KEYS[idx]}${cnt === 0 ? ' zero' : ''}`}>
                    <em>{RARITY_KEYS[idx]}</em>
                    <b>{cnt}</b>
                    <small>{shareLabel}</small>
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <div className="lb-tier-fallback">
            <span>UR {entry.urCount > 0 ? `≥ ${entry.urCount}` : entry.tierCountsExact ? '0' : '待同步'}</span>
            <span>SSR {entry.ssrCount > 0 ? `≥ ${entry.ssrCount}` : entry.tierCountsExact ? '0' : '待同步'}</span>
            <span>已收 {entry.cardsCount} 张</span>
          </div>
        )}
      </div>

      {/* 2. 当前等级基础包掉率 */}
      <div className="lb-tel-block">
        <div className="lb-tel-label-row">
          <span>当前 {entry.level} 级基础掉率</span>
          <small>随等级提升</small>
        </div>
        <div className="lb-odds-grid">
          {[4, 3, 2, 1, 0].map(idx => (
            <div key={RARITY_KEYS[idx]} className={`lb-odds-cell t-${RARITY_KEYS[idx]}`}>
              <em>{RARITY_KEYS[idx]}</em>
              <b>{formatOddsPercent(entry.odds[idx] ?? 0)}</b>
            </div>
          ))}
        </div>
      </div>

      {/* 3. 游玩现象数据 */}
      <div className="lb-stats-strip">
        <div>
          <span>已收卡片</span>
          <b>{entry.cardsCount}</b>
        </div>
        <div>
          <span>累计开包</span>
          <b>{entry.draws}</b>
        </div>
        <div>
          <span>已获奖杯</span>
          <b>{entry.trophiesCount}</b>
        </div>
        <div>
          <span>最长连红/连白</span>
          <b>{entry.hotMax}/{entry.dryMax}</b>
        </div>
      </div>
    </div>
  );
}

function formatGapToNext(items: LeaderboardEntry[], selfRank: number | null): string {
  if (!selfRank) return '';
  if (selfRank === 1) return '当前第一';
  const me = items[selfRank - 1];
  const prev = items[selfRank - 2];
  if (!me || !prev) return '';
  const pipGap = (prev.level - me.level) * 10 + (prev.charge - me.charge);
  if (pipGap > 0) return `距上一名差 ${pipGap} 格`;
  if (prev.cardsCount > me.cardsCount) return `距上一名差 ${prev.cardsCount - me.cardsCount} 张`;
  return '与上一名同级';
}

export function LeaderboardPanel() {
  const state = useSyncExternalStore(cloud.subscribe, cloud.getSnapshot);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [selectedUser, setSelectedUser] = useState<string | null>(null);
  const [failedAvatars, setFailedAvatars] = useState<Record<string, boolean>>({});
  const dialog = useRef<HTMLDialogElement>(null);

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      await cloud.flush().catch(() => {});
      const next = await cloud.leaderboard();
      setData(next);
    } catch (e) {
      setError((e as Error).message || '排行榜加载失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!dialog.current?.open) dialog.current?.showModal();
    void loadLeaderboard();
  }, [open, loadLeaderboard]);

  useEffect(() => {
    if (!state.user && open) {
      dialog.current?.close();
      setOpen(false);
    }
  }, [state.user, open]);

  if (!state.enabled || !state.user) return null;

  const markAvatarFailed = (username: string) => {
    setFailedAvatars(prev => (prev[username] ? prev : { ...prev, [username]: true }));
  };
  const toggleSelect = (username: string) => {
    setSelectedUser(prev => (prev === username ? null : username));
  };

  const items = data?.items ?? [];
  const topThree = items.slice(0, 3);
  const rest = items.slice(3);
  const podiumOrder =
    topThree.length === 3 ? [topThree[1], topThree[0], topThree[2]] : topThree;
  const selectedTop = topThree.find(x => x.username === selectedUser) ?? null;
  const selfEntry = data?.selfRank ? items[data.selfRank - 1] ?? null : null;
  const gapLabel = formatGapToNext(items, data?.selfRank ?? null);

  return (
    <>
      <button
        type="button"
        className="lb-entry-btn"
        id="leaderboardButton"
        onClick={() => setOpen(true)}
        aria-label="等级排行榜"
      >
        <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="1.6" y="8.2" width="3.5" height="6.2" rx="1" fill="currentColor" opacity=".78" />
          <rect x="6.25" y="3.2" width="3.5" height="11.2" rx="1" fill="currentColor" />
          <rect x="10.9" y="10" width="3.5" height="4.4" rx="1" fill="currentColor" opacity=".62" />
          <path d="M8 1 8.5 2.1 9.6 2.6 8.5 3.1 8 4.2 7.5 3.1 6.4 2.6 7.5 2.1Z" fill="#f3cf7a" />
        </svg>
        <span>排行</span>
      </button>

      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="cloud-dialog lb-dialog"
            aria-labelledby="lbDialogTitle"
            onClose={() => {
              setOpen(false);
              setSelectedUser(null);
            }}
            onClick={e => {
              if (e.target === dialog.current) dialog.current?.close();
            }}
          >
            <header className="cloud-dialog-head lb-head">
              <div className="cloud-head-title">
                <h2 id="lbDialogTitle">等级榜</h2>
                {data && (
                  <div className="lb-summary-pills">
                    <span className="cloud-status-pill">共 {data.totalUsers} 人</span>
                    {data.totalUr > 0 && (
                      <span className="lb-ur-total-pill">全服 UR {data.totalUr}</span>
                    )}
                  </div>
                )}
              </div>
              <div className="lb-head-actions">
                <button
                  type="button"
                  className={`lb-refresh-btn${loading ? ' spinning' : ''}`}
                  onClick={() => void loadLeaderboard()}
                  disabled={loading}
                  aria-label="刷新榜单"
                  title="刷新榜单"
                >
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M13.2 8A5.2 5.2 0 1 1 11.7 4.3" />
                    <path d="M12.2 1.8v2.8H9.4" />
                  </svg>
                </button>
                <button
                  type="button"
                  className="cloud-close-btn"
                  onClick={() => dialog.current?.close()}
                  aria-label="关闭"
                >
                  ×
                </button>
              </div>
            </header>

            <div className="cloud-dialog-body lb-body">
              {error && <p className="cloud-alert" role="alert">{error}</p>}

              {!data && loading && (
                <div className="lb-loading" aria-live="polite">
                  <div className="lb-skel-podium">
                    <span /><span className="tall" /><span />
                  </div>
                  <div className="lb-skel-rows">
                    <span /><span /><span />
                  </div>
                </div>
              )}

              {data && items.length === 0 && (
                <p className="lb-empty">暂无上榜记录</p>
              )}

              {data && topThree.length > 0 && (
                <>
                  <section
                    className={`lb-podium count-${topThree.length}`}
                    aria-label="前三名"
                  >
                    {podiumOrder.map(entry => {
                      const showAlias = Boolean(
                        entry.cardName && entry.cardName.toLowerCase() !== entry.username.toLowerCase(),
                      );
                      const isSelected = selectedUser === entry.username;
                      return (
                        <article
                          key={entry.username}
                          className={`lb-podium-slot rank-${entry.rank}${entry.isSelf ? ' is-self' : ''}${isSelected ? ' is-selected' : ''}`}
                        >
                          <button
                            type="button"
                            className="lb-plaque"
                            aria-expanded={isSelected}
                            onClick={() => toggleSelect(entry.username)}
                          >
                            {entry.rank === 1 && <span className="lb-plaque-sheen" aria-hidden="true" />}
                            <RankEmblem rank={entry.rank} />
                            <div className="lb-avatar-wrap">
                              <PlayerAvatar
                                entry={entry}
                                size={entry.rank === 1 ? 'lg' : 'md'}
                                failed={!!failedAvatars[entry.username]}
                                onFail={() => markAvatarFailed(entry.username)}
                              />
                              <span className={`lb-rank-medal rank-${entry.rank}`}>{entry.rank}</span>
                            </div>
                            <div className="lb-podium-name-row">
                              <strong className="lb-podium-name" title={entry.username}>
                                {entry.username}
                              </strong>
                              {entry.isSelf && <em className="lb-self-tag">我</em>}
                            </div>
                            {showAlias && (
                              <span className="lb-podium-alias" title={entry.cardName!}>
                                {entry.cardName}
                              </span>
                            )}
                            <div className="lb-podium-level">
                              <b>{entry.level} 级</b>
                              <small>{entry.charge}/10</small>
                            </div>
                            <ChargePips charge={entry.charge} rank={entry.rank} />
                            <div className="lb-podium-chips">
                              {entry.urCount > 0 && (
                                <span className="lb-mini-badge ur">
                                  UR {entry.tierCountsExact ? `×${entry.urCount}` : `≥${entry.urCount}`}
                                </span>
                              )}
                              {entry.ssrCount > 0 && (
                                <span className="lb-mini-badge ssr">
                                  SSR {entry.tierCountsExact ? `×${entry.ssrCount}` : `≥${entry.ssrCount}`}
                                </span>
                              )}
                              {entry.urCount === 0 && entry.ssrCount === 0 && (
                                <span className="lb-mini-badge odds">
                                  UR率 {formatOddsPercent(entry.odds[4] ?? 0)}
                                </span>
                              )}
                            </div>
                            <p className="lb-podium-meta">
                              <span>{entry.cardsCount} 张</span>
                              <i>·</i>
                              <span>UR {formatOddsPercent(entry.odds[4] ?? 0)}</span>
                            </p>
                          </button>
                          <div className={`lb-plinth rank-${entry.rank}`} aria-hidden="true">
                            <span>NO.{entry.rank}</span>
                          </div>
                        </article>
                      );
                    })}
                  </section>

                  {selectedTop && (
                    <PlayerTelemetry
                      entry={selectedTop}
                      onClose={() => setSelectedUser(null)}
                    />
                  )}
                </>
              )}

              {data && items.length > 0 && !selectedUser && (
                <p className="lb-tap-hint">点击任意玩家可展开掉落概率与卡池分布</p>
              )}

              {data && rest.length > 0 && (
                <ol className="lb-list" start={4} aria-label="其他排名">
                  {rest.map(entry => {
                    const showAlias = Boolean(
                      entry.cardName && entry.cardName.toLowerCase() !== entry.username.toLowerCase(),
                    );
                    const isSelected = selectedUser === entry.username;
                    return (
                      <li
                        key={entry.username}
                        className={`lb-row-wrap${entry.isSelf ? ' is-self' : ''}${isSelected ? ' is-selected' : ''}`}
                      >
                        <button
                          type="button"
                          className="lb-row"
                          aria-expanded={isSelected}
                          onClick={() => toggleSelect(entry.username)}
                        >
                          <span className="lb-row-rank">{entry.rank}</span>
                          <PlayerAvatar
                            entry={entry}
                            size="sm"
                            failed={!!failedAvatars[entry.username]}
                            onFail={() => markAvatarFailed(entry.username)}
                          />
                          <div className="lb-row-who">
                            <div className="lb-row-name-line">
                              <strong title={entry.username}>{entry.username}</strong>
                              {entry.isSelf && <em className="lb-self-tag">我</em>}
                              {entry.urCount > 0 && (
                                <span className="lb-mini-badge ur">UR×{entry.urCount}</span>
                              )}
                              {entry.ssrCount > 0 && (
                                <span className="lb-mini-badge ssr">SSR×{entry.ssrCount}</span>
                              )}
                            </div>
                            <small className="lb-row-sub">
                              {showAlias ? `${entry.cardName} · ` : ''}{entry.cardsCount} 张 · UR率 {formatOddsPercent(entry.odds[4] ?? 0)}
                            </small>
                          </div>
                          <div className="lb-row-score">
                            <span className="lb-row-lv">{entry.level} 级</span>
                            <div className="lb-row-progress">
                              <ChargePips charge={entry.charge} rank={entry.rank} />
                              <span className="lb-row-charge">{entry.charge}/10</span>
                            </div>
                          </div>
                          <span className={`lb-row-caret${isSelected ? ' open' : ''}`} aria-hidden="true">▾</span>
                        </button>
                        {isSelected && <PlayerTelemetry entry={entry} />}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            {selfEntry && data?.selfRank && (
              <footer className="lb-self-bar" aria-label="我的当前排名">
                <div className="lb-self-main">
                  <span className="lb-self-pos">第 {data.selfRank} 名</span>
                  <span className="lb-self-sep" aria-hidden="true">·</span>
                  <strong>{selfEntry.level} 级</strong>
                  <small>({selfEntry.charge}/10)</small>
                  <small className="lb-self-odds">UR {formatOddsPercent(selfEntry.odds[4] ?? 0)}</small>
                </div>
                <span className="lb-self-gap">{gapLabel}</span>
              </footer>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
