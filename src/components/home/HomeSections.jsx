import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { realSocials } from './socials.js';

const IMG = '/assets/home';
// White, transparent versions of the partner logos. Logos added later in Admin use a CSS filter instead.
const WHITE_LOGOS = new Set(['allcargo', 'infosys', 'walmart', 'aionion', 'ikn-engineering']);
const SECTION_TITLE = 'reveal ss-display text-[clamp(2.75rem,6.4vw,6.25rem)]';

function MarqueeTag({ children }) {
  const half = Array.from({ length: 6 }, (_, i) => (
    <span key={i} className="flex items-center text-xs font-medium uppercase">
      <span className="mx-3 h-1.5 w-1.5 rounded-full bg-brand" />
      {children}
    </span>
  ));
  return (
    <div className="ss-marquee w-60" style={{ '--marquee-time': '22s' }} aria-hidden="true">
      <div className="ss-marquee-track">
        <div>{half}</div>
        <div>{half}</div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- Hero --- */

const TALL_SCREEN = '(max-aspect-ratio: 1/1)';

// Two clips: the batsman's hit plays once, then the ball in flight loops for as long as the visitor stays.
// The last frame of the hit runs straight into the first frame of the flight, so the change cannot be seen.
function HeroVideo({ reducedMotion }) {
  const hitRef = useRef(null);
  const ballRef = useRef(null);
  const [tall, setTall] = useState(() => window.matchMedia(TALL_SCREEN).matches);
  const [flying, setFlying] = useState(false);

  useEffect(() => {
    const query = window.matchMedia(TALL_SCREEN);
    const onChange = () => setTall(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    // React does not write the muted attribute, and browsers need it to autoplay
    [hitRef.current, ballRef.current].forEach((v) => { if (v) v.muted = true; });
    const next = flying ? ballRef.current : hitRef.current;
    if (next) next.play().catch(() => {});
  }, [reducedMotion, tall]); // eslint-disable-line react-hooks/exhaustive-deps

  const size = tall ? '-mobile' : '';
  const cover = 'absolute inset-0 h-full w-full object-cover object-[64%_50%]';
  if (reducedMotion) return <img src={`${IMG}/hero-ball${size}.webp`} alt="" className={cover} />;

  const shared = { muted: true, playsInline: true, preload: 'auto', 'aria-hidden': true, tabIndex: -1 };
  return (
    <>
      <video
        {...shared}
        key={`ball${size}`}
        ref={ballRef}
        className={cover}
        src={`${IMG}/hero-ball${size}.mp4`}
        poster={`${IMG}/hero-ball${size}.webp`}
        loop
        onPlaying={() => setFlying(true)}
      />
      {!flying && (
        <video
          {...shared}
          key={`hit${size}`}
          ref={hitRef}
          className={cover}
          src={`${IMG}/hero-hit${size}.mp4`}
          poster={`${IMG}/hero-hit${size}.webp`}
          onEnded={() => ballRef.current?.play().catch(() => setFlying(true))}
          onError={() => ballRef.current?.play().catch(() => setFlying(true))}
        />
      )}
    </>
  );
}

export function Hero({ logos, reducedMotion, onBook, onWork }) {
  const logoRow = (copy) =>
    logos.map((l) => (
      <img
        key={`${copy}-${l.id || l.name}`}
        src={WHITE_LOGOS.has(l.id) ? `${IMG}/partners/${l.id}.webp` : l.src}
        alt={copy === 0 ? l.name : ''}
        className={`mx-6 h-8 w-auto max-w-32 object-contain sm:mx-8 ${WHITE_LOGOS.has(l.id) ? '' : 'partner-logo'}`}
      />
    ));

  return (
    <section id="hero" className="hero-track relative h-[200svh] bg-black md:h-[250svh]">
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="hero-frame absolute inset-0 overflow-hidden">
          <HeroVideo reducedMotion={reducedMotion} />
          <div className="absolute inset-0 bg-linear-to-t from-black via-black/45 via-45% to-transparent lg:via-black/10 lg:via-40%" />
          {/* keeps the headline readable over the floodlight on wide screens */}
          <div className="absolute inset-0 hidden bg-linear-to-r from-black/60 via-black/25 via-45% to-transparent lg:block" />
        </div>

        <div className="hero-copy ss-shell relative flex h-full flex-col justify-end gap-7 pt-24 pb-8 lg:justify-between lg:pb-10">
          <h1 className="ss-display text-[clamp(3.4rem,11vw,6rem)] lg:text-[clamp(3.4rem,min(8.4vw,14.5svh),9rem)] !leading-[1.06]">
            {['We build', 'the stage.', 'You bring', 'the game.'].map((line, i) => (
              <span key={line} className="block overflow-hidden">
                <span className={`hero-line block ${i > 1 ? 'text-brand' : ''}`}>{line} </span>
              </span>
            ))}
          </h1>

          <div className="hero-foot flex flex-col gap-7 lg:flex-row-reverse lg:items-end lg:justify-between lg:gap-12">
            <div className="shrink-0 space-y-4">
              <p className="max-w-[34ch] text-base leading-normal text-white md:text-lg">
                Ground booking, event management and live streaming for cricket, from one team in Chennai.
              </p>
              <div className="flex gap-2 max-sm:[&>*]:flex-1 max-sm:[&>*]:px-2 sm:gap-3">
                <button type="button" onClick={onBook} className="ss-btn ss-btn-white">Book a ground</button>
                <button type="button" onClick={onWork} className="ss-btn ss-btn-line">View our work</button>
              </div>
            </div>
            {logos.length > 0 && (
              <div className="ss-marquee min-w-0 max-w-2xl lg:flex-1" style={{ '--marquee-time': '28s' }}>
                <div className="ss-marquee-track">
                  <div>{logoRow(0)}{logoRow(1)}</div>
                  <div aria-hidden="true">{logoRow(2)}{logoRow(3)}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------- Statement --- */

export function Statement() {
  return (
    <section className="relative z-10 -mt-[100svh] flex min-h-svh items-center bg-black py-28">
      <div className="ss-shell text-center">
        <h2 className="reveal ss-display mx-auto max-w-[24ch] text-[clamp(2.25rem,5.4vw,5.25rem)]">
          From the first booking to the last over, we run match days that feel{' '}
          <span className="text-brand">professional,</span> look <span className="text-brand">broadcast-ready</span> and
          bring <span className="text-brand">people together</span>.
        </h2>
        <p className="fade-up mx-auto mt-8 max-w-[52ch] text-base leading-relaxed text-white/80 md:text-lg">
          You pick the date and the teams. We handle the ground, the crew, the schedule and the cameras.
        </p>
      </div>
    </section>
  );
}

/* ------------------------------------------------------ Three services --- */

const PATHS = [
  {
    title: 'Ground booking',
    copy: 'Floodlit grounds, turf wickets and practice nets, prepared and ready when your team arrives.',
    href: '/services/venue-management',
    img: 'ground-booking',
  },
  {
    title: 'Event management',
    copy: 'Fixtures, umpires, stage, sound and crowd. We plan the day and run it on the ground.',
    href: '/services/event-management',
    img: 'event-management',
  },
  {
    title: 'Live streaming',
    copy: 'Multi-camera coverage with live scores on screen, so everyone who missed it can still watch.',
    href: '/services/sports-technology',
    img: 'live-streaming',
  },
];

export function ServicePaths({ otherServices }) {
  return (
    <section id="services" className="relative z-10 bg-white py-24 text-black md:py-36">
      <div className="ss-shell">
        <MarqueeTag>What we do</MarqueeTag>
        <h2 className="sr-only">What we do</h2>

        <div className="mt-8">
          {PATHS.map((p) => (
            <Link
              key={p.title}
              to={p.href}
              className="group grid gap-5 border-t border-black/25 py-8 last:border-b md:py-10 lg:grid-cols-12 lg:items-end lg:gap-8"
            >
              <img
                src={`${IMG}/${p.img}.webp`}
                alt=""
                loading="lazy"
                className="aspect-[16/10] w-full rounded-[4px] object-cover lg:hidden"
              />
              <h3 className="ss-display text-[clamp(3rem,8.4vw,8.25rem)] !leading-[1.06] transition-colors duration-300 group-hover:text-brand lg:col-span-8">
                {p.title}
              </h3>
              <div className="space-y-5 lg:col-span-4 lg:pb-3">
                <p className="max-w-[40ch] text-base leading-relaxed text-black/80">{p.copy}</p>
                <span className="ss-btn ss-btn-black">Learn more</span>
              </div>
            </Link>
          ))}
        </div>

        {otherServices.length > 0 && (
          <p className="mt-10 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-base">
            <span className="text-black/70">We also do</span>
            {otherServices.map((s) => (
              <Link
                key={s.slug}
                to={`/services/${s.slug}`}
                className="py-1.5 font-medium capitalize underline decoration-black/30 underline-offset-4 hover:decoration-brand"
              >
                {s.title.toLowerCase()}
              </Link>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

/* ---------------------------------------------------------------- Work --- */

// Replace these with real events (photo, name, one line of result) when available.
const WORK = [
  {
    title: 'Cricket tournaments',
    copy: 'Draws, umpires, live scoring and the trophy at the end of it.',
    href: '/services/cricket-tournaments',
    img: 'work-tournaments',
  },
  {
    title: 'Corporate cups',
    copy: 'Company leagues and team days under lights, planned and run for you.',
    href: '/services/corporate-events',
    img: 'work-corporate',
  },
  {
    title: 'Coaching camps',
    copy: 'Structured training for young players and club squads.',
    href: '/services/professional-coaching',
    img: 'work-coaching',
  },
];

export function Work({ onContact }) {
  return (
    <section id="work" className="relative z-10 overflow-hidden bg-black py-24 md:py-36">
      <div className="ss-shell">
        <div className="flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
          <h2 className={`${SECTION_TITLE} max-w-[15ch]`}>
            From weekend games to <span className="text-brand">floodlit finals</span>.
          </h2>
          <button type="button" onClick={onContact} className="ss-btn ss-btn-line">Plan yours</button>
        </div>

        <div className="mx-auto mt-16 max-w-5xl space-y-20 md:mt-24 md:space-y-32">
          {WORK.map((w) => (
            <Link key={w.title} to={w.href} className="group block">
              <div className="[perspective:1100px]">
                <div className="work-tilt origin-bottom overflow-hidden rounded-[6px] will-change-transform">
                  <img
                    src={`${IMG}/${w.img}.webp`}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </div>
              </div>
              <div className="mt-6 grid gap-2 md:grid-cols-2 md:items-baseline md:gap-8">
                <h3 className="ss-display text-4xl transition-colors group-hover:text-brand md:text-5xl">{w.title}</h3>
                <p className="max-w-[44ch] text-base leading-relaxed text-white/80">{w.copy}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------- Bid & Score --- */

const TOOLS = [
  {
    title: 'Sportsaal Bid',
    copy: 'Run a live player auction. Team purses, a big screen for the hall and an overlay for your stream.',
    open: '/auction',
    info: '/services/auction-service-management',
  },
  {
    title: 'Sportsaal Score',
    copy: 'Put a live scorecard on your stream, from a CricHeroes match or scored ball by ball.',
    open: '/score/login',
    info: '/services/sportsaal-score',
  },
];

export function Tools() {
  return (
    <section id="tools" className="on-red relative z-10 bg-brand py-24 text-black md:py-32">
      <div className="ss-shell">
        <h2 className={`${SECTION_TITLE} max-w-[16ch]`}>We built our own match-day software.</h2>
        <div className="mt-14 grid gap-12 md:mt-20 md:grid-cols-2 md:gap-16">
          {TOOLS.map((t) => (
            <div key={t.title} className="border-t-2 border-black pt-6">
              <h3 className="ss-display text-4xl md:text-5xl">{t.title}</h3>
              <p className="mt-4 max-w-[42ch] text-lg leading-relaxed">{t.copy}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to={t.open} className="ss-btn ss-btn-black">Log in</Link>
                <Link to={t.info} className="ss-btn ss-btn-line after:!bg-black">How it works</Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- Gallery --- */

export function Gallery({ photos, socials }) {
  const instagram = realSocials(socials).find((s) => /instagram/i.test(s.url));
  if (!photos.length) return null;

  const strip = photos.map((p) => (
    <figure key={p.id} className="w-60 shrink-0 border-l border-black/20 px-3 md:w-80 md:px-4">
      <figcaption className="pb-3 text-sm text-black/75">{p.alt}</figcaption>
      <img
        src={p.src}
        alt=""
        loading="lazy"
        className="aspect-[4/5] w-full rounded-[4px] object-cover grayscale transition-[filter] duration-500 hover:grayscale-0"
      />
    </figure>
  ));

  return (
    <section id="gallery" className="relative z-10 overflow-hidden bg-white pt-24 pb-20 text-black md:pt-32 md:pb-28">
      <div className="ss-shell flex flex-col items-start justify-between gap-8 md:flex-row md:items-end">
        <h2 className={`${SECTION_TITLE} max-w-[14ch]`}>
          Every sport has a <span className="text-brand">moment</span>.
        </h2>
        {instagram && (
          <a href={instagram.url} target="_blank" rel="noopener noreferrer" className="ss-btn ss-btn-black">
            Follow on Instagram
          </a>
        )}
      </div>
      <div className="ss-marquee ss-marquee-full mt-14" style={{ '--marquee-time': '60s' }}>
        <div className="ss-marquee-track">
          <div>{strip}</div>
          <div aria-hidden="true">{strip}</div>
        </div>
      </div>
    </section>
  );
}
