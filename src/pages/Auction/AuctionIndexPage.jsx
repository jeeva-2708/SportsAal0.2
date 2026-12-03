import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { auctionApi } from './utils/auctionApi.js';
import { linkFor, myLeagues, rememberLeague } from './utils/auctionHelpers.js';
import { useToast } from './hooks/useToast.js';
import { LinksList, ToastBanner } from './components/AuctionComponents.jsx';
import './styles/auction.css';

export default function AuctionIndexPage() {
  const { toastState, showToast, copyText } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [checking, setChecking] = useState(false);
  const [activeEntry, setActiveEntry] = useState(null);
  const [savedList, setSavedList] = useState(() => myLeagues());
  const linksCardRef = useRef(null);

  const showLinks = (entry) => {
    setActiveEntry(entry);
    setTimeout(() => {
      linksCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setChecking(true);
    try {
      const r = await auctionApi.customerLogin(username.trim(), password);
      if (r.error) throw new Error(r.error);
      const entry = {
        id: r.id,
        slug: r.slug || r.id,
        name: r.name,
        admin_key: r.admin_key,
        org_key: r.org_key,
        created: Date.parse(r.created) || Date.now(),
      };
      rememberLeague(entry);
      setSavedList(myLeagues());
      setPassword('');
      showLinks(entry);
      showToast('Logged in — your links are below');
    } catch (err) {
      showToast(err.message, 'warn');
    } finally {
      setChecking(false);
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
          <nav className={`nav-links ${menuOpen ? 'open' : ''}`}>
            <a href="#journey" onClick={() => setMenuOpen(false)}>
              How it works
            </a>
            <a href="#features" onClick={() => setMenuOpen(false)}>
              Features
            </a>
            <a
              href="#create"
              className="btn btn-lime btn-sm"
              onClick={() => setMenuOpen(false)}
            >
              Login
            </a>
          </nav>
          <button
            type="button"
            className="menu-btn"
            aria-label="Menu"
            onClick={() => setMenuOpen((v) => !v)}
          >
            ☰
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="container">
          <span className="eyebrow">
            <i /> LIVE CRICKET AUCTIONS
          </span>
          <h1>
            <span className="outline">Build the squad.</span>
            <br />
            Win every bid.
          </h1>
          <p className="lead">
            Log in with the username and password you received, send one link to your organizer for
            teams and players, then run the auction live — with a team view on every phone, a big
            screen at the venue and a YouTube overlay for the stream.
          </p>
          <div className="hero-cta">
            <a href="#create" className="btn btn-lime">
              Login →
            </a>
            <a href="#journey" className="btn btn-outline">
              How it works
            </a>
          </div>
          <div className="chips">
            <span>🏆 T20 leagues</span>
            <span>🏆 Box cricket</span>
            <span>🏆 Tennis-ball cricket</span>
            <span>⚡ Live on every phone</span>
            <span>📺 Big screen</span>
            <span>🎥 YouTube overlay</span>
          </div>
        </div>
      </section>

      <section id="create" className="container">
        <div className="create-grid">
          <form className="card-form" autoComplete="on" onSubmit={handleLogin}>
            <span className="kicker">STEP 1 · LOG IN</span>
            <h2 className="h2-sm">Open your auction</h2>
            <label>
              Username
              <input
                name="username"
                required
                maxLength={40}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="e.g. vpl4821"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                maxLength={60}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            <p className="note">
              Don&apos;t have a login yet? Contact SportsaalBid to rent the auction platform for
              your league.
            </p>
            <button className="btn btn-lime full" disabled={checking}>
              {checking ? 'Checking…' : 'Log in →'}
            </button>
          </form>

          {activeEntry && (
            <div className="card-form" ref={linksCardRef}>
              <span className="kicker">STEP 2 · SHARE THE LINKS</span>
              <h2 className="h2-sm">{activeEntry.name}</h2>
              <p className="note warn-note">
                🔒 Keep the <b>auctioneer</b> link to yourself. Anyone with the <b>organizer</b>{' '}
                link can edit teams and players. These links are also saved on this device under
                “Your leagues”.
              </p>
              <LinksList
                league={{ id: activeEntry.id, slug: activeEntry.slug }}
                adminKey={activeEntry.admin_key}
                orgKey={activeEntry.org_key}
                onCopy={copyText}
              />
            </div>
          )}

          {savedList.length > 0 && (
            <div className="card-form" id="mineCard">
              <span className="kicker">YOUR LEAGUES ON THIS DEVICE</span>
              <div className="mine">
                {savedList.map((x) => (
                  <div key={x.id} className="mine-row">
                    <div>
                      <strong>{x.name}</strong>
                      <small>Created {new Date(x.created || Date.now()).toLocaleDateString()}</small>
                    </div>
                    <div className="link-act">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => showLinks(x)}
                      >
                        Links
                      </button>
                      <a
                        className="btn btn-lime btn-sm"
                        href={linkFor('admin', x, x.admin_key)}
                      >
                        Auctioneer →
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="stats">
        <div className="container stats-grid">
          <div>
            <strong>1 link</strong>
            <span>for the organizer</span>
          </div>
          <div>
            <strong>Live</strong>
            <span>on every team&apos;s phone</span>
          </div>
          <div>
            <strong>2 cameras</strong>
            <span>in the stream overlay</span>
          </div>
          <div>
            <strong>One platform</strong>
            <span>From registration to results</span>
          </div>
        </div>
      </section>

      <section id="journey" className="journey">
        <div className="container">
          <span className="kicker">THE COMPLETE LEAGUE JOURNEY</span>
          <h2>One continuous flow. Nothing rebuilt.</h2>
          <div className="journey-steps">
            <div className="jstep">
              <b>1</b>
              <h3>Log in</h3>
              <p>Use the username and password you received. You get all the links instantly.</p>
            </div>
            <div className="jstep">
              <b>2</b>
              <h3>Send the organizer link</h3>
              <p>
                The organizer adds teams (with keyboard letters) and players with photo, CricHeroes
                number, stats and past tournaments.
              </p>
            </div>
            <div className="jstep">
              <b>3</b>
              <h3>Set purse &amp; bidding range</h3>
              <p>Team purse, squad limits and bid steps by price range — editable any time.</p>
            </div>
            <div className="jstep">
              <b>4</b>
              <h3>Run the auction</h3>
              <p>
                Load player by number, bid with ↑ ↓, Ctrl+S and the team&apos;s letter to sell.
                Teams over their limit are shown as out.
              </p>
            </div>
            <div className="jstep">
              <b>5</b>
              <h3>Everyone watches live</h3>
              <p>
                Team view on phones, big screen at the venue and a two-camera YouTube overlay — all
                update instantly.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="container section">
        <span className="kicker">CORE CAPABILITIES</span>
        <h2>Everything needed to run auction day.</h2>
        <div className="feature-grid">
          <article className="feature">
            <span className="ficon">⚡</span>
            <h3>Keyboard auctioneer</h3>
            <p>Player number, ↑/↓ to bid, Ctrl+S, team letter, Enter. Every action syncs live.</p>
          </article>
          <article className="feature">
            <span className="ficon">🛡️</span>
            <h3>Max-bid protection</h3>
            <p>
              Teams that can&apos;t afford the current bid are shown as out everywhere — and the
              server refuses the sale.
            </p>
          </article>
          <article className="feature">
            <span className="ficon">📺</span>
            <h3>Big screen &amp; team view</h3>
            <p>
              Current player, live bid, SOLD TO banner, and every team&apos;s squad and balance.
            </p>
          </article>
          <article className="feature">
            <span className="ficon">🎥</span>
            <h3>Stream overlay</h3>
            <p>
              1920×1080 OBS browser source with a 16:9 table camera window and a square auctioneer
              camera window.
            </p>
          </article>
        </div>
      </section>

      <footer className="footer">
        <div className="container">
          © 2026 SportsaalBid · Cricket auction ·{' '}
          <Link to="/auction/owner" style={{ color: 'inherit', opacity: 0.5 }}>
            Owner
          </Link>
        </div>
      </footer>

      <ToastBanner toastState={toastState} />
    </div>
  );
}
