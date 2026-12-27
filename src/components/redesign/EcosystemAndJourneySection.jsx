import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, Trophy, Target, Cpu, CheckCircle2 } from 'lucide-react';
import ServiceSchematicVisual from './ServiceSchematicVisual.jsx';

const ECOSYSTEM_NODES = [
  {
    id: 'venues',
    num: '01',
    title: 'Grounds & Floodlit Venues',
    category: 'Sports Infrastructure',
    icon: MapPin,
    slug: 'venue-management',
    summary:
      'End-to-end sports facility operations, natural clay pitch curation, 1000-lux floodlighting, and astroturf net scheduling.',
    connected: ['Greenfield Championship Ground', 'Champion Floodlit Turf & Nets'],
  },
  {
    id: 'tournaments',
    num: '02',
    title: 'Tournaments & Corporate Events',
    category: 'Competitions & Hospitality',
    icon: Trophy,
    slug: 'cricket-tournaments',
    summary:
      'Full-cycle T20 cups, knockout carnivals, multi-sport company sports days, BCCI-panel officiating, and ground coordination.',
    connected: ['Premier Corporate T20 Cup', 'Corporate Sports Day Productions'],
  },
  {
    id: 'coaching',
    num: '03',
    title: 'Coaching & Pro Apparel',
    category: 'Athlete Development & Kits',
    icon: Target,
    slug: 'professional-coaching',
    summary:
      'BCCI-certified academies, 1-on-1 video biomechanics camps paired with 170 GSM Pro-Dry sublimated team uniforms and gear.',
    connected: ['Junior Elite High-Performance Academy', 'Custom Match Kits & Willow Gear'],
  },
  {
    id: 'technology',
    num: '04',
    title: 'Digital Auctions & Live Broadcast',
    category: 'Sports Technology',
    icon: Cpu,
    slug: 'sports-technology',
    summary:
      'Integrated Sportsaal Bid player auctions, Sportsaal Score 1920×1080 OBS overlays, multi-cam 1080p streams, and speed radar.',
    connected: ['Sportsaal Bid Live Console', 'Sportsaal Score OBS Broadcast'],
  },
];

const JOURNEY_STAGES = [
  {
    num: '01',
    title: 'DISCOVER REQUIREMENTS',
    desc: 'Clarify tournament format, corporate group size, preferred dates, venue standards, and broadcast goals.',
  },
  {
    num: '02',
    title: 'PLAN THE EXPERIENCE',
    desc: 'Build fixture schedules, match rules, auction purse budgets, custom kit designs, and full operational timelines.',
  },
  {
    num: '03',
    title: 'PREPARE THE VENUE',
    desc: 'Prepare natural clay wickets or astroturf pitches, verify 1000-lux floodlights, dugouts, PA sound, and branding.',
  },
  {
    num: '04',
    title: 'ORGANIZE PARTICIPANTS',
    desc: 'Streamline team registrations, player profiles, squad auctions through Sportsaal Bid, and kit distribution.',
  },
  {
    num: '05',
    title: 'COORDINATE OPERATIONS',
    desc: 'Deploy BCCI-certified umpires, official scorers, catering, hospitality lounges, and on-ground medical support.',
  },
  {
    num: '06',
    title: 'EXECUTE THE EVENT',
    desc: 'Run live matchday action with multi-cam streaming, Sportsaal Score OBS scorecards, and smooth match transitions.',
  },
  {
    num: '07',
    title: 'DELIVER THE EXPERIENCE',
    desc: 'Host closing presentations with custom trophies, distribute photo/highlight archives, and compile final squad reports.',
  },
];

export default function EcosystemAndJourneySection({ ecosystemRef, journeyRef }) {
  const [activeNode, setActiveNode] = useState(0);
  const current = ECOSYSTEM_NODES[activeNode] || ECOSYSTEM_NODES[0];

  return (
    <>
      {/* =====================================================================
          CHAPTER 02 — THE SPORTSAAL ECOSYSTEM
          ===================================================================== */}
      <section
        id="ecosystem"
        ref={ecosystemRef}
        className="relative w-full border-t border-[#F5F2EA]/8 bg-[#101713] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-3xl space-y-4">
            <div className="eco-animate inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
              <span>02 / 09 · The Sportsaal Ecosystem</span>
            </div>
            <h2 className="eco-animate text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
              ONE ECOSYSTEM. EVERY SPORTING POSSIBILITY.
            </h2>
            <p className="eco-animate text-base font-normal leading-relaxed text-[#F5F2EA]/75">
              Sportsaal unifies ground management, league operations, coaching, apparel, player auctions, and live broadcast graphics into one connected delivery system.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Connected Division Matrix */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-7">
              {ECOSYSTEM_NODES.map((node, idx) => {
                const Icon = node.icon;
                const isActive = idx === activeNode;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setActiveNode(idx)}
                    onMouseEnter={() => setActiveNode(idx)}
                    className={`eco-animate flex flex-col justify-between rounded-2xl border p-6 text-left transition-all cursor-pointer ${
                      isActive
                        ? 'border-[#E53935]/70 bg-[#163D2D]/65 shadow-xl shadow-black/30'
                        : 'border-[#F5F2EA]/10 bg-[#141F1A]/80 hover:border-[#F5F2EA]/30'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-xs font-semibold tracking-[0.18em] ${
                            isActive ? 'text-[#E53935]' : 'text-[#F5F2EA]/45'
                          }`}
                        >
                          {node.num} · {node.category}
                        </span>
                        <Icon
                          className={`h-4 w-4 ${isActive ? 'text-[#E53935]' : 'text-[#F5F2EA]/45'}`}
                        />
                      </div>
                      <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#F5F2EA]">
                        {node.title}
                      </h3>
                      <p className="mt-2 text-sm font-normal leading-relaxed text-[#F5F2EA]/72">
                        {node.summary}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center gap-2 border-t border-[#F5F2EA]/10 pt-3 text-xs font-semibold text-[#F5F2EA]/85">
                      <span>Explore connection</span>
                      <ArrowUpRight className="h-3.5 w-3.5 text-[#E53935]" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Ecosystem Node Detail Card */}
            <div className="lg:col-span-5">
              <div className="eco-animate flex h-full flex-col justify-between rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A]/90 p-6 sm:p-8 shadow-2xl">
                <div>
                  <div className="mb-6 aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#F5F2EA]/10 bg-[#101713]">
                    <ServiceSchematicVisual slug={current.slug} />
                  </div>
                  <div className="text-xs font-semibold tracking-[0.18em] text-[#E53935] uppercase">
                    {current.num} · {current.category}
                  </div>
                  <h3 className="mt-1.5 text-2xl font-bold tracking-tight text-[#F5F2EA]">
                    {current.title}
                  </h3>
                  <p className="mt-3 text-sm font-normal leading-relaxed text-[#F5F2EA]/75">
                    {current.summary}
                  </p>
                  <ul className="mt-5 space-y-2.5 border-t border-[#F5F2EA]/10 pt-5">
                    {current.connected.map((item) => (
                      <li
                        key={item}
                        className="flex items-center gap-2.5 text-sm font-medium text-[#F5F2EA]/90"
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E53935]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-4">
                  <Link
                    to={`/services/${current.slug}`}
                    className="inline-flex items-center gap-2 rounded-full bg-[#163D2D] px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition hover:bg-[#E53935]"
                  >
                    <span>View {current.title}</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER 03 — THE SPORTING EVENT JOURNEY (7-Stage Vertical Progression)
          ===================================================================== */}
      <section
        id="journey"
        ref={journeyRef}
        className="relative w-full border-t border-[#F5F2EA]/8 bg-[#0D1310] py-24 sm:py-32"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-10">
          {/* Left Sticky Editorial Frame */}
          <div className="lg:col-span-5">
            <div className="space-y-6 lg:sticky lg:top-28">
              <div className="inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
                <span>03 / 09 · The Sporting Event Journey</span>
              </div>

              <h2 className="text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-4xl lg:text-5xl">
                SEVEN STAGES FROM FIRST BRIEF TO CHAMPIONSHIP DELIVERY.
              </h2>

              <p className="text-sm font-normal leading-relaxed text-[#F5F2EA]/75 sm:text-base">
                Every successful corporate cup or club tournament follows a structured sequence of venue, squad, officiating, and broadcast milestones managed end-to-end by our team.
              </p>

              <div className="editorial-mask-reveal aspect-[16/10] w-full overflow-hidden rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A] shadow-2xl">
                <img
                  src="/assets/sportsaal-orizon/journey/cricket-ground.webp"
                  alt="Prepared championship cricket pitch under stadium floodlights"
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
            </div>
          </div>

          {/* Right Vertical 7-Stage Cards */}
          <div className="space-y-4 lg:col-span-7">
            {JOURNEY_STAGES.map((stage) => (
              <div
                key={stage.num}
                className="journey-stage-card rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-6 backdrop-blur-sm transition-colors hover:border-[#E53935]/45 sm:p-7"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6">
                  <span className="shrink-0 text-2xl font-extrabold tracking-tight text-[#E53935]">
                    {stage.num}
                  </span>
                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold tracking-tight text-[#F5F2EA] uppercase">
                      {stage.title}
                    </h3>
                    <p className="text-sm font-normal leading-relaxed text-[#F5F2EA]/75">
                      {stage.desc}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
