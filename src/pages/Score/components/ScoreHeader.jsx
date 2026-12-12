import React from 'react';
import { Link } from 'react-router-dom';

export default function ScoreHeader({ homeTo = '/score', homeLabel = 'Sportsaal Score', right = null }) {
  return (
    <header className="top">
      <div className="top-in">
        <Link className="brand" to={homeTo} aria-label={homeLabel}>
          <span className="wordmark">
            SP
            <svg className="wm-ball" viewBox="0 0 32 32" aria-hidden="true">
              <circle cx="16" cy="16" r="15" fill="#e3211c" />
              <path d="M10.5 3.5c6.5 7.5 6.5 17.5 0 25" fill="none" stroke="#fff" strokeWidth="5" />
              <path
                d="M10.5 3.5c6.5 7.5 6.5 17.5 0 25"
                fill="none"
                stroke="#e3211c"
                strokeWidth="1.6"
                strokeDasharray="2 2.2"
              />
            </svg>
            RTSAAL
          </span>
          <span className="brand-tag">SCORE</span>
        </Link>
        {right}
      </div>
    </header>
  );
}
