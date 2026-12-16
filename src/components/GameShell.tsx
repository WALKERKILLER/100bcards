import { GroupSummonOverlay } from './GroupSummonOverlay';
import { MultiCeremonyOverlay } from './MultiCeremonyOverlay';
import { AccountPanel } from './AccountPanel';
import { LeaderboardPanel } from './LeaderboardPanel';
import { ChristmasEasterEgg } from './ChristmasEasterEgg';

const STAR_PATH_SMALL = 'M8 1 9.9 6.1 15 8 9.9 9.9 8 15 6.1 9.9 1 8 6.1 6.1Z';
const STAR_PATH_SINGLE = 'M8 1.2 9.9 6.1 14.8 8 9.9 9.9 8 14.8 6.1 9.9 1.2 8 6.1 6.1Z';
const STAR_PATH_MULTI = 'M8 .8 10.1 5.9 15.2 8 10.1 10.1 8 15.2 5.9 10.1 .8 8 5.9 5.9Z';

export function GameShell() {
  return (
    <>
      <canvas id="sky" aria-hidden="true" />
      <div className="dim" id="dim" aria-hidden="true" />
      <div className="ur-rays" id="rays" aria-hidden="true"><i /></div>
      <div className="beat-pulse" id="beat" aria-hidden="true" />
      <button type="button" className="trophy-banner" id="trophyBanner" hidden />
      <div className="level-splash" id="levelSplash" aria-hidden="true" />
      <div className="level-block" id="levelBlock" hidden />
      <div className="level-dialog" id="levelDialog" role="dialog" aria-modal="true" aria-label="升级" hidden>
        <div className="lu-panel" id="levelDialogBody" />
      </div>

      <div className="frame" id="frame">
        <header className="topbar">
          <AccountPanel />
          <div className="topbar-actions">
            <LeaderboardPanel />
            <button type="button" className="group-entry-btn" id="groupEntryButton" aria-label="群友限定问卷">
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d={STAR_PATH_SMALL} fill="currentColor" />
              </svg>
              <span id="groupEntryLabel">录入群友</span>
              <i id="groupEntryCount" hidden>0</i>
            </button>
          </div>
          <nav className="tools" aria-label="游戏菜单">
            <button type="button" className="icon-button" id="soundButton" aria-label="关闭音效" title="关闭音效" />
          </nav>
        </header>

        <main>
          <section id="homeView" aria-labelledby="gameTitle">
            <div className="intro">
              <h1 id="gameTitle"><span className="number">1 in&nbsp;</span>100 Billion</h1>
              <p className="tagline" id="gameTagline">Draw one of every human who ever lived!</p>
            </div>

            <div className="level-row" id="levelRow">
              <b className="level-num" id="levelNum" />
              <button type="button" className="level-info" id="levelInfo" aria-label="抽卡几率">i</button>
              <div className="level-bar" id="levelBar" aria-hidden="true" />
              <button type="button" className="level-chest" id="levelChest" aria-label="宝箱">
                <svg viewBox="0 0 32 30" aria-hidden="true">
                  <defs>
                    <linearGradient id="chE" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#3f3270" />
                      <stop offset=".6" stopColor="#241c47" />
                      <stop offset="1" stopColor="#140f28" />
                    </linearGradient>
                    <linearGradient id="chL" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#6a57a8" />
                      <stop offset=".6" stopColor="#3a2d6c" />
                      <stop offset="1" stopColor="#2a2052" />
                    </linearGradient>
                    <linearGradient id="chG" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#fff3c4" />
                      <stop offset=".3" stopColor="#f1c75e" />
                      <stop offset=".65" stopColor="#b07a26" />
                      <stop offset="1" stopColor="#f3d27a" />
                    </linearGradient>
                    <linearGradient id="chJ" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0" stopColor="#ffe1f6" />
                      <stop offset=".4" stopColor="#c08bff" />
                      <stop offset="1" stopColor="#5a2bd8" />
                    </linearGradient>
                    <radialGradient id="chH" cx=".5" cy=".5" r=".5">
                      <stop offset="0" stopColor="#ffe9a6" stopOpacity=".9" />
                      <stop offset="1" stopColor="#ffe9a6" stopOpacity="0" />
                    </radialGradient>
                  </defs>
                  <ellipse className="ch-halo" cx="16" cy="16" rx="16" ry="14" fill="url(#chH)" />
                  <ellipse cx="16" cy="27.6" rx="12" ry="1.2" fill="#221b25" opacity=".2" />
                  <path d="M3.500 15h25v8.900a2.600 2.600 0 0 1-2.600 2.600H6.100a2.600 2.600 0 0 1-2.600-2.600z" fill="url(#chE)" stroke="url(#chG)" strokeWidth=".9" />
                  <path d="M8.600 15v11.500M23.400 15v11.500" stroke="url(#chG)" strokeWidth="1.500" />
                  <path d="M3.500 23.600v.3a2.600 2.600 0 0 0 2.600 2.600h1.600M28.500 23.600v.3a2.600 2.600 0 0 1-2.600 2.600h-1.600" fill="none" stroke="url(#chG)" strokeWidth="1.700" strokeLinecap="round" />
                  <g className="ch-lid">
                    <path d="M3.500 15v-3.100C3.500 8.600 8.500 6.500 16 6.500s12.500 2.100 12.500 5.400V15z" fill="url(#chL)" stroke="url(#chG)" strokeWidth=".9" strokeLinejoin="round" />
                    <path d="M8.600 7.800V15M23.400 7.800V15" stroke="url(#chG)" strokeWidth="1.500" />
                    <path d="M5.600 10.600c2.200-1.600 5.200-2.400 8.400-2.500" fill="none" stroke="#ffffff66" strokeWidth=".9" strokeLinecap="round" />
                    <path d="M3.200 15h25.600" stroke="url(#chG)" strokeWidth="1.700" strokeLinecap="round" />
                  </g>
                  <circle cx="16" cy="16.400" r="3.600" fill="url(#chG)" />
                  <path d="M16 13.700l2.100 2.500-2.100 3-2.100-3z" fill="url(#chJ)" />
                  <path d="M16 14.500l.9 1.100-.9.7-.9-.7z" fill="#fff" opacity=".8" />
                </svg>
                <i className="chest-badge" id="chestBadge" hidden />
              </button>
            </div>

            <div className="stage" id="stage">
              <canvas id="ribbons" aria-hidden="true" />
              <div className="halo" aria-hidden="true" />
              <div className="orbit" aria-hidden="true"><i /></div>
              <div className="orbit second" aria-hidden="true"><i /></div>
              <b className="pile-count" id="pileCount" hidden />
              <div className="pack-shadow" />
              <div className="pack-wrap" id="packWrap">
                <canvas id="pack3d" aria-hidden="true" />
                <button type="button" className="pouch" id="pouch" aria-label="点击开包，或向右拖动封口">
                  <span className="mouth" aria-hidden="true" />
                  <i className="hint" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="tray-wrap" id="trayWrap" hidden>
              <button type="button" className="tray-nav prev" id="trayPrev" hidden disabled aria-label="向左查看卡包" title="向左查看卡包">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M10.2 3.4 5.6 8l4.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <div className="tray-shell" id="trayShell">
                <div className="tray" id="tray" role="list" aria-label="我的卡包" />
              </div>
              <button type="button" className="tray-nav next" id="trayNext" hidden disabled aria-label="向右查看卡包" title="向右查看卡包">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M5.8 3.4 10.4 8l-4.6 4.6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>

            <div className="draw-row" id="drawRow">
              <button type="button" className="draw-btn" id="drawSingle">
                <span className="draw-btn-main">
                  <svg className="draw-btn-star" viewBox="0 0 16 16" aria-hidden="true">
                    <path d={STAR_PATH_SINGLE} fill="currentColor" />
                  </svg>
                  <b id="drawSingleTitle">单抽</b>
                </span>
                <span className="draw-cost" id="drawSingleCost" />
              </button>
              <button type="button" className="draw-btn multi" id="drawMany">
                <span className="draw-sheen" aria-hidden="true" />
                <span className="draw-badge" id="drawManyBadge">✦ 10连</span>
                <span className="draw-btn-main">
                  <svg className="draw-btn-star" viewBox="0 0 16 16" aria-hidden="true">
                    <path d={STAR_PATH_MULTI} fill="currentColor" />
                  </svg>
                  <b id="drawManyTitle">十连抽</b>
                </span>
                <span className="draw-cost" id="drawManyCost" />
              </button>
            </div>

            <div className="draw-prefs" id="drawPrefs">
              <button
                type="button"
                className="skip-switch"
                id="skipAnimToggle"
                role="switch"
                aria-checked="false"
                aria-label="单抽跳过动画"
              >
                <svg className="skip-switch-ico" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                <span id="skipAnimLabel">跳过动画</span>
                <i className="skip-track" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="cold-pill"
                id="coldStreakPill"
                hidden
                aria-label="当前连开 N 状态与破冰概率说明"
              />
            </div>
            <button
              type="button"
              className="hok-dock"
              id="hokDock"
              hidden
              aria-label="打开王者皮肤碎片商店与荣耀水晶兑换"
            />
          </section>

          <section className="result" id="resultView" hidden aria-label="抽到的人生档案">
            <div className="result-bar">
              <button type="button" className="back" id="resultBack">
                <span data-icon="back" />
                <span id="resultBackLabel">返回开包</span>
              </button>
              <span className="result-progress" id="resultProgress" hidden />
              <div className="result-bar-right">
                <button
                  type="button"
                  className="skip-switch compact"
                  id="resultSkipToggle"
                  role="switch"
                  aria-checked="false"
                  aria-label="单抽跳过动画"
                  hidden
                >
                  <svg className="skip-switch-ico" viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span id="resultSkipLabel">跳过动画</span>
                  <i className="skip-track" aria-hidden="true" />
                </button>
                <button type="button" className="icon-button favorite" id="favoriteButton" data-icon="heart" aria-label="收藏档案" aria-pressed="false" />
              </div>
            </div>
            <p className="past-line" id="pastLine" hidden />
            <div className="result-notice" id="resultNotice" hidden role="status" aria-live="polite" />
            <div className="card-stage" id="cardStage">
              <div className="pool" aria-hidden="true"><i /><i /><i /></div>
              <div className="aura" aria-hidden="true" />
              <div className="card-stack" id="cardStack" aria-hidden="true" />
              <article className="card" id="personCard" />
            </div>
            <div className="share-row" id="shareRow" hidden>
              <button type="button" className="share-button" id="shareButton" />
            </div>
            <div className="cta-row">
              <button type="button" className="primary" id="againButton">
                <span className="lead" data-icon="star" />
                <span id="againLabel">下一包</span>
                <span className="again-dots" id="againDots" aria-hidden="true" />
                <span className="arrow" data-icon="arrow" />
              </button>
            </div>
          </section>

          <section className="binder multi" id="multiView" hidden aria-labelledby="multiTitle">
            <div className="multi-head">
              <div className="multi-head-left">
                <h2 id="multiTitle">
                  <span id="multiTitleText">十连结果</span>
                  <span className="multi-tag" id="multiTag" />
                </h2>
              </div>
              <button type="button" className="multi-skip-btn" id="multiSkip" hidden>
                <span id="multiSkipLabel">全部揭晓</span>
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            </div>
            <div className="multi-summary" id="multiSummary" />
            <div className="multi-grid" id="multiList" />
            <div className="multi-actions" id="multiActions">
              <button type="button" className="draw-btn" id="multiHome">
                <span className="draw-btn-main"><b id="multiHomeTitle">返回主页</b></span>
                <span className="draw-cost" id="multiHomeSub" />
              </button>
              <button type="button" className="draw-btn multi" id="multiAgain">
                <span className="draw-sheen" aria-hidden="true" />
                <span className="draw-badge" id="multiAgainBadge" hidden>✦ 10连</span>
                <span className="draw-btn-main">
                  <svg className="draw-btn-star" viewBox="0 0 16 16" aria-hidden="true">
                    <path d={STAR_PATH_MULTI} fill="currentColor" />
                  </svg>
                  <b id="multiAgainLabel">再抽十连</b>
                </span>
                <span className="draw-cost" id="multiAgainCost" />
              </button>
            </div>
          </section>

          <section className="market" id="marketView" hidden aria-labelledby="marketTitle">
            <h2 id="marketTitle">市场</h2>
            <div className="market-free" id="marketFree" />
            <div className="market-bar"><p className="market-timer" id="marketTimer" /></div>
            <div className="market-grid" id="marketGrid" />
          </section>

          <section className="market trophy" id="trophyView" hidden aria-labelledby="trophyTitle">
            <h2 id="trophyTitle">奖杯<span className="trophy-count" id="trophyCount" /></h2>
            <div className="binder-tabs trophy-tabs" id="trophyTabs" role="tablist" aria-label="奖杯分类">
              <button type="button" data-trophy-tab="all" aria-pressed="true">全部</button>
              <button type="button" data-trophy-tab="classic" aria-pressed="false">经典</button>
              <button type="button" data-trophy-tab="hok" aria-pressed="false">王者</button>
            </div>
            <div className="trophy-list" id="trophyList" />
          </section>

          <section className="binder" id="binderView" hidden aria-labelledby="binderTitle">
            <h2 id="binderTitle">图鉴</h2>
            <p id="binderCount" />
            <div className="binder-tabs">
              <button type="button" id="allTab" aria-pressed="true">全部</button>
              <button type="button" id="favoritesTab" aria-pressed="false">已收藏</button>
            </div>
            <div className="binder-search" id="binderSearchWrap" role="search">
              <svg className="binder-search-icon" viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="8.8" cy="8.8" r="5.6" fill="none" stroke="currentColor" strokeWidth="1.8" />
                <path d="m13.1 13.1 4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                type="search"
                id="binderSearch"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                enterKeyHint="search"
                placeholder="检索姓名、职业、地区、天赋、年代或编号…"
                aria-label="检索图鉴卡片"
              />
              <span className="binder-search-stat" id="binderSearchStat" hidden aria-live="polite" />
              <button type="button" className="binder-search-clear" id="binderSearchClear" hidden aria-label="清空检索" title="清空检索">
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="m4.5 4.5 7 7m0-7-7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </button>
            </div>
            <div className="binder-filter-dock" id="binderFilterDock">
              <div className="binder-cat-rail" id="binderCatFilter" role="tablist" aria-label="图鉴一级分类" />
              <div className="binder-sub-rail" id="binderSubFilter" role="group" aria-label="图鉴二级分类" hidden />
            </div>
            <div className="tier-filter" id="tierFilter" />
            <div id="binderList" className="binder-list" />
            <nav className="pager" id="binderPager" hidden aria-label="翻页" />
          </section>

          <section id="groupView" hidden aria-labelledby="groupViewTitle">
            <div className="grp-top">
              <button type="button" className="back" id="groupBack">
                <span data-icon="back" />
                <span id="groupBackLabel">返回</span>
              </button>
              <div className="grp-top-right" id="groupTopRight">
                <span className="grp-title-badge">✦ 群友限定包</span>
                <button type="button" className="grp-admin-lock" id="groupAdminBtn" aria-label="管理员入口">
                  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="7" width="10" height="7" rx="1.6" />
                    <path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" />
                  </svg>
                  <span>管理员</span>
                </button>
              </div>
            </div>
            <div id="groupBody" />
          </section>
        </main>

        <footer id="sharedDock" className="shared-dock">
          <nav className="home-entries" aria-label="入口">
            <button type="button" className="entry selected" id="homeButton" aria-current="page">
              <span className="entry-icon" data-entry="home" />
              <span>主页</span>
            </button>
            <button type="button" className="entry" id="binderButton">
              <span className="entry-icon" data-entry="binder" />
              <span>图鉴</span>
            </button>
            <button type="button" className="entry" id="trophyButton">
              <span className="entry-icon" data-entry="trophy" />
              <span>奖杯</span>
            </button>
            <button type="button" className="entry" id="marketButton">
              <span className="entry-icon" data-entry="market" />
              <span>市场</span>
            </button>
          </nav>
          <div className="home-foot">
            <div className="foot-left">
              <button type="button" className="about-button" id="aboutButton" aria-label="About" />
              <button type="button" className="about-button" id="dataButton" aria-label="存档数据" />
              <button type="button" className="lang-button" id="langButton" aria-label="语言" />
              <button type="button" className="multi-switch" id="multiSwitch" role="switch" aria-checked="true" aria-label="连抽">
                <span id="multiSwitchText">连抽</span>
                <i />
              </button>
            </div>
            <p className="counter" id="homeCount" />
            <button type="button" className="lang-button gift-button" id="giftButton" aria-label="礼物">
              <span className="gift-color-icon" data-entry="gift" />
              <span>礼物</span>
            </button>
          </div>
        </footer>
      </div>

      <MultiCeremonyOverlay />
      <GroupSummonOverlay />
      <ChristmasEasterEgg />
      <button type="button" className="single-skip" id="singleSkipBtn" hidden aria-label="跳过当前动画">
        <span id="singleSkipLabel">跳过</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      <div className="flash" id="flash" aria-hidden="true" />
      <div className="ur-splash" id="urSplash" aria-hidden="true"><i /><u /><b>UR</b></div>
      <canvas id="fx" aria-hidden="true" />
      <dialog id="dialog" {...({ closedby: 'any' } as Record<string, string>)} aria-labelledby="dialogTitle">
        <div className="dialog-head"><h2 id="dialogTitle" tabIndex={-1} /></div>
        <div className="dialog-body" id="dialogBody" />
      </dialog>
      <dialog id="hokDialog" className="hok-dialog" {...({ closedby: 'any' } as Record<string, string>)} aria-labelledby="hokDialogTitle">
        <div className="hok-vault-hero">
          <div className="hok-vault-frame" aria-hidden="true" />
          <div className="hok-dialog-head">
            <div className="hok-vault-brand">
              <span className="hok-vault-emblem-ring" aria-hidden="true">
                <img id="hokDialogEmblem" className="hok-vault-emblem" alt="" />
              </span>
              <div className="hok-dialog-title-wrap">
                <div className="hok-dialog-title-row">
                  <h2 id="hokDialogTitle" tabIndex={-1}>王者夺宝 · 珍宝阁</h2>
                  <span className="hok-vault-collection" id="hokDialogCollection" />
                </div>
                <p className="hok-dialog-sub" id="hokDialogSub" />
              </div>
            </div>
            <button type="button" className="hok-dialog-close" id="hokDialogClose" aria-label="关闭">×</button>
          </div>
          <div className="hok-currency-strip" id="hokCurrencyStrip" />
        </div>
        <div className="hok-dialog-tabs" role="tablist" aria-label="王者兑换栏目">
          <button type="button" role="tab" id="hokTabShop" className="hok-tab" aria-selected="true">碎片商店</button>
          <button type="button" role="tab" id="hokTabCrystal" className="hok-tab" aria-selected="false">荣耀水晶自选 UR</button>
        </div>
        <div className="hok-dialog-body" id="hokDialogBody" />
      </dialog>
    </>
  );
}
