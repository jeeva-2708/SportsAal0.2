import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

const TEXT = { four: '4', six: '6', out: 'OUT' };
const SUB = { four: 'Senthil Kumar  54 (36)', six: 'Senthil Kumar  60 (37)', out: 'Naveen  23 (15)' };

export default function ScoreFxPreviewPage() {
  const [searchParams] = useSearchParams();
  const [secs, setSecs] = useState(3);
  const [scale, setScale] = useState(() => Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
  const stageRef = useRef(null);

  useEffect(() => {
    document.title = 'FOUR / SIX / OUT transition preview';
    const onResize = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const play = useCallback(
    (type) => {
      const stage = stageRef.current;
      if (!stage || !TEXT[type]) return;
      const ms = (Number(secs) || 3) * 1000;
      const rim = Array.from(
        { length: 11 },
        (_, i) => `<i class="e" style="transform:translateZ(${(i - 5) * 3}px)"></i>`
      ).join('');
      stage.innerHTML = `<div class="fxc fx-${type}" style="--fx:${ms}ms"><div class="flare"></div>
        <div class="fx3d"><div class="coin">${rim}<div class="face front"><div><b class="${TEXT[type].length > 1 ? 'word' : ''}">${TEXT[type]}</b></div></div><div class="face back"><div><img src="/score/sportsaal-logo.png" alt="" /></div></div></div></div>
        <div class="sub">${SUB[type]}</div></div>`;
    },
    [secs]
  );

  useEffect(() => {
    const auto = searchParams.get('play');
    if (auto) play(auto);
  }, [searchParams, play]);

  return (
    <div style={{ position: 'fixed', inset: 0, background: '#1d1d22', fontFamily: '"Barlow", Arial, sans-serif', color: '#fff' }}>
      <style>{`
        .fxp-tools { position: fixed; left: 0; right: 0; top: 0; z-index: 5; display: flex; gap: 10px; align-items: center; padding: 12px 16px; background: rgba(0, 0, 0, .6); }
        .fxp-tools button { padding: 9px 18px; border: 0; border-radius: 8px; background: #e3211c; color: #fff; font: 700 15px "Barlow", Arial; cursor: pointer; }
        .fxp-tools label { margin-left: auto; font-size: 14px; }
        .fxp-view { position: absolute; inset: 0; overflow: hidden; background: #2f6b3a; }
        .fxp-stage { position: absolute; left: 50%; top: 50%; width: 1920px; height: 1080px; transform-origin: center; }
        .fxc { position: absolute; inset: 0; pointer-events: none; animation: fxfade var(--fx, 3000ms) both; }
        .fx3d { position: absolute; inset: 0; perspective: 1700px; perspective-origin: 50% 46%; }
        .coin { --d: 560px; --t: 30px; position: absolute; left: 50%; top: 46%; width: var(--d); height: var(--d); margin: calc(var(--d) / -2) 0 0 calc(var(--d) / -2); transform-style: preserve-3d; animation: coin var(--fx, 3000ms) both; }
        .coin > * { position: absolute; inset: 0; border-radius: 50%; }
        .coin .e { background: linear-gradient(120deg, #f2f4f6, #7d848c 30%, #e6e9ec 52%, #5b6168 74%, #cfd4d9); }
        .coin .e:nth-child(odd) { background: linear-gradient(120deg, #9aa0a8, #33373c 40%, #8a9098 60%, #2a2d31); }
        .face { backface-visibility: hidden; -webkit-backface-visibility: hidden; display: grid; place-items: center;
          background: conic-gradient(from 20deg, #f5f7f9, #878e96 12%, #e9ecef 22%, #6a7078 36%, #f0f2f4 50%, #7a8189 62%, #dfe3e7 76%, #646a72 88%, #f5f7f9);
          box-shadow: inset 0 0 0 5px rgba(255, 255, 255, .55), inset 0 0 0 9px rgba(0, 0, 0, .35); }
        .face *, .face::before, .face *::after { backface-visibility: hidden; -webkit-backface-visibility: hidden; }
        .face.front { transform: translateZ(calc(var(--t) / 2 + 1px)); }
        .face.back { transform: rotateY(180deg) translateZ(calc(var(--t) / 2 + 1px)); }
        .face::before { content: ""; position: absolute; inset: 40px; border-radius: 50%;
          background: conic-gradient(from 200deg, var(--glow) 0 16%, transparent 16% 30%, var(--glow) 30% 52%, transparent 52% 68%, var(--glow) 68% 82%, transparent 82%);
          filter: blur(3px) brightness(1.3); box-shadow: 0 0 34px var(--glow); }
        .face > div { position: relative; width: calc(100% - 112px); height: calc(100% - 112px); border-radius: 50%; display: grid; place-items: center; overflow: hidden; box-shadow: 0 0 0 6px #2b2f35, inset 0 0 60px rgba(0, 0, 0, .45); }
        .front > div { background: radial-gradient(circle at 34% 26%, #4a5f9e, #1d2a57 55%, #101937); color: #fff; }
        .front > div::after { content: ""; position: absolute; inset: 0; background: linear-gradient(125deg, rgba(255, 255, 255, .28) 0 22%, transparent 42%); }
        .front b { position: relative; z-index: 1; font: italic 800 330px/1 "Barlow Condensed", Impact, sans-serif; letter-spacing: -.01em; text-shadow: 0 8px 0 rgba(0, 0, 0, .35), 0 0 40px rgba(255, 255, 255, .25); transform: translateY(-8px); }
        .front b.word { font-size: 190px; }
        .back > div { background: #fff; box-shadow: 0 0 0 6px #2b2f35, inset 0 0 40px rgba(0, 0, 0, .12); }
        .back img { width: 88%; display: block; }
        .flare { position: absolute; left: 50%; top: 14%; width: 520px; height: 60px; margin-left: -260px; background: radial-gradient(closest-side, #fff, #ffd9a0 22%, rgba(255, 170, 60, .5) 45%, transparent 70%); border-radius: 50%; animation: flare var(--fx, 3000ms) both; }
        .sub { position: absolute; left: 50%; top: calc(46% + 320px); transform: translateX(-50%); padding: 10px 28px; background: #14100f; border-left: 8px solid var(--glow); font: italic 800 44px/1.1 "Barlow Condensed", Impact, sans-serif; text-transform: uppercase; letter-spacing: .03em; white-space: nowrap; animation: sub var(--fx, 3000ms) both; }
        .fx-four { --glow: #ff3b2f; } .fx-six { --glow: #ffb300; } .fx-out { --glow: #ff2a1f; }
        @keyframes coin {
          0%   { transform: translate3d(0, -360px, -2600px) rotateX(70deg) rotateY(-560deg) rotateZ(-30deg); animation-timing-function: cubic-bezier(.2, .7, .3, 1); }
          30%  { transform: translate3d(0, 0, 0) rotateX(0) rotateY(0) rotateZ(0); animation-timing-function: ease-in-out; }
          34%  { transform: translate3d(0, 0, 60px) rotateX(-4deg) rotateY(8deg) rotateZ(0); }
          52%  { transform: translate3d(0, 0, 0) rotateX(3deg) rotateY(-10deg) rotateZ(0); animation-timing-function: cubic-bezier(.6, 0, .3, 1); }
          64%  { transform: translate3d(0, 0, 40px) rotateX(0) rotateY(172deg) rotateZ(0); animation-timing-function: ease-in-out; }
          84%  { transform: translate3d(0, 0, 0) rotateX(-3deg) rotateY(190deg) rotateZ(0); animation-timing-function: cubic-bezier(.6, 0, .9, .5); }
          100% { transform: translate3d(520px, 80px, 1500px) rotateX(-20deg) rotateY(300deg) rotateZ(18deg); }
        }
        @keyframes fxfade { 0% { opacity: 0; } 4%, 86% { opacity: 1; } 100% { opacity: 0; } }
        @keyframes flare { 0% { transform: scale(0); opacity: 0; } 5% { transform: scale(1); opacity: 1; } 16%, 100% { transform: scale(.2, .1); opacity: 0; } }
        @keyframes sub { 0%, 30% { opacity: 0; transform: translate(-50%, 30px); } 36%, 82% { opacity: 1; transform: translate(-50%, 0); } 90%, 100% { opacity: 0; transform: translate(-50%, 30px); } }
      `}</style>
      <div className="fxp-tools">
        <button type="button" onClick={() => play('four')}>Play FOUR</button>
        <button type="button" onClick={() => play('six')}>Play SIX</button>
        <button type="button" onClick={() => play('out')}>Play OUT</button>
        <label>
          Seconds{' '}
          <input
            type="number"
            min={2}
            max={8}
            step={0.5}
            value={secs}
            onChange={(e) => setSecs(e.target.value)}
            style={{ width: 60 }}
          />
        </label>
      </div>
      <div className="fxp-view">
        <div
          ref={stageRef}
          className="fxp-stage"
          style={{ transform: `translate(-50%, -50%) scale(${scale})` }}
        />
      </div>
    </div>
  );
}
