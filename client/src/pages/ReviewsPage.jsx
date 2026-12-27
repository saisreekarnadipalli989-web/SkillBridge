import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, EmptyState, LoadingSpinner, RatingStars } from '../components/Common.jsx';
import { formatDateTime } from '../utils/format.js';

export default function ReviewsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const targetUserId = id ? Number(id) : user?.id;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!targetUserId) return;
    let active = true;
    setLoading(true);
    api.getUserReviews(targetUserId)
      .then((res) => { if (active) setData(res); })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [targetUserId]);

  if (loading) return <LoadingSpinner label="Loading reviews..." />;
  if (error) return <div className="container py-4"><AlertBanner message={error} /></div>;
  if (!data) return null;

  return (
    <div className="container py-4">
      <div className="sb-card mb-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
        <div>
          <span className="sb-label">Reputation Profile</span>
          <h2 className="fw-bold mb-1">{data.user.name}</h2>
          <div className="text-muted small">{data.user.headline || 'SkillBridge member'} · {data.user.timezone}</div>
        </div>
        <div className="text-md-end">
          <div className="sb-stat-value" style={{ color: 'var(--sb-teal)' }}>
            {data.summary.reviewCount > 0 ? data.summary.averageRating.toFixed(2) : '—'}
          </div>
          <div className="small">
            <RatingStars rating={data.summary.averageRating} />{' '}
            <span className="text-muted">({data.summary.reviewCount} verified review{data.summary.reviewCount === 1 ? '' : 's'})</span>
          </div>
        </div>
      </div>

      {data.reviews.length === 0 ? (
        <EmptyState
          title="No reviews yet"
          description="Only participants of a completed session can leave one verified review (1–5 stars)."
        />
      ) : (
        <div className="vstack gap-3">
          {data.reviews.map((r) => (
            <div key={r.id} className="sb-card">
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                <div>
                  <span className="fw-bold">{r.reviewerName}</span>{' '}
                  <span className="sb-pill sb-pill-teal ms-1">{r.skillName}</span>
                </div>
                <div className="d-flex align-items-center gap-2">
                  <RatingStars rating={r.rating} />
                  <span className="small text-muted">{formatDateTime(r.createdAt, user?.timezone || 'UTC')}</span>
                </div>
              </div>
              <p className="mb-0 small">{r.comment || <em className="text-muted">No written comment.</em>}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
