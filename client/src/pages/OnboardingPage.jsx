import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, LoadingSpinner } from '../components/Common.jsx';
import { COMMON_TIMEZONES, formatDateTime, LEVELS, toLocalInputValue } from '../utils/format.js';

export default function OnboardingPage() {
  const { user, refreshUser } = useAuth();
  const [catalog, setCatalog] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Profile form
  const [name, setName] = useState(user?.name || '');
  const [headline, setHeadline] = useState(user?.headline || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [timezone, setTimezone] = useState(user?.timezone || 'UTC');

  // Skill selections
  const [teaching, setTeaching] = useState([]);
  const [learning, setLearning] = useState([]);
  const [teachPick, setTeachPick] = useState({ skillId: '', level: 'INTERMEDIATE' });
  const [learnPick, setLearnPick] = useState({ skillId: '', level: 'BEGINNER' });

  // Availability form
  const [slotStart, setSlotStart] = useState(() => toLocalInputValue(new Date(Date.now() + 24 * 3600 * 1000)));
  const [slotEnd, setSlotEnd] = useState(() => toLocalInputValue(new Date(Date.now() + 26 * 3600 * 1000)));
  const [slotLabel, setSlotLabel] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [skillsData, meData, availData] = await Promise.all([
          api.getSkills(),
          api.getMe(),
          api.getAvailability(),
        ]);
        if (!active) return;
        setCatalog(skillsData);
        setName(meData.name || '');
        setHeadline(meData.headline || '');
        setBio(meData.bio || '');
        setTimezone(meData.timezone || 'UTC');
        setTeaching(meData.teachingSkills.map((s) => ({ skillId: s.skillId, name: s.name, proficiencyLevel: s.proficiencyLevel, notes: s.notes || '' })));
        setLearning(meData.learningSkills.map((s) => ({ skillId: s.skillId, name: s.name, targetLevel: s.targetLevel, notes: s.notes || '' })));
        setAvailability(availData);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, []);

  const flash = (msg) => {
    setError('');
    setSuccess(msg);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await api.updateMe({ name, headline, bio, timezone });
      await refreshUser();
      flash('Profile updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const addTeachSkill = () => {
    const id = Number(teachPick.skillId);
    if (!id) return;
    if (teaching.some((s) => s.skillId === id)) {
      setError('That skill is already in your teaching list.');
      return;
    }
    const skill = catalog.find((c) => c.id === id);
    if (!skill) return;
    setTeaching([...teaching, { skillId: id, name: skill.name, proficiencyLevel: teachPick.level, notes: '' }]);
    setTeachPick({ ...teachPick, skillId: '' });
  };

  const addLearnSkill = () => {
    const id = Number(learnPick.skillId);
    if (!id) return;
    if (learning.some((s) => s.skillId === id)) {
      setError('That skill is already in your learning list.');
      return;
    }
    const skill = catalog.find((c) => c.id === id);
    if (!skill) return;
    setLearning([...learning, { skillId: id, name: skill.name, targetLevel: learnPick.level, notes: '' }]);
    setLearnPick({ ...learnPick, skillId: '' });
  };

  const saveSkills = async () => {
    setError('');
    setSuccess('');
    try {
      await Promise.all([
        api.setTeachingSkills(teaching.map((s) => ({ skillId: s.skillId, proficiencyLevel: s.proficiencyLevel, notes: s.notes || null }))),
        api.setLearningSkills(learning.map((s) => ({ skillId: s.skillId, targetLevel: s.targetLevel, notes: s.notes || null }))),
      ]);
      await refreshUser();
      flash('Teaching and learning skills saved. Reciprocal matches will now update.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleAddAvailability = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const created = await api.createAvailability({
        startTime: new Date(slotStart).toISOString(),
        endTime: new Date(slotEnd).toISOString(),
        label: slotLabel || null,
      });
      setAvailability([...availability, created].sort((a, b) => a.startTime.localeCompare(b.startTime)));
      setSlotLabel('');
      flash('Availability window added (stored in UTC).');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteAvailability = async (id) => {
    setError('');
    setSuccess('');
    try {
      await api.deleteAvailability(id);
      setAvailability(availability.filter((w) => w.id !== id));
      flash('Availability window removed.');
    } catch (err) {
      setError(err.message);
    }
  };

  if (loading) return <LoadingSpinner label="Loading profile & skills..." />;

  const tzOptions = COMMON_TIMEZONES.includes(timezone) ? COMMON_TIMEZONES : [timezone, ...COMMON_TIMEZONES];

  return (
    <div className="container py-4">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
        <div>
          <h2 className="fw-bold mb-1">Profile, Skills &amp; Availability</h2>
          <p className="text-muted small mb-0">Complete these three sections to unlock high-accuracy reciprocal matches.</p>
        </div>
        <Link to="/matches" className="btn sb-btn-primary btn-sm">Find reciprocal matches →</Link>
      </div>

      <AlertBanner type="danger" message={error} onDismiss={() => setError('')} />
      <AlertBanner type="success" message={success} onDismiss={() => setSuccess('')} />

      <div className="row g-4">
        {/* Profile */}
        <div className="col-lg-5">
          <div className="sb-card h-100">
            <h5 className="fw-bold mb-3">1. Profile details</h5>
            <form onSubmit={handleSaveProfile} className="vstack gap-3">
              <div>
                <label className="form-label small fw-semibold">Full name</label>
                <input className="form-control" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div>
                <label className="form-label small fw-semibold">Headline</label>
                <input className="form-control" value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Backend Engineer & Python Mentor" />
              </div>
              <div>
                <label className="form-label small fw-semibold">Bio</label>
                <textarea className="form-control" rows={3} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="Share what you enjoy teaching and what you are building..." />
              </div>
              <div>
                <label className="form-label small fw-semibold">Display timezone</label>
                <select className="form-select" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                  {tzOptions.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select>
                <div className="form-text">All timestamps are stored in UTC in MySQL and rendered in this timezone.</div>
              </div>
              <button type="submit" className="btn sb-btn-primary">Save profile</button>
            </form>
          </div>
        </div>

        {/* Skills */}
        <div className="col-lg-7">
          <div className="sb-card h-100">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <h5 className="fw-bold mb-0">2. Skills exchange lists</h5>
              <button type="button" className="btn sb-btn-primary btn-sm" onClick={saveSkills}>Save skills</button>
            </div>

            <div className="mb-4">
              <div className="sb-label mb-2">Skills I can teach</div>
              <div className="input-group input-group-sm mb-2">
                <select className="form-select" value={teachPick.skillId} onChange={(e) => setTeachPick({ ...teachPick, skillId: e.target.value })}>
                  <option value="">Select a skill...</option>
                  {catalog.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
                </select>
                <select className="form-select" style={{ maxWidth: 160 }} value={teachPick.level} onChange={(e) => setTeachPick({ ...teachPick, level: e.target.value })}>
                  {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <button type="button" className="btn sb-btn-outline" onClick={addTeachSkill}>Add</button>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {teaching.length === 0 && <span className="small text-muted">No teaching skills added yet.</span>}
                {teaching.map((s) => (
                  <span key={s.skillId} className="sb-pill sb-pill-teal">
                    {s.name} · {s.proficiencyLevel}
                    <button type="button" className="btn-close ms-1" style={{ fontSize: '0.6rem' }} aria-label={`Remove ${s.name}`} onClick={() => setTeaching(teaching.filter((x) => x.skillId !== s.skillId))} />
                  </span>
                ))}
              </div>
            </div>

            <div>
              <div className="sb-label mb-2">Skills I want to learn</div>
              <div className="input-group input-group-sm mb-2">
                <select className="form-select" value={learnPick.skillId} onChange={(e) => setLearnPick({ ...learnPick, skillId: e.target.value })}>
                  <option value="">Select a skill...</option>
                  {catalog.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.category})</option>)}
                </select>
                <select className="form-select" style={{ maxWidth: 160 }} value={learnPick.level} onChange={(e) => setLearnPick({ ...learnPick, level: e.target.value })}>
                  {LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <button type="button" className="btn sb-btn-outline" onClick={addLearnSkill}>Add</button>
              </div>
              <div className="d-flex flex-wrap gap-2">
                {learning.length === 0 && <span className="small text-muted">No learning skills added yet.</span>}
                {learning.map((s) => (
                  <span key={s.skillId} className="sb-pill sb-pill-navy">
                    {s.name} · {s.targetLevel}
                    <button type="button" className="btn-close ms-1" style={{ fontSize: '0.6rem' }} aria-label={`Remove ${s.name}`} onClick={() => setLearning(learning.filter((x) => x.skillId !== s.skillId))} />
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Availability */}
        <div className="col-12">
          <div className="sb-card">
            <h5 className="fw-bold mb-3">3. Availability windows</h5>
            <form onSubmit={handleAddAvailability} className="row g-2 align-items-end mb-4">
              <div className="col-md-3">
                <label className="form-label small fw-semibold">Start (local time)</label>
                <input type="datetime-local" className="form-control form-control-sm" required value={slotStart} onChange={(e) => setSlotStart(e.target.value)} />
              </div>
              <div className="col-md-3">
                <label className="form-label small fw-semibold">End (local time)</label>
                <input type="datetime-local" className="form-control form-control-sm" required value={slotEnd} onChange={(e) => setSlotEnd(e.target.value)} />
              </div>
              <div className="col-md-4">
                <label className="form-label small fw-semibold">Label (optional)</label>
                <input className="form-control form-control-sm" value={slotLabel} onChange={(e) => setSlotLabel(e.target.value)} placeholder="e.g. Evening mentoring block" />
              </div>
              <div className="col-md-2">
                <button type="submit" className="btn sb-btn-primary btn-sm w-100">Add window</button>
              </div>
            </form>

            {availability.length === 0 ? (
              <div className="sb-empty py-3">No availability windows yet. Adding windows earns up to 25 overlap match points.</div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle sb-table mb-0">
                  <thead>
                    <tr>
                      <th>Label</th>
                      <th>Start ({timezone})</th>
                      <th>End ({timezone})</th>
                      <th>UTC Range</th>
                      <th className="text-end">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {availability.map((w) => (
                      <tr key={w.id}>
                        <td className="fw-semibold">{w.label || 'Open window'}</td>
                        <td>{formatDateTime(w.startTime, timezone)}</td>
                        <td>{formatDateTime(w.endTime, timezone)}</td>
                        <td className="sb-mono text-muted">{w.startTime.slice(0, 16).replace('T', ' ')} → {w.endTime.slice(11, 16)} UTC</td>
                        <td className="text-end">
                          <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => handleDeleteAvailability(w.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
