import React from 'react';
import { Radio, Gavel, Trophy, MapPin, Video, Shirt, Building2, Target } from 'lucide-react';

/**
 * Architectural & Live Product Visuals for Chapters 03 (Ecosystem) & 04 (Services).
 * Renders crisp Option-A (#000000 / #262626 / #FF2B2B / #FFFFFF) schematics and
 * authentic Sportsaal Bid / Score live telemetry previews without external 404s.
 */
export default function ServiceSchematicVisual({ slug, compact = false }) {
  const heightCls = compact ? 'h-full w-full' : 'h-full w-full';

  if (slug === 'auction-service-management') {
    return (
      <div className={`${heightCls} relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#000000] via-[#161616] to-[#262626] p-5`}>
        <div className="flex items-center justify-between border-b border-[#FFFFFF]/12 pb-3">
          <div className="flex items-center gap-2">
            <Gavel className="h-4 w-4 text-[#FF2B2B]" />
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[#FFFFFF] uppercase">
              Sportsaal Bid · Console
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF2B2B]/20 px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-[#FF2B2B] uppercase">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FF2B2B]" /> Live Floor
          </span>
        </div>

        <div className="my-auto grid grid-cols-3 gap-2.5 py-3">
          <div className="rounded-xl border border-[#FFFFFF]/12 bg-[#000000]/80 p-3">
            <div className="text-[9px] font-semibold tracking-wider text-[#FFFFFF]/45 uppercase">Current Bid</div>
            <div className="mt-1 text-base font-extrabold text-[#FFFFFF] sm:text-lg">₹ 45,000</div>
          </div>
          <div className="rounded-xl border border-[#FFFFFF]/12 bg-[#000000]/80 p-3">
            <div className="text-[9px] font-semibold tracking-wider text-[#FFFFFF]/45 uppercase">Purse Reserve</div>
            <div className="mt-1 text-base font-extrabold text-[#FFFFFF] sm:text-lg">Protected</div>
          </div>
          <div className="rounded-xl border border-[#FFFFFF]/12 bg-[#000000]/80 p-3">
            <div className="text-[9px] font-semibold tracking-wider text-[#FFFFFF]/45 uppercase">Screen Sync</div>
            <div className="mt-1 text-base font-extrabold text-[#FF2B2B] sm:text-lg">1080p SSE</div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.14em] text-[#FFFFFF]/55 uppercase">
          <span>Max-Bid Guard Active</span>
          <span>Excel &amp; PDF Ready</span>
        </div>
      </div>
    );
  }

  if (slug === 'sportsaal-score') {
    return (
      <div className={`${heightCls} relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#000000] via-[#1A1A1A] to-[#262626] p-5`}>
        <div className="flex items-center justify-between border-b border-[#FFFFFF]/12 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[#FF2B2B]" />
            <span className="text-[11px] font-semibold tracking-[0.16em] text-[#FFFFFF] uppercase">
              Sportsaal Score · OBS
            </span>
          </div>
          <span className="rounded-full border border-[#FFFFFF]/15 bg-[#000000]/70 px-2.5 py-0.5 text-[10px] font-semibold tracking-widest text-[#FFFFFF]/80 uppercase">
            1920×1080
          </span>
        </div>

        {/* Miniature authentic Scorebar Preview */}
        <div className="my-auto space-y-2 py-2">
          <div className="flex items-center justify-between overflow-hidden rounded-xl border border-[#FFFFFF]/15 bg-[#000000]/90 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              <span className="rounded bg-[#FF2B2B] px-2 py-0.5 text-[11px] font-extrabold text-[#FFFFFF]">
                XI
              </span>
              <div>
                <div className="text-sm font-extrabold tracking-tight text-[#FFFFFF]">
                  148/4 <span className="text-[11px] font-medium text-[#FFFFFF]/60">(16.3 ov)</span>
                </div>
                <div className="text-[10px] text-[#FFFFFF]/55">CRR 8.97 · Target 176</div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {['1', '4', '0', '6', 'W', '2'].map((b, i) => (
                <span
                  key={i}
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[9px] font-bold ${
                    b === 'W'
                      ? 'bg-[#FF2B2B] text-[#FFFFFF]'
                      : b === '4' || b === '6'
                      ? 'bg-[#262626] text-[#FFFFFF] border border-[#FFFFFF]/25'
                      : 'bg-[#FFFFFF]/10 text-[#FFFFFF]/80'
                  }`}
                >
                  {b}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[10px] font-semibold tracking-[0.14em] text-[#FFFFFF]/55 uppercase">
          <span>CricHeroes &amp; Custom Scorer</span>
          <span>FOUR / SIX / OUT FX</span>
        </div>
      </div>
    );
  }

  if (slug === 'venue-management') {
    return (
      <div className={`${heightCls} relative overflow-hidden bg-[#000000]`}>
        <img
          src="/assets/sportsaal-orizon/journey/cricket-ground.webp"
          alt="Championship floodlit cricket venue"
          className="h-full w-full object-cover opacity-80"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#000000] via-transparent to-[#000000]/40" />
        <div className="absolute right-4 bottom-4 flex items-center gap-1.5 rounded-full border border-[#FFFFFF]/20 bg-[#000000]/80 px-3 py-1 text-[10px] font-semibold tracking-wider text-[#FFFFFF] uppercase backdrop-blur-sm">
          <MapPin className="h-3 w-3 text-[#FF2B2B]" />
          <span>1000 Lux · Clay Turf</span>
        </div>
      </div>
    );
  }

  // Remaining Genuine Sportsaal Capabilities -> Architectural Telemetry Schematics
  const specMap = {
    'cricket-tournaments': { icon: Trophy, code: 'CUP SERIES // BCCI PANEL', metric: '8–32 Squads · Live Fixtures' },
    'professional-coaching': { icon: Target, code: 'BIOMECHANICS // 1:8 RATIO', metric: 'Video & Speed Radar' },
    'event-management': { icon: Building2, code: 'STADIUM OPS // TURNKEY', metric: 'LED Perimeter & Ceremonies' },
    'sports-technology': { icon: Video, code: 'BROADCAST // MULTI-CAM', metric: '1080p60 & Instant Replay' },
    'sportswear-products': { icon: Shirt, code: 'APPAREL // 170 GSM PRO-DRY', metric: 'Custom Jerseys & Willow' },
    'corporate-events': { icon: Building2, code: 'ENTERPRISE // CHAMPIONS CUP', metric: '30–3,000+ Employees' },
  };
  const cfg = specMap[slug] || { icon: Trophy, code: 'SPORTSAAL DELIVERY', metric: 'End-to-End Cricket' };
  const Icon = cfg.icon;

  return (
    <div className={`${heightCls} relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#161616] via-[#000000] to-[#262626]/85 p-5`}>
      {/* Architectural Pitch Grid Overlay */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 220"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
      >
        <defs>
          <pattern id={`grid-${slug}`} width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="#FFFFFF" strokeWidth="0.6" strokeOpacity="0.45" />
          </pattern>
        </defs>
        <rect width="400" height="220" fill={`url(#grid-${slug})`} />
        <ellipse cx="200" cy="110" rx="155" ry="88" fill="none" stroke="#FFFFFF" strokeWidth="1" strokeDasharray="5 5" strokeOpacity="0.6" />
        <rect x="148" y="92" width="104" height="36" rx="2" fill="none" stroke="#FF2B2B" strokeWidth="1.2" strokeOpacity="0.8" />
        <circle cx="200" cy="110" r="4" fill="#FF2B2B" />
      </svg>

      <div className="relative z-10 flex items-center justify-between">
        <span className="text-[10px] font-semibold tracking-[0.18em] text-[#FFFFFF]/70 uppercase">
          {cfg.code}
        </span>
        <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#FFFFFF]/15 bg-[#000000]/80 text-[#FF2B2B]">
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div className="relative z-10 flex items-center justify-between border-t border-[#FFFFFF]/12 pt-3 text-[10px] font-semibold tracking-[0.14em] text-[#FFFFFF]/80 uppercase">
        <span>Verified Spec</span>
        <span>{cfg.metric}</span>
      </div>
    </div>
  );
}
