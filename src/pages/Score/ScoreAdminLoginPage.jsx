import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import ScoreHeader from './components/ScoreHeader.jsx';
import PasswordInput from '../../components/common/PasswordInput/PasswordInput.jsx';
import './styles/scoreStyle.css';
import './styles/scoreStudio.css';

const WHY = {
  elsewhere: 'You were logged out because this admin login was used on another PC, or the password was changed.',
  blocked: "This login can't be used right now.",
};

export default function ScoreAdminLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState('sportsaal-admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() => WHY[searchParams.get('why')] || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Admin Log in · Sportsaal Score';
    document.documentElement.classList.add('sc-score-html');
    document.body.classList.add('sc-score-body');
    if (searchParams.get('why')) {
      navigate('/score/admin-login', { replace: true });
    }
    return () => {
      document.documentElement.classList.remove('sc-score-html');
      document.body.classList.remove('sc-score-body');
    };
  }, [navigate, searchParams]);

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/score/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ login: { username, password, scope: 'admin' } }),
      });
      const data = await res.json();
      if (data.ok) {
        navigate('/score/admin', { replace: true });
        return;
      }
      setError(data.error || "That didn't work.");
    } catch {
      setError('Could not reach the service. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sc-score-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <ScoreHeader homeTo="/score/admin-login" right={<div className="st-who" />} />
      <main className="lg">
        <form className="lg-card" onSubmit={handleSubmit} autoComplete="on">
          <h1>Admin Log in</h1>
          <p>Sign in with your Sportsaal Score admin credentials to manage customer accounts.</p>
          <div className="lg-err" role="alert">
            {error}
          </div>
          <label className="field">
            Admin Username
            <input
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </label>
          <label className="field">
            Password
            <PasswordInput
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
          <button className="btn btn-red" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in to Admin'}
          </button>
          <p className="st-note" style={{ marginTop: 14, marginBottom: 0, textAlign: 'center', fontSize: '.9rem' }}>
            Customer account? <Link to="/score/login" style={{ color: 'var(--red-d)', fontWeight: 600 }}>Customer login →</Link>
          </p>
        </form>
      </main>
    </div>
  );
}
