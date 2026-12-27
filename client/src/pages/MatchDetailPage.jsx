import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, LoadingSpinner, RatingStars, ScoreBar } from '../components/Common.jsx';
import { formatDateTime, toLocalInputValue } from '../utils/format.js';

export default function MatchDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [match, setMatch] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Booking form state
  const [direction, setDirection] = useState('learn'); // 'learn' = partner teaches me; 'teach' = I teach partner
  const [skillId, setSkillId] = useState('');
  const [startLocal, setStartLocal] = useState(() => toLocalInputValue(new Date(Date.now() + 26 * 3600 * 1000)));
  const [endLocal, setEndLocal] = useState(() => toLocalInputValue(new Date(Date.now() + 27 * 3600 * 1000)));
  const [credits, setCredits] = useState(60);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let active = true;
    api.getMatch(id)
      .then((res) => {
        if (!active) return;
        setMatch(res);
        if (res.exchange.theyTeach.length > 0) {
          setDirection('learn');
          setSkillId(String(res.exchange.theyTeach[0].skillId));
        } else if (res.exchange.youTeach.length > 0) {
          setDirection('teach');
          setSkillId(String(res.exchange.youTeach[0].skillId));
        }
        if (res.overlappingSlots.length > 0) {
          const slotStart = new Date(res.overlappingSlots[0].startTime);
          const slotEnd = new Date(Math.min(slotStart.getTime() + 3600 * 1000, new Date(res.overlappingSlots[0].endTime).getTime()));
          setStartLocal(toLocalInputValue(slotStart));
          setEndLocal(toLocalInputValue(slotEnd));
        }
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);

  if (loading) return <LoadingSpinner label="Loading match details..." />;
  if (!match) {
    return (
      <div className="container py-4">
        <AlertBanner message={error || 'Match not found.'} />
        <Link to="/matches" className="btn sb-btn-outline btn-sm">← Back to matches</Link>
      </div>
    );
  }

  const skillOptions = direction === 'learn' ? match.exchange.theyTeach : match.exchange.youTeach;
  const tz = user?.timezone || 'UTC';

  const handleDirectionChange = (nextDir) => {
    setDirection(nextDir);
    const list = nextDir === 'learn' ? match.exchange.theyTeach : match.exchange.youTeach;
    setSkillId(list[0] ? String(list[0].skillId) : '');
  };

  const handleBook = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const teacherId = direction === 'learn' ? match.partner.id : user.id;
      const learnerId = direction === 'learn' ? user.id : match.partner.id;
      const created = await api.createSession({
        teacherId,
        learnerId,
        skillId: Number(skillId),
        startTime: new Date(startLocal).toISOString(),
        endTime: new Date(endLocal).toISOString(),
        credits: Number(credits),
        notes: notes || null,
      });
      navigate(`/sessions/${created.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenChat = async () => {
    try {
      const conv = await api.openConversation(match.partner.id);
      navigate(`/messages?conversationId=${conv.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="container py-4">
      <Link to="/matches" className="small fw-semibold d-inline-block mb-3">← Back to all matches</Link>
      <AlertBanner message={error} onDismiss={() => setError('')} />

      <div className="row g-4">
        <div className="col-lg-7">
          <div className="sb-card mb-4">
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
              <div>
                <h2 className="fw-bold mb-1">{match.partner.name}</h2>
                <div className="text-muted small">{match.partner.headline || 'SkillBridge member'} · {match.partner.timezone}</div>
                <div className="small mt-1">
                  <RatingStars rating={match.partner.ratingSummary.averageRating} />{' '}
                  <Link to={`/users/${match.partner.id}/reviews`} className="text-muted">
                    {match.partner.ratingSummary.reviewCount} review{match.partner.ratingSummary.reviewCount === 1 ? '' : 's'}
                  </Link>
                </div>
              </div>
              <div className="d-flex gap-2 align-items-center">
                <button type="button" className="btn sb-btn-outline btn-sm" onClick={handleOpenChat}>Message</button>
                <span className="sb-pill sb-pill-teal fs-6">{match.score} / 100</span>
              </div>
            </div>
            {match.partner.bio && <p className="mb-3">{match.partner.bio}</p>}

            <div className="row g-3 mb-3">
              <div className="col-sm-6">
                <div className="p-3 rounded-3 bg-light border">
                  <div className="sb-label mb-2">You can teach them</div>
                  {match.exchange.youTeach.map((s) => (
                    <div key={s.skillId} className="small fw-semibold">{s.name} <span className="text-muted fw-normal">({s.teacherLevel} → wants {s.learnerTarget})</span></div>
                  ))}
                </div>
              </div>
              <div className="col-sm-6">
                <div className="p-3 rounded-3 bg-light border">
                  <div className="sb-label mb-2">They can teach you</div>
                  {match.exchange.theyTeach.map((s) => (
                    <div key={s.skillId} className="small fw-semibold">{s.name} <span className="text-muted fw-normal">({s.teacherLevel} → want {s.learnerTarget})</span></div>
                  ))}
                </div>
              </div>
            </div>

            <h6 className="fw-bold mb-2">Why SkillBridge recommended this match</h6>
            <div className="mb-3">
              <ScoreBar label="Reciprocal skill match" value={match.breakdown.skillScore} max={50} />
              <ScoreBar label="Availability overlap" value={match.breakdown.availabilityScore} max={25} />
              <ScoreBar label="Proficiency fit" value={match.breakdown.proficiencyScore} max={15} />
              <ScoreBar label="Profile completeness" value={match.breakdown.profileScore} max={10} />
            </div>
            <ul className="small text-muted mb-0">
              {match.reasons.map((r, i) => <li key={i}>{r}</li>)}
            </ul>
          </div>

          <div className="sb-card">
            <h6 className="fw-bold mb-3">Overlapping availability windows ({tz})</h6>
            {match.overlappingSlots.length === 0 ? (
              <div className="sb-empty py-3">No overlapping windows yet. You can still propose any future time on the right.</div>
            ) : (
              <div className="vstack gap-2">
                {match.overlappingSlots.map((slot, i) => (
                  <div key={i} className="d-flex justify-content-between align-items-center border rounded-3 p-2 px-3 small">
                    <span>{formatDateTime(slot.startTime, tz)} → {formatDateTime(slot.endTime, tz)}</span>
                    <button
                      type="button"
                      className="btn sb-btn-outline btn-sm py-0"
                      onClick={() => {
                        const s = new Date(slot.startTime);
                        const e = new Date(Math.min(s.getTime() + 3600 * 1000, new Date(slot.endTime).getTime()));
                        setStartLocal(toLocalInputValue(s));
                        setEndLocal(toLocalInputValue(e));
                      }}
                    >
                      Use slot ({slot.minutes}m)
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Request Session Form */}
        <div className="col-lg-5">
          <div className="sb-card sticky-top" style={{ top: '84px' }}>
            <h5 className="fw-bold mb-1">Request a session</h5>
            <p className="text-muted small mb-3">Credits transfer only after the accepted session is marked completed.</p>
            <form onSubmit={handleBook} className="vstack gap-3">
              <div>
                <label className="form-label small fw-semibold">Session direction</label>
                <div className="btn-group w-100" role="group">
                  <button type="button" className={`btn btn-sm ${direction === 'learn' ? 'sb-btn-primary' : 'sb-btn-outline'}`} onClick={() => handleDirectionChange('learn')}>
                    I want to learn
                  </button>
                  <button type="button" className={`btn btn-sm ${direction === 'teach' ? 'sb-btn-primary' : 'sb-btn-outline'}`} onClick={() => handleDirectionChange('teach')}>
                    I want to teach
                  </button>
                </div>
              </div>

              <div>
                <label className="form-label small fw-semibold">Skill</label>
                <select className="form-select" required value={skillId} onChange={(e) => setSkillId(e.target.value)}>
                  {skillOptions.map((s) => (
                    <option key={s.skillId} value={s.skillId}>{s.name} ({s.teacherLevel})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="form-label small fw-semibold">Start ({tz})</label>
                <input type="datetime-local" className="form-control" required value={startLocal} onChange={(e) => setStartLocal(e.target.value)} />
              </div>

              <div>
                <label className="form-label small fw-semibold">End ({tz})</label>
                <input type="datetime-local" className="form-control" required value={endLocal} onChange={(e) => setEndLocal(e.target.value)} />
              </div>

              <div>
                <label className="form-label small fw-semibold">Time credits (e.g. 60 = 1 hour)</label>
                <input type="number" className="form-control" min={10} max={240} required value={credits} onChange={(e) => setCredits(e.target.value)} />
              </div>

              <div>
                <label className="form-label small fw-semibold">Agenda / notes (optional)</label>
                <textarea className="form-control" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Topics or questions to cover..." />
              </div>

              <button type="submit" className="btn sb-btn-primary" disabled={submitting || !skillId}>
                {submitting ? 'Sending request...' : 'Send session request'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
