import React from 'react';

export const SPORTSAAL_CHAPTERS = [
  { id: '#hero', code: 'STAGE 01', name: 'INTRODUCTION' },
  { id: '#ecosystem', code: 'STAGE 02', name: 'THE ECOSYSTEM' },
  { id: '#journey', code: 'STAGE 03', name: 'EVENT JOURNEY' },
  { id: '#services', code: 'STAGE 04', name: 'SERVICES' },
  { id: '#why-sportsaal', code: 'STAGE 05', name: 'WHY SPORTSAAL' },
  { id: '#technology', code: 'STAGE 06', name: 'SPORTS TECH' },
  { id: '#process', code: 'STAGE 07', name: 'HOW WE WORK' },
  { id: '#trusted-by', code: 'STAGE 08', name: 'TRUSTED BY' },
  { id: '#contact', code: 'STAGE 09', name: 'CONTACT' },
];

export default function StageHud({ activeStage = 0, progress = 0, onSelectChapter }) {
  const current = SPORTSAAL_CHAPTERS[activeStage] || SPORTSAAL_CHAPTERS[0];
  const formatted = Math.min(1, Math.max(0, progress)).toFixed(3);

  return (
    <aside
      aria-label="Chapter scroll progress indicator"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-30 px-4 sm:px-8 lg:bottom-5 lg:px-10"
    >
      <div className="pointer-events-auto mx-auto flex max-w-7xl items-center justify-between gap-4 rounded-2xl border border-[#F5F2EA]/12 bg-[#101713]/88 px-4 py-2.5 backdrop-blur-md shadow-2xl shadow-black/45 sm:px-6">
        {/* Active Chapter Readout */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="h-2 w-2 shrink-0 rounded-full bg-[#E53935]" />
          <div className="truncate text-[11px] font-semibold tracking-[0.18em] text-[#F5F2EA] uppercase">
            <span className="text-[#E53935]">{current.code}</span>
            <span className="mx-2 text-[#F5F2EA]/30">/ 09 ·</span>
            <span className="text-[#F5F2EA]/90">{current.name}</span>
          </div>
        </div>

        {/* Interactive Chapter Selector */}
        <div className="hidden items-center gap-1.5 md:flex" role="navigation" aria-label="Jump to chapter">
          {SPORTSAAL_CHAPTERS.map((ch, idx) => {
            const isActive = idx === activeStage;
            return (
              <button
                key={ch.id}
                type="button"
                title={`${ch.code} — ${ch.name}`}
                aria-label={`Jump to ${ch.code} ${ch.name}`}
                onClick={() => onSelectChapter?.(ch.id)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  isActive
                    ? 'w-6 bg-[#E53935]'
                    : 'w-2 bg-[#F5F2EA]/20 hover:bg-[#F5F2EA]/50'
                }`}
              />
            );
          })}
        </div>

        {/* Scroll Progress Counter */}
        <div className="flex shrink-0 items-center gap-3">
          <span className="text-[11px] font-semibold tabular-nums tracking-[0.16em] text-[#F5F2EA]/70 uppercase">
            PROGRESS <strong className="text-[#F5F2EA]">{formatted}</strong>
          </span>
          <div className="hidden h-1 w-16 overflow-hidden rounded-full bg-[#F5F2EA]/15 sm:block">
            <div
              className="h-full rounded-full bg-[#E53935] transition-all duration-100"
              style={{ width: `${Math.min(100, Math.max(4, progress * 100))}%` }}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
