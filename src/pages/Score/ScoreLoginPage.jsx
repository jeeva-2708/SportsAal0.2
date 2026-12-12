import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ScoreHeader from './components/ScoreHeader.jsx';
import PasswordInput from '../../components/common/PasswordInput/PasswordInput.jsx';
import './styles/scoreStyle.css';
import './styles/scoreStudio.css';

const WHY = {
  elsewhere: 'You were logged out because this login was used on another PC, or the password was changed.',
  blocked: "This login can't be used right now. Please contact Sportsaal.",
};

export default function ScoreLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() => WHY[searchParams.get('why')] || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    document.title = 'Log in · Sportsaal Score';
    document.documentElement.classList.add('sc-score-html');
    document.body.classList.add('sc-score-body');
    if (searchParams.get('why')) {
      navigate('/score/login', { replace: true });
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
        body: JSON.stringify({ login: { username, password, scope: 'customer' } }),
      });
      const data = await res.json();
      if (data.ok) {
        navigate('/score', { replace: true });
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
      <ScoreHeader right={<div className="st-who" />} />
      <main className="lg">
        <form className="lg-card" onSubmit={handleSubmit} autoComplete="on">
          <h1>Log in</h1>
          <p>Use the username and password Sportsaal sent you.</p>
          <div className="lg-err" role="alert">
            {error}
          </div>
          <label className="field">
            Username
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
            {busy ? 'Logging in…' : 'Log in'}
          </button>
        </form>
      </main>
    </div>
  );
}
