import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner } from '../components/Common.jsx';
import { COMMON_TIMEZONES } from '../utils/format.js';

export default function AuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const { login, register } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const tzOptions = COMMON_TIMEZONES.includes(timezone)
    ? COMMON_TIMEZONES
    : [timezone, ...COMMON_TIMEZONES];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isRegister) {
        await register({ name, email, password, timezone });
        navigate('/onboarding');
      } else {
        await login(email, password);
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail) => {
    setEmail(demoEmail);
    setPassword('DemoPassword123!');
  };

  return (
    <div className="container py-5">
      <div className="row justify-content-center">
        <div className="col-md-7 col-lg-5">
          <div className="sb-card p-4">
            <h2 className="fw-bold mb-1">{isRegister ? 'Create your account' : 'Welcome back'}</h2>
            <p className="text-muted small mb-4">
              {isRegister
                ? 'Start with 120 welcome time credits to book your first learning sessions.'
                : 'Sign in to view reciprocal matches, sessions, and your credit ledger.'}
            </p>

            <AlertBanner message={error} onDismiss={() => setError('')} />

            <form onSubmit={handleSubmit} className="vstack gap-3">
              {isRegister && (
                <div>
                  <label htmlFor="auth-name" className="form-label fw-semibold small">Full name</label>
                  <input
                    id="auth-name"
                    type="text"
                    className="form-control"
                    required
                    minLength={2}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Priya Sharma"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="form-label fw-semibold small">Email address</label>
                <input
                  id="auth-email"
                  type="email"
                  className="form-control"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="form-label fw-semibold small">Password</label>
                <input
                  id="auth-password"
                  type="password"
                  className="form-control"
                  required
                  minLength={isRegister ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isRegister ? 'At least 8 characters' : 'Your password'}
                />
              </div>

              {isRegister && (
                <div>
                  <label htmlFor="auth-tz" className="form-label fw-semibold small">Timezone</label>
                  <select
                    id="auth-tz"
                    className="form-select"
                    value={timezone}
                    onChange={(e) => setTimezone(e.target.value)}
                  >
                    {tzOptions.map((tz) => (
                      <option key={tz} value={tz}>{tz}</option>
                    ))}
                  </select>
                </div>
              )}

              <button type="submit" className="btn sb-btn-primary w-100 mt-1" disabled={submitting}>
                {submitting ? 'Please wait...' : isRegister ? 'Create account' : 'Log in'}
              </button>
            </form>

            {!isRegister && (
              <div className="mt-4 pt-3 border-top">
                <div className="sb-label mb-2">Quick-fill demo accounts (demo only)</div>
                <div className="d-flex flex-wrap gap-2">
                  <button type="button" className="btn sb-btn-outline btn-sm" onClick={() => fillDemo('aarav@demo.skillbridge.local')}>
                    Aarav Patel
                  </button>
                  <button type="button" className="btn sb-btn-outline btn-sm" onClick={() => fillDemo('maya@demo.skillbridge.local')}>
                    Maya Chen
                  </button>
                  <button type="button" className="btn sb-btn-outline btn-sm" onClick={() => fillDemo('rohan@demo.skillbridge.local')}>
                    Rohan Nair
                  </button>
                </div>
              </div>
            )}

            <p className="text-center small text-muted mt-4 mb-0">
              {isRegister ? (
                <>Already have an account? <Link to="/login" className="fw-semibold">Log in</Link></>
              ) : (
                <>New to SkillBridge? <Link to="/register" className="fw-semibold">Create an account</Link></>
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
