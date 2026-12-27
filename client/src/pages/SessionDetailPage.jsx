import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, LoadingSpinner, RatingStars, StatusBadge } from '../components/Common.jsx';
import { formatDateTime } from '../utils/format.js';

export default function SessionDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Cancel & review states
  const [cancelReason, setCancelReason] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');

  const loadSession = useCallback(async () => {
    try {
      const data = await api.getSession(id);
      setSession(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const runAction = async (fn, successMsg) => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const res = await fn();
      setSuccess(typeof successMsg === 'function' ? successMsg(res) : successMsg);
      await loadSession();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading session details..." />;
  if (!session) {
    return (
      <div className="container py-4">
        <AlertBanner message={error || 'Session not found.'} />
        <Link to="/sessions" className="btn sb-btn-outline btn-sm">← Back to sessions</Link>
      </div>
    );
  }

  const tz = user?.timezone || 'UTC';
  const isTeacher = session.teacherId === user.id;
  const isRequester = session.requestedById === user.id;
  const alreadyReviewed = session.reviews?.some((r) => r.reviewerId === user.id);

  return (
    <div className="container py-4">
      <Link to="/sessions" className="small fw-semibold d-inline-block mb-3">← Back to sessions</Link>
      <AlertBanner type="danger" message={error} onDismiss={() => setError('')} />
      <AlertBanner type="success" message={success} onDismiss={() => setSuccess('')} />

      <div className="row g-4">
        <div className="col-lg-7">
          <div className="sb-card mb-4">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
              <div>
                <span className="sb-label">Session #{session.id}</span>
                <h2 className="fw-bold mb-1">{session.skillName}</h2>
                <div className="text-muted small">{session.skillCategory} · {isTeacher ? 'You are teaching' : 'You are learning'}</div>
              </div>
              <StatusBadge status={session.status} />
            </div>

            <div className="row g-3 small mb-3">
              <div className="col-sm-6">
                <div className="p-3 bg-light rounded-3 border">
                  <div className="sb-label mb-1">Teacher</div>
                  <div className="fw-bold">{session.teacherName}</div>
                  <div className="text-muted">{session.teacherTimezone}</div>
                </div>
              </div>
              <div className="col-sm-6">
                <div className="p-3 bg-light rounded-3 border">
                  <div className="sb-label mb-1">Learner</div>
                  <div className="fw-bold">{session.learnerName}</div>
                  <div className="text-muted">{session.learnerTimezone}</div>
                </div>
              </div>
              <div className="col-sm-6">
                <div className="p-3 bg-light rounded-3 border">
                  <div className="sb-label mb-1">Schedule ({tz})</div>
                  <div className="fw-semibold">{formatDateTime(session.startTime, tz)}</div>
                  <div className="text-muted">to {formatDateTime(session.endTime, tz)}</div>
                </div>
              </div>
              <div className="col-sm-6">
                <div className="p-3 bg-light rounded-3 border">
                  <div className="sb-label mb-1">Time Credits</div>
                  <div className="fw-bold fs-5" style={{ color: 'var(--sb-teal)' }}>{session.credits} credits</div>
                  <div className="text-muted">Transferred only upon completion</div>
                </div>
              </div>
            </div>

            {session.notes && (
              <div className="mb-3">
                <div className="sb-label mb-1">Notes</div>
                <p className="mb-0 small">{session.notes}</p>
              </div>
            )}

            {session.cancelReason && (
              <div className="alert alert-secondary small mb-0">
                <strong>Cancellation reason:</strong> {session.cancelReason}
              </div>
            )}
          </div>

          {/* Settlement Audit Trail */}
          {session.status === 'COMPLETED' && (
            <div className="sb-card mb-4">
              <h5 className="fw-bold mb-3">Atomic Wallet Settlement Ledger</h5>
              {session.settlement?.length > 0 ? (
                <div className="table-responsive">
                  <table className="table table-sm sb-table align-middle mb-0">
                    <thead>
                      <tr>
                        <th>Type</th>
                        <th>Idempotency Key</th>
                        <th className="text-end">Amount</th>
                        <th className="text-end">Balance After</th>
                      </tr>
                    </thead>
                    <tbody>
                      {session.settlement.map((tx) => (
                        <tr key={tx.id}>
                          <td><span className="sb-pill sb-pill-navy">{tx.txType}</span></td>
                          <td className="sb-mono text-muted">{tx.idempotencyKey}</td>
                          <td className={`text-end fw-bold ${tx.amount >= 0 ? 'text-success' : 'text-danger'}`}>
                            {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                          </td>
                          <td className="text-end fw-semibold">{tx.balanceAfter}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="small text-muted">No settlement rows recorded.</div>
              )}
            </div>
          )}

          {/* Reviews on this session */}
          {session.status === 'COMPLETED' && (
            <div className="sb-card">
              <h5 className="fw-bold mb-3">Session Reviews</h5>
              {session.reviews?.length > 0 ? (
                <div className="vstack gap-2 mb-3">
                  {session.reviews.map((r) => (
                    <div key={r.id} className="border rounded-3 p-3">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="fw-bold small">{r.reviewerName}</span>
                        <RatingStars rating={r.rating} />
                      </div>
                      {r.comment && <p className="small mb-0 text-muted">{r.comment}</p>}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="small text-muted">No reviews submitted yet.</p>
              )}

              {!alreadyReviewed && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    runAction(() => api.createReview(session.id, { rating: Number(rating), comment: comment || null }), 'Review submitted! Thank you.');
                  }}
                  className="border-top pt-3 vstack gap-2"
                >
                  <div className="fw-semibold small">Leave a review for {isTeacher ? session.learnerName : session.teacherName}</div>
                  <div className="row g-2">
                    <div className="col-sm-4">
                      <select className="form-select form-select-sm" value={rating} onChange={(e) => setRating(e.target.value)}>
                        {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n === 1 ? '' : 's'}</option>)}
                      </select>
                    </div>
                    <div className="col-sm-8">
                      <input className="form-control form-control-sm" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="How was the session?" />
                    </div>
                  </div>
                  <button type="submit" className="btn sb-btn-primary btn-sm align-self-start" disabled={busy}>
                    Submit review
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Actions Panel */}
        <div className="col-lg-5">
          <div className="sb-card">
            <h5 className="fw-bold mb-3">Available actions</h5>

            {session.status === 'REQUESTED' && !isRequester && (
              <div className="d-grid gap-2 mb-3">
                <button
                  type="button"
                  className="btn sb-btn-primary"
                  disabled={busy}
                  onClick={() => runAction(() => api.acceptSession(session.id), 'Session accepted! The slot is now reserved.')}
                >
                  Accept session request
                </button>
                <button
                  type="button"
                  className="btn btn-outline-danger"
                  disabled={busy}
                  onClick={() => runAction(() => api.rejectSession(session.id), 'Session request rejected.')}
                >
                  Reject request
                </button>
              </div>
            )}

            {session.status === 'REQUESTED' && isRequester && (
              <div className="alert alert-info small mb-3">
                Waiting for the other participant to accept or reject this request.
              </div>
            )}

            {session.status === 'ACCEPTED' && (
              <div className="d-grid gap-2 mb-3">
                <button
                  type="button"
                  className="btn sb-btn-primary"
                  disabled={busy}
                  onClick={() =>
                    runAction(
                      () => api.completeSession(session.id),
                      (res) =>
                        res.alreadyCompleted
                          ? 'Already settled — no duplicate credit transfer occurred.'
                          : `Session completed! ${session.credits} credits transferred atomically.`
                    )
                  }
                >
                  Mark completed &amp; settle {session.credits} credits
                </button>
                <div className="form-text mt-0">
                  Safe to retry: protected by row locks (<code className="sb-mono">FOR UPDATE</code>) and unique idempotency keys.
                </div>
              </div>
            )}

            {(session.status === 'REQUESTED' || session.status === 'ACCEPTED') && (
              <div className="border-top pt-3">
                <label className="form-label small fw-semibold">Cancel session (policy: ≥ 2h before accepted start)</label>
                <input
                  className="form-control form-control-sm mb-2"
                  placeholder="Optional cancellation reason"
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-outline-secondary btn-sm"
                  disabled={busy}
                  onClick={() => runAction(() => api.cancelSession(session.id, cancelReason || null), 'Session cancelled.')}
                >
                  Cancel session
                </button>
              </div>
            )}

            {['COMPLETED', 'REJECTED', 'CANCELLED'].includes(session.status) && (
              <div className="small text-muted">
                This session is in a terminal state (<strong>{session.status}</strong>). No further lifecycle transitions are permitted by the server.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
