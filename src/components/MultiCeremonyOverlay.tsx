export function MultiCeremonyOverlay() {
  return (
    <div className="multi-ceremony" id="multiCeremony" hidden aria-hidden="true">
      <div className="mc-backdrop" />
      <div className="mc-rays" />
      <div className="mc-ring" />
      <div className="mc-core">
        <svg viewBox="0 0 64 80" fill="none" aria-hidden="true">
          <rect x="6" y="8" width="52" height="64" rx="6" stroke="currentColor" strokeWidth="2" opacity=".7" />
          <rect x="12" y="14" width="40" height="52" rx="3" stroke="currentColor" strokeWidth="1.2" opacity=".45" />
          <path d="M32 22 36.2 35.8 50 40 36.2 44.2 32 58 27.8 44.2 14 40 27.8 35.8Z" fill="currentColor" opacity=".95" />
          <circle cx="32" cy="40" r="14" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 3" opacity=".6" />
        </svg>
      </div>
      <div className="mc-slash" />
      <b className="mc-grade" id="mcGrade" />
      <button type="button" className="mc-skip" id="mcSkip">
        <span id="mcSkipLabel">跳过</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3.5 3.5 8 8l-4.5 4.5M8.5 3.5 13 8l-4.5 4.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </div>
  );
}
