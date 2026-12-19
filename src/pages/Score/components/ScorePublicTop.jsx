import React from 'react';
import { Link } from 'react-router-dom';

// The top bar of the public Score pages (viewer and search): brand, the organiser's logo, search, Install and Share.
export default function ScorePublicTop({ shareHidden = false }) {
  return (
    <>
      <header className="w-top">
        <Link className="w-brand" to="/score/find" aria-label="Sportsaal Score home">
          SP
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="15" fill="#e3211c" />
            <path d="M10.5 3.5c6.5 7.5 6.5 17.5 0 25" fill="none" stroke="#fff" strokeWidth="5" />
            <path d="M10.5 3.5c6.5 7.5 6.5 17.5 0 25" fill="none" stroke="#e3211c" strokeWidth="1.6" strokeDasharray="2 2.2" />
          </svg>
          RTSAAL <em>SCORE</em>
        </Link>
        <img id="brandLogo" className="w-brandlogo" alt="" hidden />
        <span className="w-grow" />
        <form className="w-find" id="topFind" role="search" autoComplete="off">
          <input
            name="q"
            maxLength={300}
            placeholder="Match or tournament ID"
            aria-label="Search by match ID or tournament ID"
            autoCapitalize="characters"
            spellCheck="false"
          />
          <button aria-label="Search">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
              <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
            <span>Search</span>
          </button>
        </form>
        <button type="button" className="w-btn" id="install" hidden>
          Install app
        </button>
        <button type="button" className="w-btn" id="share" hidden={shareHidden}>
          Share
        </button>
      </header>
      <div className="w-stripe" id="stripe" />
    </>
  );
}
