export default function Loading() {
  return (
    <main className="route-loading" role="status" aria-label="Loading page">
      <div className="route-loading-head">
        <span className="route-loading-back" />
        <div><span className="route-loading-line route-loading-title" /><span className="route-loading-line route-loading-subtitle" /></div>
      </div>
      <div className="route-loading-stats">
        <span /><span /><span /><span />
      </div>
      <div className="route-loading-content">
        <span /><span />
      </div>
      <span className="route-loading-message">Loading your workspace...</span>
    </main>
  );
}