import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="container py-4 py-md-5">
      <section className="sb-hero mb-4">
        <div className="row align-items-center g-4">
          <div className="col-lg-7">
            <span className="sb-pill mb-3" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}>
              Time-Credit Skill Exchange Platform
            </span>
            <h1 className="display-5 fw-bold mb-3" style={{ letterSpacing: '-0.025em' }}>
              Trade knowledge directly — no money required.
            </h1>
            <p className="lead mb-4" style={{ opacity: 0.9, maxWidth: '58ch' }}>
              List what you can teach and what you want to learn. SkillBridge finds reciprocal matches,
              prevents overlapping bookings with transaction-safe MySQL locking, and transfers time credits
              through an auditable double-entry wallet ledger.
            </p>
            <div className="d-flex flex-wrap gap-2">
              <Link to={user ? '/dashboard' : '/register'} className="btn btn-light fw-bold px-4 py-2 rounded-3" style={{ color: 'var(--sb-navy)' }}>
                {user ? 'Open Dashboard' : 'Create free account'}
              </Link>
              <Link to="/login" className="btn btn-outline-light fw-semibold px-4 py-2 rounded-3">
                Sign in with demo account
              </Link>
            </div>
          </div>

          <div className="col-lg-5">
            <div className="p-4 rounded-4" style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.2)' }}>
              <div className="small text-uppercase fw-bold mb-2" style={{ letterSpacing: '0.06em', opacity: 0.8 }}>
                Transparent Match Scoring (100 pts)
              </div>
              <div className="d-flex justify-content-between py-2 border-bottom border-light border-opacity-25">
                <span>Reciprocal skill compatibility</span><strong>50 pts</strong>
              </div>
              <div className="d-flex justify-content-between py-2 border-bottom border-light border-opacity-25">
                <span>Availability window overlap</span><strong>25 pts</strong>
              </div>
              <div className="d-flex justify-content-between py-2 border-bottom border-light border-opacity-25">
                <span>Proficiency &amp; target fit</span><strong>15 pts</strong>
              </div>
              <div className="d-flex justify-content-between pt-2">
                <span>Profile completeness</span><strong>10 pts</strong>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Step 1</div>
            <h5 className="fw-bold">Add teaching &amp; learning skills</h5>
            <p className="text-muted mb-0 small">
              Skills are stored in normalized MySQL junction tables with proficiency levels and unique constraints — never comma-separated strings.
            </p>
          </div>
        </div>
        <div className="col-md-4">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Step 2</div>
            <h5 className="fw-bold">Book conflict-free sessions</h5>
            <p className="text-muted mb-0 small">
              Participants lock in UTC time slots serialized by ascending row-level locks (<code className="sb-mono">SELECT ... FOR UPDATE</code>) to reject overlapping requests reliably.
            </p>
          </div>
        </div>
        <div className="col-md-4">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Step 3</div>
            <h5 className="fw-bold">Settle once &amp; leave reviews</h5>
            <p className="text-muted mb-0 small">
              Completing an accepted session atomically moves credits from learner to teacher with unique idempotency keys, then unlocks one review per participant.
            </p>
          </div>
        </div>
      </div>

      <div className="sb-card d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3">
        <div>
          <span className="sb-pill sb-pill-amber mb-2">Seeded Demo Data</span>
          <h6 className="fw-bold mb-1">Want to explore immediately?</h6>
          <p className="text-muted small mb-0">
            After running the seed script, log in with <span className="sb-mono">aarav@demo.skillbridge.local</span> or <span className="sb-mono">maya@demo.skillbridge.local</span> (password: <span className="sb-mono">DemoPassword123!</span>). Demo data only.
          </p>
        </div>
        <Link to="/login" className="btn sb-btn-primary text-nowrap">Try demo login</Link>
      </div>
    </div>
  );
}
