import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Gavel, Radio } from 'lucide-react';
import ServiceSchematicVisual from './ServiceSchematicVisual.jsx';

const PROCESS_FLOW = [
  {
    num: '01',
    title: 'Initial Consultation',
    desc: 'Share your league concept, venue preferences, team count, or digital broadcast requirements through our inquiry desk.',
  },
  {
    num: '02',
    title: 'Tailored Blueprint',
    desc: 'Receive a clear schedule, ground allocation, equipment & uniform mockup plan, and digital platform provisioning.',
  },
  {
    num: '03',
    title: 'On-Ground & Digital Setup',
    desc: 'Our team configures wickets, lighting, auction rooms, OBS scorecards, and officiating crews ahead of kick-off.',
  },
  {
    num: '04',
    title: 'Seamless Matchday Execution',
    desc: 'Enjoy stress-free delivery from opening toss to closing presentation, complete with squad exports and highlight assets.',
  },
];

export default function TechAndProcessSection({ technologyRef, processRef }) {
  return (
    <>
      {/* =====================================================================
          CHAPTER 06 — SPORTS TECHNOLOGY (Sportsaal Bid + Sportsaal Score)
          ===================================================================== */}
      <section
        id="technology"
        ref={technologyRef}
        className="relative w-full border-t border-[#F5F2EA]/8 bg-[#101713] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-3xl space-y-4">
            <div className="tech-animate inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
              <span>06 / 09 · Sports Technology</span>
            </div>
            <h2 className="tech-animate text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
              TECHNOLOGY THAT MOVES THE GAME FORWARD.
            </h2>
            <p className="tech-animate text-base font-normal leading-relaxed text-[#F5F2EA]/75">
              Sportsaal builds purpose-engineered software platforms for cricket player auctions and live broadcast scorecards—keeping real-time operations fast and accurate.
            </p>
          </div>

          <div className="mt-14 space-y-10">
            {/* Sportsaal Bid Showcase Row */}
            <div className="tech-animate grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A]/90 p-6 sm:p-10 lg:grid-cols-12">
              <div className="space-y-5 lg:col-span-6">
                <div className="inline-flex items-center gap-2.5 text-xs font-semibold tracking-[0.18em] text-[#E53935] uppercase">
                  <Gavel className="h-4 w-4" />
                  <span>Sportsaal Bid · Player Auction Platform</span>
                </div>
                <h3 className="text-2xl font-bold tracking-tight text-[#F5F2EA] sm:text-3xl">
                  Turnkey Live Player Auction Console
                </h3>
                <p className="text-sm font-normal leading-relaxed text-[#F5F2EA]/75 sm:text-base">
                  Run transparent cricket auctions with player profile setup, automatic max-bid purse protection, synchronized 1920×1080 projector screens, YouTube/OBS overlays, mobile captain purse trackers, and instant Excel/PDF squad reports.
                </p>

                <ul className="space-y-2.5 pt-1">
                  {[
                    'Organizer desk, Auctioneer keyboard console, Big Screen & OBS overlay',
                    'Real-time Server-Sent Events (SSE) synchronization across displays',
                    'Downloadable Excel (.xlsx), PDF, and CSV team squad sheets',
                  ].map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-2.5 text-sm font-medium text-[#F5F2EA]/85"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-3 pt-3">
                  <Link
                    to="/auction"
                    className="inline-flex items-center gap-2 rounded-full bg-[#E53935] px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition hover:bg-[#C62828]"
                  >
                    <span>Open Sportsaal Bid</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/services/auction-service-management"
                    className="inline-flex items-center gap-2 rounded-full border border-[#F5F2EA]/20 bg-[#101713] px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition hover:border-[#F5F2EA]"
                  >
                    <span>Service Overview</span>
                  </Link>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#F5F2EA]/12 bg-[#101713] shadow-xl">
                  <ServiceSchematicVisual slug="auction-service-management" />
                </div>
              </div>
            </div>

            {/* Sportsaal Score Showcase Row (Alternating) */}
            <div className="tech-animate grid grid-cols-1 items-center gap-8 rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A]/90 p-6 sm:p-10 lg:grid-cols-12">
              <div className="order-2 lg:order-1 lg:col-span-6">
                <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[#F5F2EA]/12 bg-[#101713] shadow-xl">
                  <ServiceSchematicVisual slug="sportsaal-score" />
                </div>
              </div>

              <div className="order-1 space-y-5 lg:order-2 lg:col-span-6">
                <div className="inline-flex items-center gap-2.5 text-xs font-semibold tracking-[0.18em] text-[#E53935] uppercase">
                  <Radio className="h-4 w-4" />
                  <span>Sportsaal Score · Live OBS Broadcast Graphics</span>
                </div>
                <h3 className="text-2xl font-bold tracking-tight text-[#F5F2EA] sm:text-3xl">
                  Live Cricket Scoring &amp; 1920×1080 OBS Overlays
                </h3>
                <p className="text-sm font-normal leading-relaxed text-[#F5F2EA]/75 sm:text-base">
                  Connect public CricHeroes match links or score directly ball-by-ball to drive broadcast-ready 1920×1080 transparent OBS browser overlays with multiple seasonal themes, instant FOUR/SIX/OUT animations, and separate stream keys per ground.
                </p>

                <ul className="space-y-2.5 pt-1">
                  {[
                    'Syncs live CricHeroes fixtures or built-in ball-by-ball scorer',
                    'Multiple broadcast themes, team colors, sponsors & instant FX triggers',
                    'Multi-stream ground support via unique persistent OBS browser links',
                  ].map((line) => (
                    <li
                      key={line}
                      className="flex items-start gap-2.5 text-sm font-medium text-[#F5F2EA]/85"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-3 pt-3">
                  <Link
                    to="/score/login"
                    className="inline-flex items-center gap-2 rounded-full bg-[#E53935] px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition hover:bg-[#C62828]"
                  >
                    <span>Open Sportsaal Score</span>
                    <ArrowUpRight className="h-4 w-4" />
                  </Link>
                  <Link
                    to="/services/sportsaal-score"
                    className="inline-flex items-center gap-2 rounded-full border border-[#F5F2EA]/20 bg-[#101713] px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition hover:border-[#F5F2EA]"
                  >
                    <span>Service Overview</span>
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          CHAPTER 07 — HOW WE WORK (Workflow Overview)
          ===================================================================== */}
      <section
        id="process"
        ref={processRef}
        className="relative w-full border-t border-[#F5F2EA]/8 bg-[#0D1310] py-24 sm:py-32"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-3xl space-y-4">
            <div className="process-animate inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
              <span>07 / 09 · How We Work</span>
            </div>
            <h2 className="process-animate text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
              FROM THE FIRST IDEA TO THE FINAL MOMENT.
            </h2>
            <p className="process-animate text-base font-normal leading-relaxed text-[#F5F2EA]/75">
              Working with Sportsaal follows a clear four-phase collaboration cadence designed to eliminate planning overhead for organizers and HR teams.
            </p>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {PROCESS_FLOW.map((step) => (
              <div
                key={step.num}
                className="process-animate flex flex-col justify-between rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-7"
              >
                <div>
                  <span className="text-3xl font-extrabold tracking-tight text-[#E53935]">
                    {step.num}
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-[#F5F2EA]">{step.title}</h3>
                  <p className="mt-2.5 text-sm font-normal leading-relaxed text-[#F5F2EA]/75">
                    {step.desc}
                  </p>
                </div>
                <div className="mt-6 h-0.5 w-full rounded-full bg-[#F5F2EA]/10">
                  <div className="h-full w-1/3 rounded-full bg-[#163D2D]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
