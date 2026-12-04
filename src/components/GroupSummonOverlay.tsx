export function GroupSummonOverlay() {
  return (
    <div className="grp-summon" id="groupSummon" hidden aria-hidden="true">
      <div className="gs-backdrop" />
      <div className="gs-stars" />
      <div className="gs-rays" />
      <div className="gs-orbit"><i /></div>
      <div className="gs-orbit gs-orbit-2"><i /></div>
      <div className="gs-meteor"><i /></div>
      <div className="gs-sigil">
        <div className="gs-sigil-glow" />
        <div className="gs-sigil-card">
          <svg viewBox="0 0 64 88" fill="none" aria-hidden="true">
            <rect x="4" y="4" width="56" height="80" rx="7" stroke="currentColor" strokeWidth="1.6" opacity=".82" />
            <rect x="10" y="10" width="44" height="68" rx="4" stroke="currentColor" strokeWidth="1" opacity=".46" />
            <circle cx="32" cy="44" r="15" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2.5 3" opacity=".75" />
            <path d="M32 23 36.4 39.6 53 44 36.4 48.4 32 65 27.6 48.4 11 44 27.6 39.6Z" fill="currentColor" />
          </svg>
        </div>
      </div>
      <div className="gs-slash" />
      <div className="gs-caption">
        <span className="gs-grade-pill" id="gsGradePill">✦ 星轨定格</span>
        <b className="gs-status" id="gsStatus">正在编织群友星轨…</b>
        <small className="gs-name" id="gsName" />
      </div>
      <button type="button" className="mc-skip" id="gsSkip">
        <span>跳过动画</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
