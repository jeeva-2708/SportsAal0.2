import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import { auctionApi } from './utils/auctionApi.js';
import {
  DEFAULT_SETTINGS,
  leftText,
  rememberLeague,
  whenText,
} from './utils/auctionHelpers.js';
import { useToast } from './hooks/useToast.js';
import { LinksList, ToastBanner } from './components/AuctionComponents.jsx';
import PasswordInput from '../../components/common/PasswordInput/PasswordInput.jsx';
import './styles/auction.css';

const TOKEN_KEY = 'sportsaalbid-owner';

function credMessage(league, user, pass, name) {
  const site = `${window.location.origin}/auction`;
  return `🏏 SportsaalBid — auction access${name ? ' for ' + name.trim() : ''}
League: ${league}

Login: ${site}
Username: ${user}
Password: ${pass}

After you log in you get all your links: organizer (teams & players), auctioneer console, big screen, YouTube overlay and teams view.

⏱ Access time: add teams and players at your own pace. When you click "▶ Start auction" you have up to 12 hours. Access closes 5 hours after you first click "End auction" (you can still reopen and make changes within those 5 hours). Download the Excel/PDF results before access closes.`;
}

function waLink(phone, text) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.length === 10) d = '91' + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

function StatusBadge({ row }) {
  if (!row.customer) return <span className="pill own">OWN · NO TIMER</span>;
  if (row.blocked) return <span className="pill closed">BLOCKED</span>;
  if (!row.open) {
    return (
      <>
        <span className="pill closed">CLOSED</span>
        <small>Closed {whenText(row.ends_at)}</small>
      </>
    );
  }
  if (row.first_ended_at) {
    return (
      <>
        <span className="pill end">ENDED</span>
        <small>
          Ended {whenText(row.first_ended_at)}
          <br />
          Closes {whenText(row.ends_at)}
        </small>
      </>
    );
  }
  if (row.started_at) {
    return (
      <>
        <span className="pill run">AUCTION RUNNING</span>
        <small>
          Started {whenText(row.started_at)}
          <br />
          Closes by {whenText(row.ends_at)}
        </small>
      </>
    );
  }
  return (
    <>
      <span className="pill">NOT STARTED</span>
      <small>Setting up · timer not running</small>
    </>
  );
}

export default function AuctionOwnerPage() {
  const { toastState, showToast, copyText } = useToast();
  const [token, setTokenState] = useState(() => {
    try {
      return localStorage.getItem(TOKEN_KEY) || '';
    } catch {
      return '';
    }
  });
  const [loginPass, setLoginPass] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Create league form
  const [leagueType, setLeagueType] = useState('customer');
  const [leagueName, setLeagueName] = useState('');
  const [purse, setPurse] = useState('100000');
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [creating, setCreating] = useState(false);

  const [credInfo, setCredInfo] = useState(null);
  const [list, setList] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selectedLinksLeague, setSelectedLinksLeague] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const credRef = useRef(null);
  const linksRef = useRef(null);

  useEffect(() => {
    document.title = 'SportsaalBid Owner Panel';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex';
    document.head.appendChild(meta);
    return () => {
      document.head.removeChild(meta);
    };
  }, []);

  const setToken = useCallback((t) => {
    setTokenState(t || '');
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
  }, []);

  const callOwner = useCallback(
    async (fn) => {
      try {
        return await fn();
      } catch (err) {
        if (/OWNER_LOGIN/.test(err.message)) {
          setToken('');
          throw new Error('Please log in again.');
        }
        throw err;
      }
    },
    [setToken]
  );

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoadingList(true);
    try {
      const rows = await callOwner(() => auctionApi.ownerList(token));
      setList(rows || []);
      return rows || [];
    } catch (err) {
      showToast(err.message, 'warn');
      return [];
    } finally {
      setLoadingList(false);
    }
  }, [token, callOwner, showToast]);

  useEffect(() => {
    if (!token) return;
    refresh();
    const id = setInterval(() => {
      if (!document.hidden) refresh();
    }, 60000);
    return () => clearInterval(id);
  }, [token, refresh]);

  const handleOwnerLogin = async (e) => {
    e.preventDefault();
    setLoggingIn(true);
    try {
      const { token: t } = await auctionApi.ownerLogin(loginPass);
      setLoginPass('');
      setToken(t);
    } catch (err) {
      showToast(err.message, 'warn');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    try {
      await auctionApi.ownerLogout(token);
    } catch {
      // ignore
    }
    setToken('');
  };

  const showCreds = (league, user, pass, custPhone, custName) => {
    const msg = credMessage(league, user, pass, custName);
    setCredInfo({ title: league, msg, wa: waLink(custPhone, msg) });
    setTimeout(() => credRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    const isCust = leagueType === 'customer';
    const phoneDigits = phone.replace(/\D/g, '');
    if (isCust && phone.trim() && phoneDigits.length !== 10) {
      showToast('Phone number must be 10 digits.', 'warn');
      return;
    }
    setCreating(true);
    try {
      const r = await callOwner(() =>
        auctionApi.ownerCreate(token, {
          name: leagueName,
          settings: { ...DEFAULT_SETTINGS, purse: Number(purse) },
          customer: isCust,
          customerName,
          phone,
        })
      );
      if (isCust) {
        showCreds(leagueName.trim(), r.username, r.password, phone, customerName);
      } else {
        rememberLeague({
          id: r.id,
          slug: r.slug || r.id,
          name: leagueName.trim(),
          admin_key: r.admin_key,
          org_key: r.org_key,
          created: Date.now(),
        });
        showToast('Your league is ready — links are in the list below');
      }
      setLeagueName('');
      setPurse('100000');
      setCustomerName('');
      setPhone('');
      const updated = await refresh();
      if (!isCust) {
        const created = updated.find((y) => y.id === r.id);
        if (created) {
          setSelectedLinksLeague(created);
          setTimeout(
            () => linksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
            30
          );
        }
      }
    } catch (err) {
      showToast(err.message, 'warn');
    } finally {
      setCreating(false);
    }
  };

  const handleRowAction = async (x, act) => {
    if (act === 'links') {
      setSelectedLinksLeague(x);
      setTimeout(() => linksRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
      return;
    }

    let value = null;
    if (act === 'extend') {
      const h = window.prompt(
        `Extend ${x.name} by how many hours?\n(Use a minus number to take time away, e.g. -1)`,
        '2'
      );
      if (h === null) return;
      value = Math.round(Number(h) * 60);
      if (!value) {
        showToast('Enter a number of hours.', 'warn');
        return;
      }
    }
    if (
      act === 'block' &&
      !window.confirm(`Block ${x.name}? Every link for this league stops working until you unblock it.`)
    ) {
      return;
    }
    if (
      act === 'reset_password' &&
      !window.confirm(`Make a new password for ${x.name}? The old password stops working.`)
    ) {
      return;
    }
    if (
      act === 'reset_timer' &&
      !window.confirm(
        `Reset the timer for ${x.name}?\n\nStart/End times are cleared, so the customer gets a fresh 12-hour auction window (e.g. for a new season). Teams and players are kept.`
      )
    ) {
      return;
    }
    if (act === 'delete') {
      const typed = window.prompt(
        `Delete "${x.name}" for good? All teams, players and results are removed. This cannot be undone.\n\nType DELETE to confirm.`
      );
      if (typed !== 'DELETE') return;
    }

    setBusyId(x.id);
    try {
      const r = await callOwner(() => auctionApi.ownerAction(token, x.id, act, value));
      if (act === 'reset_password') {
        showCreds(x.name, r.username, r.password, x.phone, x.customer_name);
      }
      showToast(
        {
          extend: 'Time updated',
          block: 'Blocked',
          unblock: 'Unblocked',
          reset_password: 'New password made — send it to the customer',
          reset_timer: 'Timer reset',
          delete: 'League deleted',
        }[act]
      );
      if (act === 'delete' && selectedLinksLeague?.id === x.id) {
        setSelectedLinksLeague(null);
      }
      await refresh();
    } catch (err) {
      showToast(err.message, 'warn');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="sb-auction">
      <header className="nav">
        <div className="container nav-inner">
          <Link to="/auction" className="brand">
            <span className="brand-mark">🏏</span>
            <b>
              Sportsaal<span>Bid</span>
            </b>
          </Link>
          <span className="nav-status">
            Owner panel
            {token && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                style={{ marginLeft: 10 }}
                onClick={handleLogout}
              >
                Log out
              </button>
            )}
          </span>
        </div>
      </header>

      {!token ? (
        <section className="container" style={{ marginTop: 40, maxWidth: 460 }}>
          <form className="card-form" onSubmit={handleOwnerLogin}>
            <span className="kicker">OWNER ONLY</span>
            <h2 className="h2-sm">Owner login</h2>
            <label>
              Owner password
              <PasswordInput
                name="pass"
                required
                autoComplete="current-password"
                value={loginPass}
                onChange={(e) => setLoginPass(e.target.value)}
              />
            </label>
            <button className="btn btn-lime full" disabled={loggingIn}>
              {loggingIn ? 'Checking…' : 'Log in →'}
            </button>
          </form>
        </section>
      ) : (
        <section className="container" style={{ marginTop: 24 }}>
          <div className="create-grid">
            <form className="card-form" autoComplete="off" onSubmit={handleCreate}>
              <span className="kicker">NEW LEAGUE</span>
              <h2 className="h2-sm">Create a league</h2>
              <div className="radio-row">
                <label>
                  <input
                    type="radio"
                    name="type"
                    value="customer"
                    checked={leagueType === 'customer'}
                    onChange={() => setLeagueType('customer')}
                  />{' '}
                  Customer (rental · timer)
                </label>
                <label>
                  <input
                    type="radio"
                    name="type"
                    value="own"
                    checked={leagueType === 'own'}
                    onChange={() => setLeagueType('own')}
                  />{' '}
                  My own (no timer)
                </label>
              </div>
              <label>
                League name *
                <input
                  name="name"
                  required
                  maxLength={60}
                  placeholder="e.g. Veterans Premier League 2026"
                  value={leagueName}
                  onChange={(e) => setLeagueName(e.target.value)}
                />
              </label>
              <label>
                Team purse (₹)
                <input
                  name="purse"
                  type="number"
                  min="0"
                  step="100"
                  required
                  value={purse}
                  onChange={(e) => setPurse(e.target.value)}
                />
              </label>
              {leagueType === 'customer' && (
                <>
                  <div className="two">
                    <label>
                      Customer name
                      <input
                        name="customer"
                        maxLength={60}
                        placeholder="e.g. Ramesh"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                      />
                    </label>
                    <label>
                      Customer WhatsApp no.
                      <input
                        name="phone"
                        maxLength={15}
                        inputMode="tel"
                        placeholder="10-digit mobile"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                    </label>
                  </div>
                  <p className="note">
                    A unique username and password are created for this customer. The password is
                    shown <b>only once</b> — send it right away (you can make a new one later with
                    “New password”).
                  </p>
                </>
              )}
              <button className="btn btn-lime full" disabled={creating}>
                {creating ? 'Creating…' : 'Create league →'}
              </button>
            </form>

            {credInfo && (
              <div className="card-form" ref={credRef}>
                <span className="kicker">SEND TO THE CUSTOMER</span>
                <h2 className="h2-sm">{credInfo.title}</h2>
                <div className="cred-box">{credInfo.msg}</div>
                <div className="org-link-actions">
                  <button
                    type="button"
                    className="btn btn-lime btn-sm"
                    onClick={() => copyText(credInfo.msg, 'Message copied')}
                  >
                    Copy message
                  </button>
                  <a
                    className="btn btn-outline btn-sm"
                    href={credInfo.wa}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Send on WhatsApp ↗
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="card-form" style={{ marginTop: 20 }}>
            <div className="form-head">
              <h3>All leagues</h3>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={refresh}
                disabled={loadingList}
              >
                ↻ Refresh
              </button>
            </div>
            <div className="owner-wrap">
              <table className="owner-table">
                <thead>
                  <tr>
                    <th>League</th>
                    <th>Customer / login</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingList && !list.length ? (
                    <tr>
                      <td colSpan={4}>Loading…</td>
                    </tr>
                  ) : list.length ? (
                    list.map((x) => (
                      <tr key={x.id}>
                        <td>
                          <b>{x.name}</b>
                          <small>
                            Created {new Date(x.created_at).toLocaleDateString()} · {x.teams} teams
                            · {x.players} players · {x.sold} sold
                          </small>
                        </td>
                        <td>
                          {x.customer ? (
                            <>
                              {x.customer_name || '—'}
                              {x.phone ? <small>{x.phone}</small> : null}
                              <small>
                                Username: <b>{x.username}</b>
                              </small>
                            </>
                          ) : (
                            <small>You</small>
                          )}
                        </td>
                        <td>
                          <StatusBadge row={x} />
                          {x.extra_minutes ? (
                            <small>+{leftText(x.extra_minutes * 60000)} extended</small>
                          ) : null}
                        </td>
                        <td>
                          <div className="owner-acts">
                            <button
                              type="button"
                              className="btn btn-lime btn-sm"
                              onClick={() => handleRowAction(x, 'links')}
                            >
                              Links
                            </button>
                            {x.customer && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={busyId === x.id}
                                  onClick={() => handleRowAction(x, 'extend')}
                                >
                                  + Extend
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={busyId === x.id}
                                  onClick={() =>
                                    handleRowAction(x, x.blocked ? 'unblock' : 'block')
                                  }
                                >
                                  {x.blocked ? 'Unblock' : 'Block'}
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={busyId === x.id}
                                  onClick={() => handleRowAction(x, 'reset_password')}
                                >
                                  New password
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  disabled={busyId === x.id}
                                  onClick={() => handleRowAction(x, 'reset_timer')}
                                >
                                  Reset timer
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="btn btn-unsold btn-sm"
                              disabled={busyId === x.id}
                              onClick={() => handleRowAction(x, 'delete')}
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4}>No leagues yet.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {selectedLinksLeague && (
            <div className="card-form" ref={linksRef} style={{ marginTop: 20 }}>
              <span className="kicker">LINKS</span>
              <h2 className="h2-sm">
                {selectedLinksLeague.name}
                {selectedLinksLeague.customer ? ` · ${selectedLinksLeague.username}` : ''}
              </h2>
              <LinksList
                league={{ id: selectedLinksLeague.id, slug: selectedLinksLeague.slug }}
                adminKey={selectedLinksLeague.admin_key}
                orgKey={selectedLinksLeague.org_key}
                onCopy={copyText}
              />
            </div>
          )}
        </section>
      )}

      <ToastBanner toastState={toastState} />
    </div>
  );
}
