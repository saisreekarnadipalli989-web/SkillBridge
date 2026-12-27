import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, EmptyState, LoadingSpinner, RatingStars, StatusBadge } from '../components/Common.jsx';
import { formatDateTime } from '../utils/format.js';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.getDashboard()
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <LoadingSpinner label="Loading your dashboard..." />;
  if (error) return <div className="container py-4"><AlertBanner message={error} /></div>;
  if (!data) return null;

  const tz = user?.timezone || 'UTC';

  return (
    <div className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Welcome back, {user?.name}</h2>
          <p className="text-muted small mb-0">Live overview from MySQL — displaying times in {tz}.</p>
        </div>
        <div className="d-flex gap-2">
          <Link to="/onboarding" className="btn sb-btn-outline btn-sm">Edit skills &amp; slots</Link>
          <Link to="/matches" className="btn sb-btn-primary btn-sm">Explore matches</Link>
        </div>
      </div>

      {/* Real summary metrics */}
      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-lg-3">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Wallet balance</div>
            <div className="sb-stat-value">{data.wallet.balance} <span className="fs-6 text-muted fw-semibold">credits</span></div>
            <div className="mt-2">
              <span className={`sb-pill ${data.wallet.isReconciled ? 'sb-pill-success' : 'sb-pill-danger'}`}>
                {data.wallet.isReconciled ? 'Ledger reconciled' : 'Check ledger'}
              </span>
            </div>
          </div>
        </div>
        <div className="col-sm-6 col-lg-3">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Reciprocal matches</div>
            <div className="sb-stat-value">{data.recommendedMatches.length}</div>
            <Link to="/matches" className="small fw-semibold d-inline-block mt-2">View breakdown →</Link>
          </div>
        </div>
        <div className="col-sm-6 col-lg-3">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Pending &amp; upcoming</div>
            <div className="sb-stat-value">{data.pendingSessions.length + data.upcomingSessions.length}</div>
            <div className="small text-muted mt-2">{data.pendingSessions.length} pending · {data.upcomingSessions.length} accepted</div>
          </div>
        </div>
        <div className="col-sm-6 col-lg-3">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Reputation</div>
            <div className="sb-stat-value">
              {data.ratingSummary.reviewCount > 0 ? data.ratingSummary.averageRating.toFixed(1) : '—'}
            </div>
            <div className="small text-muted mt-2 d-flex align-items-center gap-1">
              <RatingStars rating={data.ratingSummary.averageRating} />
              <span>({data.ratingSummary.reviewCount})</span>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Recommended Matches */}
        <div className="col-lg-6">
          <div className="sb-card h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">Recommended matches</h5>
              <Link to="/matches" className="small fw-semibold">See all</Link>
            </div>
            {data.recommendedMatches.length === 0 ? (
              <EmptyState
                title="No reciprocal matches yet"
                description="Add both skills you can teach and skills you want to learn so SkillBridge can find mutual exchanges."
                actionLabel="Update skills"
                actionTo="/onboarding"
              />
            ) : (
              <div className="vstack gap-2">
                {data.recommendedMatches.map((m) => (
                  <Link key={m.id} to={`/matches/${m.id}`} className="border rounded-3 p-3 d-block sb-card-hover text-reset">
                    <div className="d-flex justify-content-between align-items-start gap-2">
                      <div>
                        <div className="fw-bold">{m.partner.name}</div>
                        <div className="small text-muted">{m.partner.headline || 'SkillBridge member'}</div>
                      </div>
                      <span className="sb-pill sb-pill-teal">{m.score} / 100</span>
                    </div>
                    <div className="small text-muted mt-2">
                      You teach: <strong>{m.exchange.youTeach.map((s) => s.name).join(', ')}</strong> · They teach: <strong>{m.exchange.theyTeach.map((s) => s.name).join(', ')}</strong>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Pending & Upcoming Sessions */}
        <div className="col-lg-6">
          <div className="sb-card h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">Pending &amp; upcoming sessions</h5>
              <Link to="/sessions" className="small fw-semibold">All sessions</Link>
            </div>
            {data.pendingSessions.length === 0 && data.upcomingSessions.length === 0 ? (
              <EmptyState
                title="No active sessions"
                description="Open any reciprocal match to request your first peer learning session."
                actionLabel="Find a match"
                actionTo="/matches"
              />
            ) : (
              <div className="vstack gap-2">
                {[...data.pendingSessions, ...data.upcomingSessions].slice(0, 5).map((s) => (
                  <Link key={s.id} to={`/sessions/${s.id}`} className="border rounded-3 p-3 d-flex justify-content-between align-items-center gap-2 text-reset sb-card-hover">
                    <div>
                      <div className="fw-bold">{s.skillName} <span className="fw-normal text-muted">({s.teacherId === user.id ? `Teaching ${s.learnerName}` : `Learning from ${s.teacherName}`})</span></div>
                      <div className="small text-muted">{formatDateTime(s.startTime, tz)} · {s.credits} credits</div>
                    </div>
                    <StatusBadge status={s.status} />
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Recent Wallet Activity */}
        <div className="col-lg-7">
          <div className="sb-card h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">Recent wallet activity</h5>
              <Link to="/wallet" className="small fw-semibold">Full ledger</Link>
            </div>
            {data.recentTransactions.length === 0 ? (
              <div className="sb-empty py-3">No ledger entries yet.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-sm align-middle sb-table mb-0">
                  <thead>
                    <tr>
                      <th>Type</th>
                      <th>Description</th>
                      <th className="text-end">Amount</th>
                      <th className="text-end">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentTransactions.map((tx) => (
                      <tr key={tx.id}>
                        <td><span className="sb-pill sb-pill-navy">{tx.txType}</span></td>
                        <td className="small">{tx.description}</td>
                        <td className={`text-end fw-bold ${tx.amount >= 0 ? 'text-success' : 'text-danger'}`}>
                          {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                        </td>
                        <td className="text-end fw-semibold">{tx.balanceAfter}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Completed Sessions */}
        <div className="col-lg-5">
          <div className="sb-card h-100">
            <h5 className="fw-bold mb-3">Recently completed</h5>
            {data.completedSessions.length === 0 ? (
              <div className="sb-empty py-3">No completed sessions yet.</div>
            ) : (
              <div className="vstack gap-2">
                {data.completedSessions.map((s) => (
                  <Link key={s.id} to={`/sessions/${s.id}`} className="border rounded-3 p-2.5 px-3 py-2 d-flex justify-content-between align-items-center text-reset sb-card-hover">
                    <div>
                      <div className="fw-semibold small">{s.skillName}</div>
                      <div className="small text-muted">{s.teacherId === user.id ? `Taught ${s.learnerName}` : `Learned from ${s.teacherName}`}</div>
                    </div>
                    <span className="sb-pill sb-pill-success">{s.credits} cr</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
