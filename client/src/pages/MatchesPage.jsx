import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { AlertBanner, EmptyState, LoadingSpinner, RatingStars, ScoreBar } from '../components/Common.jsx';

export default function MatchesPage() {
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api.getMatches()
      .then((res) => { if (active) setMatches(res); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <LoadingSpinner label="Computing reciprocal matches..." />;

  return (
    <div className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Reciprocal Skill Matches</h2>
          <p className="text-muted small mb-0">
            Deterministic heuristic ranking — users appear only when you teach a skill they want AND they teach a skill you want.
          </p>
        </div>
        <Link to="/onboarding" className="btn sb-btn-outline btn-sm">Update my skills</Link>
      </div>

      <AlertBanner message={error} onDismiss={() => setError('')} />

      {matches.length === 0 ? (
        <EmptyState
          title="No reciprocal matches found"
          description="Try adding more teaching or learning skills in your profile so SkillBridge can find a two-way match."
          actionLabel="Manage skills & availability"
          actionTo="/onboarding"
        />
      ) : (
        <div className="row g-3">
          {matches.map((m) => (
            <div key={m.id} className="col-md-6">
              <div className="sb-card sb-card-hover h-100 d-flex flex-column">
                <div className="d-flex justify-content-between align-items-start gap-2 mb-3">
                  <div>
                    <h5 className="fw-bold mb-0">{m.partner.name}</h5>
                    <div className="small text-muted">{m.partner.headline || 'SkillBridge member'} · {m.partner.timezone}</div>
                    <div className="small mt-1">
                      <RatingStars rating={m.partner.ratingSummary.averageRating} />{' '}
                      <span className="text-muted">
                        ({m.partner.ratingSummary.reviewCount} review{m.partner.ratingSummary.reviewCount === 1 ? '' : 's'})
                      </span>
                    </div>
                  </div>
                  <div className="text-end">
                    <div className="sb-stat-value" style={{ fontSize: '1.6rem', color: 'var(--sb-teal)' }}>{m.score}</div>
                    <div className="sb-label">match score</div>
                  </div>
                </div>

                <div className="mb-3">
                  <div className="small mb-1">
                    <span className="sb-pill sb-pill-teal me-1">You teach</span>
                    {m.exchange.youTeach.map((s) => s.name).join(', ')}
                  </div>
                  <div className="small">
                    <span className="sb-pill sb-pill-navy me-1">They teach</span>
                    {m.exchange.theyTeach.map((s) => s.name).join(', ')}
                  </div>
                </div>

                <div className="mb-3">
                  <ScoreBar label="Reciprocal skill match" value={m.breakdown.skillScore} max={50} />
                  <ScoreBar label="Availability overlap" value={m.breakdown.availabilityScore} max={25} />
                  <ScoreBar label="Proficiency fit" value={m.breakdown.proficiencyScore} max={15} />
                  <ScoreBar label="Profile completeness" value={m.breakdown.profileScore} max={10} />
                </div>

                <div className="mt-auto pt-2 d-flex gap-2">
                  <Link to={`/matches/${m.id}`} className="btn sb-btn-primary btn-sm flex-grow-1">
                    View details &amp; book session
                  </Link>
                  <Link to={`/users/${m.partner.id}/reviews`} className="btn sb-btn-outline btn-sm">
                    Reviews
                  </Link>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
