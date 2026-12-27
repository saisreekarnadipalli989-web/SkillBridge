import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, EmptyState, LoadingSpinner, StatusBadge } from '../components/Common.jsx';
import { formatDateTime } from '../utils/format.js';

const STATUS_FILTERS = ['', 'REQUESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED', 'REJECTED'];

export default function SessionsPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.getSessions({ status: statusFilter, role: roleFilter })
      .then((res) => { if (active) setSessions(res); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [statusFilter, roleFilter]);

  const tz = user?.timezone || 'UTC';

  return (
    <div className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Sessions</h2>
          <p className="text-muted small mb-0">Server-enforced lifecycle: REQUESTED → ACCEPTED → COMPLETED (or REJECTED / CANCELLED).</p>
        </div>
        <Link to="/matches" className="btn sb-btn-primary btn-sm">Request new session</Link>
      </div>

      <div className="sb-card mb-3 d-flex flex-wrap gap-3 align-items-center">
        <div>
          <label className="small fw-semibold me-2">Status:</label>
          <select className="form-select form-select-sm d-inline-block w-auto" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            {STATUS_FILTERS.map((s) => <option key={s || 'ALL'} value={s}>{s || 'All statuses'}</option>)}
          </select>
        </div>
        <div>
          <label className="small fw-semibold me-2">Role:</label>
          <select className="form-select form-select-sm d-inline-block w-auto" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="">Teaching &amp; Learning</option>
            <option value="teacher">Teaching only</option>
            <option value="learner">Learning only</option>
          </select>
        </div>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />

      {loading ? (
        <LoadingSpinner label="Loading sessions..." />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="No matching sessions"
          description="No sessions match these filters yet. Head to Matches to schedule a peer session."
          actionLabel="Explore matches"
          actionTo="/matches"
        />
      ) : (
        <div className="vstack gap-2">
          {sessions.map((s) => {
            const isTeacher = s.teacherId === user.id;
            return (
              <Link key={s.id} to={`/sessions/${s.id}`} className="sb-card sb-card-hover d-flex flex-wrap justify-content-between align-items-center gap-3 text-reset">
                <div>
                  <div className="d-flex align-items-center gap-2 mb-1">
                    <span className="fw-bold fs-6">{s.skillName}</span>
                    <span className={`sb-pill ${isTeacher ? 'sb-pill-teal' : 'sb-pill-navy'}`}>
                      {isTeacher ? 'Teaching' : 'Learning'}
                    </span>
                  </div>
                  <div className="small text-muted">
                    {isTeacher ? `Learner: ${s.learnerName}` : `Teacher: ${s.teacherName}`} · {formatDateTime(s.startTime, tz)} → {formatDateTime(s.endTime, tz)} · <strong>{s.credits} credits</strong>
                  </div>
                </div>
                <StatusBadge status={s.status} />
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
