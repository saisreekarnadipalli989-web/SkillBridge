import { Navigate, NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { statusPillClass } from '../utils/format.js';

export function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="d-flex align-items-center justify-content-center py-5 text-muted gap-2" role="status">
      <div className="spinner-border spinner-border-sm text-secondary" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

export function AlertBanner({ type = 'danger', message, onDismiss }) {
  if (!message) return null;
  return (
    <div className={`alert alert-${type} d-flex justify-content-between align-items-start gap-2`} role="alert">
      <span>{message}</span>
      {onDismiss && (
        <button type="button" className="btn-close" aria-label="Close" onClick={onDismiss} />
      )}
    </div>
  );
}

export function EmptyState({ title, description, actionLabel, actionTo }) {
  return (
    <div className="sb-empty">
      <h5 className="fw-bold mb-1" style={{ color: 'var(--sb-navy)' }}>{title}</h5>
      <p className="mb-3 small">{description}</p>
      {actionLabel && actionTo && (
        <Link to={actionTo} className="btn sb-btn-primary btn-sm">
          {actionLabel}
        </Link>
      )}
    </div>
  );
}

export function StatusBadge({ status }) {
  return <span className={statusPillClass(status)}>{status}</span>;
}

export function ScoreBar({ label, value, max }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="mb-2">
      <div className="d-flex justify-content-between small mb-1">
        <span className="text-muted fw-semibold">{label}</span>
        <span className="fw-bold">{value} / {max}</span>
      </div>
      <div className="sb-score-track" aria-label={`${label}: ${value} out of ${max}`}>
        <div className="sb-score-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function RatingStars({ rating }) {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <span aria-label={`Rated ${rating} out of 5`} style={{ color: '#d97706', letterSpacing: '1px' }}>
      {'★'.repeat(Math.max(0, Math.min(5, rounded)))}
      <span style={{ color: '#cbd5e1' }}>{'★'.repeat(Math.max(0, 5 - rounded))}</span>
    </span>
  );
}

export function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner label="Checking your session..." />;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export function Navbar() {
  const { user, logout } = useAuth();
  const navClass = ({ isActive }) => `nav-link sb-nav-link${isActive ? ' active' : ''}`;

  return (
    <nav className="navbar navbar-expand-lg sb-navbar sticky-top">
      <div className="container">
        <Link className="navbar-brand sb-brand" to={user ? '/dashboard' : '/'}>
          <span className="sb-brand-mark">SB</span>
          SkillBridge
        </Link>
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#sbNav"
          aria-controls="sbNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="sbNav">
          {user ? (
            <>
              <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-1 ms-lg-3">
                <li className="nav-item"><NavLink className={navClass} to="/dashboard">Dashboard</NavLink></li>
                <li className="nav-item"><NavLink className={navClass} to="/matches">Matches</NavLink></li>
                <li className="nav-item"><NavLink className={navClass} to="/sessions">Sessions</NavLink></li>
                <li className="nav-item"><NavLink className={navClass} to="/wallet">Wallet</NavLink></li>
                <li className="nav-item"><NavLink className={navClass} to="/reviews">Reviews</NavLink></li>
                <li className="nav-item"><NavLink className={navClass} to="/messages">Messages</NavLink></li>
                <li className="nav-item"><NavLink className={navClass} to="/onboarding">Skills & Profile</NavLink></li>
              </ul>
              <div className="d-flex align-items-center gap-2">
                <span className="small text-muted d-none d-xl-inline">{user.name}</span>
                <button type="button" className="btn sb-btn-outline btn-sm" onClick={logout}>
                  Log out
                </button>
              </div>
            </>
          ) : (
            <div className="ms-auto d-flex gap-2">
              <Link to="/login" className="btn sb-btn-outline btn-sm">Log in</Link>
              <Link to="/register" className="btn sb-btn-primary btn-sm">Get started</Link>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
}
