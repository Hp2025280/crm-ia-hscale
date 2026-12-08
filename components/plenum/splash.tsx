/** Plenum loading screen (whole panel) and a light placeholder for a single view. */
export function Splash() {
  return (
    <div id="splash">
      <div className="sp-logo">P</div>
      <div className="sp-bar">
        <i />
      </div>
    </div>
  );
}

export function ViewLoading() {
  return (
    <div className="ph" aria-busy="true">
      <div>
        <div className="eyebrow">&nbsp;</div>
        <h1 style={{ opacity: 0.15 }}>■■■■■■</h1>
      </div>
    </div>
  );
}
