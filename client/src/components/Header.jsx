import { Activity, Boxes, History, Webhook } from 'lucide-react';

export default function Header({ activeView, onNavigate, health }) {
  const isHealthy = health?.status === 'ok';
  const healthLabel = !health
    ? 'Checking API...'
    : isHealthy
      ? 'API & MongoDB Ready'
      : 'API Offline';

  return (
    <header className="top-header">
      <div className="header-inner">
        <button
          type="button"
          className="brand"
          onClick={() => onNavigate('buckets')}
        >
          <span className="brand-icon">
            <Webhook size={19} />
          </span>
          <span>
            <span className="brand-title">HookTrace</span>
            <span className="brand-subtitle">Webhook Inspector &amp; Replay</span>
          </span>
        </button>

        <nav className="nav-tabs" aria-label="Primary navigation">
          <button
            type="button"
            className={`nav-tab ${activeView === 'buckets' || activeView === 'inspector' ? 'active' : ''}`}
            onClick={() => onNavigate('buckets')}
          >
            <Boxes size={15} />
            Buckets
          </button>
          <button
            type="button"
            className={`nav-tab ${activeView === 'replays' ? 'active' : ''}`}
            onClick={() => onNavigate('replays')}
          >
            <History size={15} />
            Replay Logs
          </button>
        </nav>

        <div
          className={`health-pill ${!health ? '' : isHealthy ? 'ok' : 'error'}`}
          title={health?.database ? `Database: ${health.database}` : 'Checking server health'}
        >
          <span className="health-dot" />
          <Activity size={13} />
          <span>{healthLabel}</span>
        </div>
      </div>
    </header>
  );
}
