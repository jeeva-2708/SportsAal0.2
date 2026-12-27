import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import ServiceSchematicVisual from './ServiceSchematicVisual.jsx';

const SERVICE_DEFAULT_HIGHLIGHTS = {
  'venue-management': [
    'Natural clay turf wickets & floodlit arenas',
    'Pro bowling machine lanes & covered pavilions',
    'Year-round ground maintenance & slot scheduling',
  ],
  'cricket-tournaments': [
    'End-to-end fixtures & team registration',
    'BCCI-panel umpires & official match scorers',
    'Digital ball-by-ball scoring & awards ceremony',
  ],
  'professional-coaching': [
    'BCCI Level-1 & Level-2 certified mentors',
    'Dual-angle video biomechanics & speed radar',
    'Low 1:8 coach-to-player batch focus',
  ],
  'event-management': [
    'Multi-sport corporate sports day execution',
    'Stage audio, emceeing, lighting & perimeter LEDs',
    'VIP pavilion hospitality & medical/physio support',
  ],
  'sports-technology': [
    '1080p60 multi-camera YouTube / OTT broadcast',
    'Instant slow-motion replays & wagon wheels',
    'Radar speed tracking & big-screen scoreboard sync',
  ],
  'sportswear-products': [
    'Custom 170 GSM breathable Pro-Dry jerseys',
    '3D kit mockups within 48 hours of inquiry',
    'English Willow bats & leather tournament balls',
  ],
  'corporate-events': [
    'Enterprise leagues for 30 to 3,000+ employees',
    'HR-zero-hassle logistics & ground bookings',
    'Leadership turf offsites with hospitality',
  ],
  'auction-service-management': [
    'Real-time max-bid squad purse protection',
    '1920×1080 projector screen & OBS overlays',
    'One-click Excel (.xlsx), PDF & CSV squad exports',
  ],
  'sportsaal-score': [
    'CricHeroes link sync & built-in ball-by-ball scorer',
    '1920×1080 transparent OBS browser overlays',
    'Instant FOUR, SIX & OUT animations across streams',
  ],
};

const WHY_PILLARS = [
  {
    code: '01',
    title: 'Sports-Focused Expertise',
    desc: 'Every operation is engineered around real cricket conditions—from clay pitch preparation and night floodlighting to match refereeing.',
  },
  {
    code: '02',
    title: 'Coordinated Matchday Delivery',
    desc: 'Schedules, team arrivals, officiating, hospitality, medical support, and presentations run under one unified operations desk.',
  },
  {
    code: '03',
    title: 'Integrated Service Offerings',
    desc: 'Ground bookings, league execution, BCCI-certified coaching academies, and 170 GSM Pro-Dry team uniforms work together cleanly.',
  },
  {
    code: '04',
    title: 'Digital Sports Solutions',
    desc: 'Purpose-built Sportsaal Bid and Sportsaal Score software bring digital purse control, CricHeroes syncing, and OBS graphics to every league.',
  },
  {
    code: '05',
    title: 'End-to-End Support',
    desc: 'One accountable partner from initial tournament planning through closing trophies, broadcast clips, and squad reports.',
  },
];

const COMPARISON_ROWS = [
  {
    dimension: 'Venue & Pitch Readiness',
    separate: 'Separate turf inquiries, uncertain lighting & inconsistent pitch care',
    sportsaal: 'Curated grounds, 1000-lux floodlights, dugouts & scheduled slot operations',
  },
  {
    dimension: 'Fixtures & Officiating',
    separate: 'Manual group tables & unstandardized umpire coordination',
    sportsaal: 'Managed tournament draws, BCCI-panel umpires & official scoring coverage',
  },
  {
    dimension: 'Player Auctions & Broadcast',
    separate: 'Error-prone spreadsheets & static manual stream overlays',
    sportsaal: 'Sportsaal Bid live console + Sportsaal Score 1920×1080 OBS broadcast graphics',
  },
  {
    dimension: 'Team Apparel & Gear',
    separate: 'Disconnected third-party kit vendors & late sizing deliveries',
    sportsaal: 'Custom sublimated Pro-Dry kits, name-tagged packs & willow/ball bundles',
  },
];

export default function ServicesAndWhySection({
  servicesRef,
  whyRef,
  activeServices = [],
}) {
  return (
    <>
      {/* =====================================================================
          CHAPTER 04 — OUR INTEGRATED SERVICES (Clean Vertical Responsive Grid)
          ===================================================================== */}
      <section
        id="services"
        ref={servicesRef}
        className="relative w-full border-t border-[#F5F2EA]/8 bg-[#101713] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
            <div className="max-w-3xl space-y-4">
              <div className="services-reveal inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
                <span>04 / 09 · Our Integrated Services</span>
              </div>
              <h2 className="services-reveal text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
                EVERY DETAIL. EVERY MATCH. EVERY EXPERIENCE.
              </h2>
            </div>
            <p className="services-reveal max-w-md text-sm font-normal leading-relaxed text-[#F5F2EA]/75">
              Explore all nine verified Sportsaal capabilities tailored for academies, corporate teams, associations, and tournament organizers.
            </p>
          </div>

          {/* Normal Vertical 3-Column Responsive Grid (ZERO horizontal scroll) */}
          <div className="mt-14 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {activeServices.map((svc, idx) => {
              const firstItemHighlights = Array.isArray(svc.items?.[0]?.highlights)
                ? svc.items[0].highlights.slice(0, 3)
                : null;
              const features =
                firstItemHighlights && firstItemHighlights.length > 0
                  ? firstItemHighlights
                  : SERVICE_DEFAULT_HIGHLIGHTS[svc.slug] || [];

              return (
                <article
                  key={svc.id || svc.slug}
                  className="service-card-item group flex flex-col justify-between overflow-hidden rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A]/90 transition-all hover:border-[#E53935]/55"
                >
                  <div>
                    <div className="relative h-52 w-full overflow-hidden border-b border-[#F5F2EA]/10 bg-[#101713]">
                      <ServiceSchematicVisual slug={svc.slug} compact />
                      <span className="absolute top-3.5 left-4 rounded-full border border-[#F5F2EA]/20 bg-[#101713]/85 px-3 py-1 text-[11px] font-semibold tracking-[0.14em] text-[#F5F2EA] backdrop-blur-sm">
                        0{idx + 1}
                      </span>
                    </div>

                    <div className="space-y-3 p-6">
                      <div className="text-[11px] font-semibold tracking-[0.16em] text-[#F5F2EA]/50 uppercase">
                        {svc.category || 'Sportsaal Service'}
                      </div>
                      <h3 className="text-xl font-semibold tracking-tight text-[#F5F2EA]">
                        {svc.title}
                      </h3>
                      <p className="text-sm font-normal leading-relaxed text-[#F5F2EA]/75">
                        {svc.short_description}
                      </p>

                      {features.length > 0 && (
                        <ul className="space-y-2 border-t border-[#F5F2EA]/10 pt-4">
                          {features.map((feat) => (
                            <li
                              key={feat}
                              className="flex items-start gap-2.5 text-xs font-medium text-[#F5F2EA]/80"
                            >
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E53935]" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#F5F2EA]/10 px-6 py-4">
                    <Link
                      to={`/services/${svc.slug}`}
                      className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition-colors group-hover:text-[#E53935]"
                    >
                      <span>Explore Service</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER 05 — WHY SPORTSAAL
          ===================================================================== */}
      <section
        id="why-sportsaal"
        ref={whyRef}
        className="relative w-full border-t border-[#F5F2EA]/8 bg-[#0D1310] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-3xl space-y-4">
            <div className="why-animate inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
              <span>05 / 09 · Why Sportsaal</span>
            </div>
            <h2 className="why-animate text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
              ONE PARTNER. A COMPLETE SPORTING EXPERIENCE.
            </h2>
            <p className="why-animate text-base font-normal leading-relaxed text-[#F5F2EA]/75">
              Instead of coordinating venues, scorers, broadcasters, kit suppliers, and umpires separately, Sportsaal delivers everything cohesively.
            </p>
          </div>

          {/* 5 Verified Differentiators */}
          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {WHY_PILLARS.map((item) => (
              <div
                key={item.code}
                className="why-animate flex flex-col justify-between rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-6"
              >
                <div>
                  <span className="text-xs font-bold tracking-[0.18em] text-[#E53935]">
                    {item.code}
                  </span>
                  <h3 className="mt-3 text-base font-semibold text-[#F5F2EA]">{item.title}</h3>
                  <p className="mt-2.5 text-sm font-normal leading-relaxed text-[#F5F2EA]/72">
                    {item.desc}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Clean Architectural Comparison */}
          <div className="why-animate mt-10 overflow-hidden rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A]/90">
            <div className="grid grid-cols-1 border-b border-[#F5F2EA]/10 bg-[#163D2D]/50 px-6 py-4 text-xs font-semibold tracking-[0.16em] text-[#F5F2EA]/75 uppercase md:grid-cols-12">
              <div className="md:col-span-4">Operational Pillar</div>
              <div className="hidden md:col-span-4 md:block">Multiple Disconnected Vendors</div>
              <div className="hidden md:col-span-4 md:block text-[#F5F2EA]">With Sportsaal</div>
            </div>
            <div className="divide-y divide-[#F5F2EA]/10">
              {COMPARISON_ROWS.map((row) => (
                <div
                  key={row.dimension}
                  className="grid grid-cols-1 gap-3 px-6 py-5 md:grid-cols-12 md:items-center md:gap-6"
                >
                  <div className="text-sm font-semibold text-[#F5F2EA] md:col-span-4">
                    {row.dimension}
                  </div>
                  <div className="text-sm font-normal text-[#F5F2EA]/50 md:col-span-4">
                    {row.separate}
                  </div>
                  <div className="flex items-start gap-2.5 text-sm font-medium text-[#F5F2EA]/95 md:col-span-4">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                    <span>{row.sportsaal}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
