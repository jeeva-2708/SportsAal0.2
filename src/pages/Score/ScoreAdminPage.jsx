import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScoreHeader from './components/ScoreHeader.jsx';
import PasswordInput from '../../components/common/PasswordInput/PasswordInput.jsx';
import './styles/scoreStyle.css';
import './styles/scoreStudio.css';

const formatDay = (t) =>
  t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';

const formatDateTime = (t) =>
  t
    ? new Date(t).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : '–';

function Icon({ name }) {
  const props = { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (name) {
    case 'users':
      return <svg {...props}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case 'user':
      return <svg {...props}><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>;
    case 'shield':
      return <svg {...props}><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg>;
    case 'calendar':
      return <svg {...props}><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>;
    case 'clock':
      return <svg {...props}><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>;
    case 'sliders':
      return <svg {...props}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>;
    case 'search':
      return <svg {...props}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>;
    case 'message':
      return <svg {...props}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    case 'key':
      return <svg {...props}><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" /></svg>;
    case 'plus':
      return <svg {...props}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
    case 'power':
      return <svg {...props}><path d="M18.36 6.64a9 9 0 1 1-12.73 0" /><line x1="12" y1="2" x2="12" y2="12" /></svg>;
    case 'trash':
      return <svg {...props}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>;
    case 'copy':
      return <svg {...props}><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>;
    case 'eye':
      return <svg {...props}><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></svg>;
    case 'eye-off':
      return <svg {...props}><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" /><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" /><line x1="1" y1="1" x2="23" y2="23" /></svg>;
    case 'logout':
      return <svg {...props}><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>;
    default:
      return null;
  }
}

export default function ScoreAdminPage() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState([]);
  const [days, setDays] = useState(365);

  // Create form
  const [nName, setNName] = useState('');
  const [nPhone, setNPhone] = useState('');

  // Table controls
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // all | active | pending | off
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [page, setPage] = useState(1);

  // Modals
  const [credModal, setCredModal] = useState(null);
  const [passModalOpen, setPassModalOpen] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const [revealedIds, setRevealedIds] = useState(() => new Set());
  const [pCur, setPCur] = useState('');
  const [pNew, setPNew] = useState('');
  const [pNew2, setPNew2] = useState('');
  const [passSaving, setPassSaving] = useState(false);

  const [toastMsg, setToastMsg] = useState('');
  const toastTimerRef = useRef(null);
  const msgTextRef = useRef(null);

  const loginLink = `${window.location.origin}/score/login`;

  const showToast = useCallback((msg) => {
    setToastMsg(msg);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(''), 2500);
  }, []);

  useEffect(() => {
    document.title = 'Customers · Sportsaal Score';
    document.documentElement.classList.add('sc-score-html');
    document.body.classList.add('sc-score-body');
    return () => {
      clearTimeout(toastTimerRef.current);
      document.documentElement.classList.remove('sc-score-html');
      document.body.classList.remove('sc-score-body');
    };
  }, []);

  const callApi = useCallback(
    async (body = null) => {
      let data;
      try {
        const res = await fetch(
          '/api/score/admin',
          body
            ? {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(body),
              }
            : { cache: 'no-store', credentials: 'include' }
        );
        data = await res.json();
      } catch {
        showToast('Could not reach the service.');
        return null;
      }
      if (!data.ok) {
        if (data.code) {
          const q = data.code !== 'login' ? `?why=${encodeURIComponent(data.code)}` : '';
          navigate(`/score/admin-login${q}`, { replace: true });
        } else if (data.error === 'Only Sportsaal can do that.') {
          navigate('/score', { replace: true });
        } else {
          showToast(data.error || "That didn't work.");
        }
        return null;
      }
      if (data.days) setDays(data.days);
      setCustomers(data.customers || []);
      if (data.made && data.made.id !== 'admin') {
        setCredModal(data.made);
      }
      return data;
    },
    [navigate, showToast]
  );

  // Initial load + real-time SSE updates so login/activity reflects immediately
  useEffect(() => {
    callApi();

    const es = new EventSource('/api/score/admin/events', { withCredentials: true });
    es.addEventListener('customers', (e) => {
      try {
        const payload = JSON.parse(e.data);
        if (Array.isArray(payload.customers)) {
          setCustomers(payload.customers);
        }
      } catch {
        // ignore parse errors
      }
    });

    const onFocus = () => callApi();
    window.addEventListener('focus', onFocus);

    return () => {
      es.close();
      window.removeEventListener('focus', onFocus);
    };
  }, [callApi]);

  function formatWelcomeMessage(m) {
    if (!m) return '';
    return [
      `Hello ${m.name},`,
      '',
      m.reset
        ? 'Here is your new password for Sportsaal Score (OBS scorecards).'
        : 'Your Sportsaal Score login (OBS scorecards) is ready.',
      '',
      `Login link: ${loginLink}`,
      `Username: ${m.username}`,
      `Password: ${m.password || '(Click "New password" to generate)'}`,
      '',
      `Your access runs for ${days} days from your first login.`,
      'This login works on one PC at a time. Logging in on another PC signs out the first one.',
      '',
      '- Team Sportsaal',
    ].join('\n');
  }

  async function handleCreate(e) {
    e.preventDefault();
    const trimmedPhone = nPhone.trim();
    const digits = trimmedPhone.replace(/\D/g, '');
    if (trimmedPhone && digits.length !== 10) {
      showToast('Phone number must be 10 digits.');
      return;
    }
    const res = await callApi({ create: { name: nName, contact: digits } });
    if (res) {
      setNName('');
      setNPhone('');
      setPage(1);
    }
  }

  async function handleChangeAdminPass(e) {
    e.preventDefault();
    if (pNew !== pNew2) {
      showToast('The two new passwords are not the same.');
      return;
    }
    if (pNew.length < 8) {
      showToast('Use at least 8 characters.');
      return;
    }
    setConfirmState({
      title: 'Confirm Password Change',
      message: 'Are you sure you want to update your Sportsaal Score admin password?',
      confirmLabel: 'Yes, update password',
      danger: true,
      onConfirm: async () => {
        setPassSaving(true);
        try {
          const res = await callApi({ adminPassword: { current: pCur, next: pNew } });
          if (res) {
            setPCur('');
            setPNew('');
            setPNew2('');
            setPassModalOpen(false);
            showToast('Admin password changed.');
          }
        } finally {
          setPassSaving(false);
        }
      },
    });
  }

  async function handleCopy() {
    const text = formatWelcomeMessage(credModal);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Message copied.');
    } catch {
      msgTextRef.current?.select();
      showToast('Press Ctrl+C to copy.');
    }
  }

  function requestLogout() {
    setConfirmState({
      title: 'Confirm Log Out',
      message: 'Are you sure you want to log out of Sportsaal Score Admin?',
      confirmLabel: 'Log out',
      danger: true,
      onConfirm: async () => {
        try {
          await fetch('/api/score/auth', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ logout: true }),
          });
        } finally {
          navigate('/score/admin-login', { replace: true });
        }
      },
    });
  }

  function toggleReveal(id) {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === 'active' && (c.disabled || c.ended || !c.firstLoginAt)) return false;
      if (statusFilter === 'pending' && (c.disabled || c.ended || c.firstLoginAt)) return false;
      if (statusFilter === 'off' && !c.disabled && !c.ended) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.contact || '').toLowerCase().includes(q)
      );
    });
  }, [customers, search, statusFilter]);

  const totalRows = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const pagedRows = filtered.slice(startIdx, startIdx + rowsPerPage);

  const pageNumbers = useMemo(() => {
    const nums = [];
    for (let i = 1; i <= totalPages; i++) {
      if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) {
        nums.push(i);
      } else if (nums[nums.length - 1] !== '...') {
        nums.push('...');
      }
    }
    return nums;
  }, [totalPages, safePage]);

  return (
    <div className="sc-score-shell" style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <ScoreHeader
        homeTo="/score/admin"
        right={
          <div className="st-who">
            <Link className="btn btn-ghost btn-sm" to="/score">
              Scorecards
            </Link>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setPassModalOpen(true)}
            >
              <Icon name="key" /> Change password
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={requestLogout}>
              <Icon name="logout" /> Log out
            </button>
          </div>
        }
      />

      <main className="ad">
        <div className="ad-head">
          <div>
            <h1 className="sec-h">Customer logins</h1>
            <p className="st-note">
              Every customer uses the same login link with their own username and password. Their 365 days start the
              first time they log in and keep running even when logged out. One login works on one PC at a time.
            </p>
          </div>
        </div>

        <form className="ad-new" onSubmit={handleCreate} autoComplete="off">
          <label className="field">
            Customer name
            <input
              maxLength={50}
              placeholder="Club, academy or person"
              value={nName}
              onChange={(e) => setNName(e.target.value)}
              required
            />
          </label>
          <label className="field">
            Phone number (10 digits, optional)
            <input
              type="tel"
              inputMode="numeric"
              maxLength={14}
              placeholder="e.g. 9876543210"
              value={nPhone}
              onChange={(e) => setNPhone(e.target.value)}
            />
          </label>
          <button className="btn btn-red">
            <Icon name="plus" /> Create login
          </button>
        </form>

        <div className="sc-table-card">
          <div className="sc-table-toolbar">
            <div className="sc-table-filters">
              {[
                ['all', `All (${customers.length})`],
                ['active', 'Active'],
                ['pending', 'Not used yet'],
                ['off', 'Off / Ended'],
              ].map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  className={`sc-filter-pill ${statusFilter === val ? 'is-active' : ''}`}
                  onClick={() => {
                    setStatusFilter(val);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="sc-search-wrap">
              <Icon name="search" />
              <input
                type="search"
                className="sc-search-input"
                placeholder="Search customer, username, phone…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
          </div>

          <div className="sc-table-scroll">
            <table className="sc-data-table">
              <thead>
                <tr>
                  <th className="sc-sno">S.No</th>
                  <th><span className="sc-th-inner"><Icon name="users" /> Customer</span></th>
                  <th><span className="sc-th-inner"><Icon name="user" /> Username</span></th>
                  <th><span className="sc-th-inner"><Icon name="key" /> Password</span></th>
                  <th><span className="sc-th-inner"><Icon name="shield" /> Status &amp; Access</span></th>
                  <th><span className="sc-th-inner"><Icon name="clock" /> Last Login</span></th>
                  <th><span className="sc-th-inner"><Icon name="sliders" /> Actions</span></th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.length ? (
                  pagedRows.map((c, idx) => (
                    <tr key={c.id}>
                      <td className="sc-sno">{startIdx + idx + 1}</td>
                      <td>
                        <b>{c.name}</b>
                        {c.contact ? <small>{c.contact}</small> : null}
                      </td>
                      <td>{c.username}</td>
                      <td>
                        {c.password ? (
                          <span className="sc-pw-cell">
                            <span>{revealedIds.has(c.id) ? c.password : '••••••••'}</span>
                            <button
                              type="button"
                              className="sc-pw-toggle"
                              onClick={() => toggleReveal(c.id)}
                              title={revealedIds.has(c.id) ? 'Hide password' : 'Show password'}
                              aria-label={revealedIds.has(c.id) ? 'Hide password' : 'Show password'}
                            >
                              <Icon name={revealedIds.has(c.id) ? 'eye-off' : 'eye'} />
                            </button>
                          </span>
                        ) : (
                          <small>Click New password</small>
                        )}
                      </td>
                      <td>
                        {c.disabled ? (
                          <span className="sc-status-pill off"><i />Switched off</span>
                        ) : c.ended ? (
                          <span className="sc-status-pill off"><i />Ended</span>
                        ) : !c.firstLoginAt ? (
                          <span className="sc-status-pill new"><i />Not used yet</span>
                        ) : (
                          <span className="sc-status-pill ok"><i />{c.daysLeft} days left</span>
                        )}
                        <small>
                          {c.firstLoginAt
                            ? `${formatDay(c.firstLoginAt)} to ${formatDay(c.expiresAt)}`
                            : `created ${formatDay(c.createdAt)}`}
                        </small>
                      </td>
                      <td>
                        <span>{formatDateTime(c.lastLoginAt)}</span>
                        {c.online && (
                          <div className="sc-live-badge">
                            <i /> Logged in now
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="sc-acts">
                          <button
                            type="button"
                            className="sc-act-btn primary"
                            title="View login credentials message"
                            onClick={() => setCredModal({ ...c, reset: false })}
                          >
                            <Icon name="message" /> Message
                          </button>
                          <button
                            type="button"
                            className="sc-act-btn"
                            title="Generate a new password"
                            onClick={() =>
                              setConfirmState({
                                title: 'Generate New Password',
                                message: `Make a new password for ${c.name}? Their old password will stop working and they will be logged out.`,
                                confirmLabel: 'Generate password',
                                danger: false,
                                onConfirm: () => callApi({ reset: c.id }),
                              })
                            }
                          >
                            <Icon name="key" /> New password
                          </button>
                          <button
                            type="button"
                            className="sc-act-btn"
                            title="Add 365 days"
                            onClick={() =>
                              setConfirmState({
                                title: 'Extend Access',
                                message: `Add 365 days of access to ${c.name}?`,
                                confirmLabel: 'Add 365 days',
                                danger: false,
                                onConfirm: () => callApi({ renew: c.id }),
                              })
                            }
                          >
                            <Icon name="plus" /> 365d
                          </button>
                          <button
                            type="button"
                            className="sc-act-btn"
                            title={c.disabled ? 'Switch on' : 'Switch off'}
                            onClick={() =>
                              setConfirmState({
                                title: c.disabled ? 'Switch On Customer' : 'Switch Off Customer',
                                message: c.disabled
                                  ? `Switch on login access for ${c.name}?`
                                  : `Switch off login access for ${c.name}? Their active session and OBS overlays will stop.`,
                                confirmLabel: c.disabled ? 'Switch on' : 'Switch off',
                                danger: !c.disabled,
                                onConfirm: () => callApi({ disable: { id: c.id, off: !c.disabled } }),
                              })
                            }
                          >
                            <Icon name="power" /> {c.disabled ? 'Switch on' : 'Switch off'}
                          </button>
                          <button
                            type="button"
                            className="sc-act-btn danger"
                            title="Delete customer"
                            onClick={() =>
                              setConfirmState({
                                title: 'Delete Customer',
                                message: `Delete ${c.name}? Their login, streams and OBS links will permanently stop working.`,
                                confirmLabel: 'Delete permanently',
                                danger: true,
                                onConfirm: () => callApi({ remove: c.id }),
                              })
                            }
                          >
                            <Icon name="trash" /> Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '28px 16px', color: 'var(--muted)' }}>
                      {customers.length ? 'No matching customers found.' : 'No customers yet. Create the first login above.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="sc-table-footer">
            <div className="sc-rows-ctrl">
              <span>Rows per page</span>
              <select
                value={rowsPerPage}
                onChange={(e) => {
                  setRowsPerPage(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[10, 15, 25, 50].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <span>
                {totalRows === 0
                  ? '0 rows'
                  : `${startIdx + 1}–${Math.min(startIdx + rowsPerPage, totalRows)} of ${totalRows} rows`}
              </span>
            </div>

            <div className="sc-pager">
              <button
                type="button"
                className="sc-page-btn"
                disabled={safePage <= 1}
                onClick={() => setPage(1)}
                aria-label="First page"
              >
                «
              </button>
              <button
                type="button"
                className="sc-page-btn"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                ‹
              </button>
              {pageNumbers.map((n, i) =>
                n === '...' ? (
                  <span key={`e-${i}`} style={{ padding: '0 6px' }}>
                    …
                  </span>
                ) : (
                  <button
                    key={n}
                    type="button"
                    className={`sc-page-btn ${n === safePage ? 'is-active' : ''}`}
                    onClick={() => setPage(n)}
                  >
                    {n}
                  </button>
                )
              )}
              <button
                type="button"
                className="sc-page-btn"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                ›
              </button>
              <button
                type="button"
                className="sc-page-btn"
                disabled={safePage >= totalPages}
                onClick={() => setPage(totalPages)}
                aria-label="Last page"
              >
                »
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Login Credentials Message Modal */}
      {credModal && (
        <div
          className="sc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCredModal(null);
          }}
        >
          <div className="sc-modal-card sc-modal-wide">
            <div className="sc-modal-head">
              <h3>
                {credModal.reset
                  ? `New password for ${credModal.name}`
                  : `Login credentials · ${credModal.name}`}
              </h3>
              <button type="button" className="sc-modal-close" onClick={() => setCredModal(null)} aria-label="Close">
                ×
              </button>
            </div>
            <div className="sc-modal-body">
              <textarea ref={msgTextRef} readOnly value={formatWelcomeMessage(credModal)} />
            </div>
            <div className="sc-modal-foot">
              <button type="button" className="btn btn-line btn-sm" onClick={() => setCredModal(null)}>
                Close
              </button>
              <button type="button" className="btn btn-red btn-sm" onClick={handleCopy}>
                <Icon name="copy" /> Copy message
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Change Admin Password Modal */}
      {passModalOpen && (
        <div
          className="sc-modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPassModalOpen(false);
          }}
        >
          <form className="sc-modal-card" onSubmit={handleChangeAdminPass} autoComplete="off">
            <div className="sc-modal-head">
              <h3>Change Admin Password</h3>
              <button
                type="button"
                className="sc-modal-close"
                onClick={() => setPassModalOpen(false)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="sc-modal-body">
              <label className="field">
                Current password
                <PasswordInput
                  autoComplete="current-password"
                  value={pCur}
                  onChange={(e) => setPCur(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                New password (8 or more characters)
                <PasswordInput
                  autoComplete="new-password"
                  minLength={8}
                  value={pNew}
                  onChange={(e) => setPNew(e.target.value)}
                  required
                />
              </label>
              <label className="field" style={{ marginBottom: 0 }}>
                Confirm new password
                <PasswordInput
                  autoComplete="new-password"
                  minLength={8}
                  value={pNew2}
                  onChange={(e) => setPNew2(e.target.value)}
                  required
                />
              </label>
            </div>
            <div className="sc-modal-foot">
              <button
                type="button"
                className="btn btn-line btn-sm"
                onClick={() => setPassModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-red btn-sm" disabled={passSaving}>
                {passSaving ? 'Saving…' : 'Update password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Custom Confirmation Modal */}
      {confirmState && (
        <div
          className="sc-modal-backdrop"
          style={{ zIndex: 80 }}
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmState(null);
          }}
        >
          <div className="sc-modal-card sc-modal-confirm">
            <div className="sc-modal-head">
              <h3>{confirmState.title}</h3>
              <button
                type="button"
                className="sc-modal-close"
                onClick={() => setConfirmState(null)}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <div className="sc-modal-body">
              <p className="sc-confirm-text">{confirmState.message}</p>
            </div>
            <div className="sc-modal-foot">
              <button
                type="button"
                className="btn btn-line btn-sm"
                onClick={() => setConfirmState(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-red btn-sm"
                onClick={async () => {
                  const fn = confirmState.onConfirm;
                  setConfirmState(null);
                  await fn?.();
                }}
              >
                {confirmState.confirmLabel || 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`toast${toastMsg ? ' show' : ''}`} role="status" aria-live="polite">
        {toastMsg}
      </div>
    </div>
  );
}
