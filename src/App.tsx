import { useEffect, useState } from 'react';
import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { loadProfile, saveProfile } from './lib/store';
import { EMPTY_PROFILE, type Profile, type RoundId } from './lib/types';
import ProfilePage from './pages/ProfilePage';
import RoundPage from './pages/RoundPage';
import JobsPage from './pages/JobsPage';

const ROUNDS: { id: RoundId; label: string; icon: string }[] = [
  { id: 'leadership', label: 'Leadership', icon: '◆' },
  { id: 'project', label: 'Project Deep Dive', icon: '▰' },
  { id: 'managerial', label: 'Managerial & PM', icon: '◳' },
  { id: 'strategy', label: 'Strategy', icon: '✦' },
];

export default function App() {
  const [profile, setProfile] = useState<Profile>(EMPTY_PROFILE);

  useEffect(() => { setProfile(loadProfile()); }, []);

  const update = (p: Profile) => { setProfile(p); saveProfile(p); };

  const ready = Boolean(profile.summary || profile.resumeText || profile.projects.length);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="mark">Interview <em>Prep</em><br />Studio</div>
          <div className="sub">EM · Sr EM · Director</div>
        </div>

        <div className="nav-label">Setup</div>
        <NavLink to="/profile" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <span className="ic">⊕</span> My Profile
        </NavLink>

        <div className="nav-label">Interview Rounds</div>
        {ROUNDS.map(r => (
          <NavLink key={r.id} to={`/round/${r.id}`} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="ic">{r.icon}</span> {r.label}
          </NavLink>
        ))}

        <div className="nav-label">Job Search</div>
        <NavLink to="/jobs" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
          <span className="ic">⊞</span> Job Match
        </NavLink>

        <div className="sidebar-foot">
          <div className="profile-pill">
            <span className={`dot ${ready ? 'on' : 'off'}`} />
            {ready ? 'Profile loaded' : 'Add your profile first'}
          </div>
        </div>
      </aside>

      <main className="main">
        <div className="main-inner">
          <Routes>
            <Route path="/" element={<Navigate to="/profile" replace />} />
            <Route path="/profile" element={<ProfilePage profile={profile} onChange={update} />} />
            <Route path="/round/:roundId" element={<RoundPage profile={profile} />} />
            <Route path="/jobs" element={<JobsPage profile={profile} />} />
            <Route path="*" element={<Navigate to="/profile" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}
