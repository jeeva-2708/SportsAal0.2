import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate, useLocation, Navigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import { publicApi } from '../../lib/api.js';
import { useSiteData } from '../../context/SiteDataContext.jsx';
import {
  DEFAULT_DISPLAY_CONFIG,
  resolveItemFieldVisibility,
} from '../../data/fallbackSiteData.js';
import { navigateToContact } from '../../utils/navigation.js';
import ServiceSchematicVisual from '../../components/redesign/ServiceSchematicVisual.jsx';

export default function ServiceDetail({ forcedSlug = null }) {
  const { slug: paramSlug } = useParams();
  const slug = forcedSlug || paramSlug;
  const navigate = useNavigate();
  const location = useLocation();
  const { services: contextServices } = useSiteData();

  const [serviceState, setServiceState] = useState(null);
  const [otherServicesState, setOtherServicesState] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [activeTagFilter, setActiveTagFilter] = useState('ALL');

  useEffect(() => {
    let active = true;
    setNotFound(false);
    setActiveTagFilter('ALL');

    const ctxMatch = contextServices.find((s) => s.slug === slug);
    if (ctxMatch) {
      setServiceState(ctxMatch);
      setOtherServicesState(contextServices.filter((s) => s.slug !== slug));
    }

    publicApi
      .getServiceBySlug(slug)
      .then((res) => {
        if (!active) return;
        if (res?.service) {
          setServiceState(res.service);
          setOtherServicesState(res.otherServices || []);
          setNotFound(false);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 404 || !ctxMatch) {
          setNotFound(true);
        }
      });

    return () => {
      active = false;
    };
  }, [slug, contextServices]);

  if (notFound) {
    return <Navigate to="/" replace />;
  }

  if (!serviceState) {
    return (
      <article className="flex min-h-screen items-center justify-center bg-[#000000] text-[#FFFFFF] font-sans">
        <span className="text-xs font-semibold tracking-[0.2em] text-[#FFFFFF]/70 uppercase">
          Loading service...
        </span>
      </article>
    );
  }

  const service = serviceState;
  const otherServices =
    otherServicesState || contextServices.filter((s) => s.slug !== service.slug);
  const displayConfig = { ...DEFAULT_DISPLAY_CONFIG, ...(service.display_config || {}) };
  const items = Array.isArray(service.items) ? service.items : [];
  const showcaseMedia = Array.isArray(service.showcaseMedia) ? service.showcaseMedia : [];
  const cardsPerRow = Number(displayConfig.cardsPerRow) === 4 ? 4 : 3;

  const uniqueTags = Array.from(
    new Set(
      items
        .filter((item) => resolveItemFieldVisibility(displayConfig, item.display_config, 'showTag'))
        .map((item) => item.tag?.trim())
        .filter(Boolean)
    )
  );
  const showTagFilterBar = uniqueTags.length > 1;

  const filteredItems =
    activeTagFilter === 'ALL' || !showTagFilterBar
      ? items
      : items.filter(
          (item) =>
            resolveItemFieldVisibility(displayConfig, item.display_config, 'showTag') &&
            (item.tag || '').trim() === activeTagFilter
        );

  const handleInquiryRedirect = (itemTitle = '') => {
    const message = itemTitle
      ? `Hi Sportsaal team, I would like to inquire about "${itemTitle}" under ${service.title}.`
      : `Hi Sportsaal team, I would like to learn more about your ${service.title} service.`;

    navigateToContact(navigate, location, {
      subject: service.slug,
      message,
    });
  };

  const isAuctionOverview = service.slug === 'auction-service-management';
  const isScoreOverview = service.slug === 'sportsaal-score';
  const isPlainOverview = isAuctionOverview || isScoreOverview;

  return (
    <article className="service-page relative min-h-screen w-full overflow-hidden bg-[#000000] pt-28 pb-20 text-[#FFFFFF] font-sans">
      <div className="pointer-events-none absolute top-0 left-1/2 h-[440px] w-full max-w-5xl -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(255,43,43,0.16),transparent_70%)]" />

      <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:px-12">
        {/* Breadcrumbs */}
        <nav
          className="mb-10 flex flex-wrap items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[#FFFFFF]/55 uppercase"
          aria-label="Breadcrumb"
        >
          <Link to="/" className="transition hover:text-[#FFFFFF]">
            HOME
          </Link>
          <span>/</span>
          <Link to="/#services" className="transition hover:text-[#FFFFFF]">
            SERVICES
          </Link>
          <span>/</span>
          <span className="text-[#FF2B2B]" aria-current="page">
            {service.title}
          </span>
        </nav>

        {isPlainOverview ? (
          <section id="offerings" className="space-y-12">
            <div className="max-w-3xl space-y-4">
              <div className="inline-flex items-center gap-3 text-xs font-semibold tracking-[0.22em] text-[#FFFFFF]/65 uppercase">
                <span className="h-1.5 w-1.5 rounded-full bg-[#FF2B2B]" />
                <span>
                  {service.category ||
                    (isScoreOverview
                      ? 'LIVE CRICKET SCORING & OBS OVERLAYS'
                      : 'LIVE PLAYER AUCTION OPERATIONS')}
                </span>
              </div>

              <h1 className="text-4xl font-extrabold leading-[1.03] tracking-tight text-[#FFFFFF] sm:text-5xl lg:text-6xl">
                {isScoreOverview ? 'SPORTSAAL SCORE' : 'AUCTION SERVICE MANAGEMENT'}
              </h1>

              {service.short_description && (
                <p className="text-base leading-relaxed text-[#FFFFFF]/80 sm:text-lg">
                  {service.short_description}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div className="rounded-md border border-[#FFFFFF]/12 bg-[#111111]/85 p-7 sm:p-9">
                <h2 className="text-2xl font-bold tracking-tight text-[#FFFFFF]">
                  WHAT WE <span className="text-[#FF2B2B]">DO</span>
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-[#FFFFFF]/80 sm:text-base">
                  {isScoreOverview
                    ? 'We power broadcast-grade live cricket scorecards for YouTube streams, turf tournaments, and local leagues — syncing directly with CricHeroes match links or our built-in ball-by-ball scorer and rendering real-time 1920×1080 transparent overlays for OBS Studio.'
                    : 'We run end-to-end digital cricket player auctions for corporate leagues, clubs, and tournament organizers — handling player registration, team purse governance, live bidding control, venue display screens, and post-auction squad documentation.'}
                </p>
                <ul className="mt-6 space-y-3">
                  {(isScoreOverview
                    ? [
                        'Connect any public CricHeroes match link or score matches directly ball-by-ball with full undo and extras support.',
                        'Trigger instant FOUR, SIX, and OUT animations, player milestone cards (50s/100s), and over/innings summaries automatically.',
                        'Switch between multiple broadcast themes, classic/retro layouts, team colors, and custom team or brand logos on the fly.',
                        'Manage multiple concurrent grounds and broadcast streams under dedicated 365-day customer logins.',
                      ]
                    : [
                        'Set up teams, custom purse budgets, squad size limits, and price-tier bidding steps.',
                        'Organize player pools with photos, playing roles, batting/bowling styles, and career statistics.',
                        'Operate fast, error-free live bidding with instant sold, unsold, undo, and re-auction handling.',
                        'Enforce real-time max-bid protection so teams never overspend beyond their remaining minimum squad reserve.',
                      ]
                  ).map((line) => (
                    <li key={line} className="flex items-start gap-3 text-sm text-[#FFFFFF]/80">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2B2B]" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-md border border-[#FFFFFF]/12 bg-[#111111]/85 p-7 sm:p-9">
                <h2 className="text-2xl font-bold tracking-tight text-[#FFFFFF]">
                  WHAT WE <span className="text-[#FF2B2B]">OFFER</span>
                </h2>
                <ul className="mt-5 space-y-4">
                  {(isScoreOverview
                    ? [
                        {
                          title: 'Live Broadcast Studio:',
                          desc: 'Paste a match link, customize team names and logos, pick overlay layouts, and trigger panels or animations in real time.',
                        },
                        {
                          title: '1920×1080 Transparent OBS Overlay:',
                          desc: 'Ready-to-use browser source displaying live score bars, batters, bowler stats, chase targets, and projected scores.',
                        },
                        {
                          title: 'Built-In Ball-by-Ball Scorer:',
                          desc: 'Dedicated scoring console supporting runs, wides, no-balls, byes, leg-byes, wickets, strike rotation, and full innings cards.',
                        },
                        {
                          title: 'Multi-Stream & Ground Support:',
                          desc: 'Run separate overlay links per ground or broadcast with independent match settings and sponsor tickers.',
                        },
                        {
                          title: 'Multiple Broadcast Themes:',
                          desc: 'Choose from classic Sportsaal styling and tournament-inspired broadcast themes tailored for live streams.',
                        },
                        {
                          title: 'Managed Customer Accounts:',
                          desc: 'Annual 365-day single-session customer logins with isolated streams and instant admin access control.',
                        },
                      ]
                    : [
                        {
                          title: 'Organizer Registration Desk:',
                          desc: 'Easy setup for team rosters, player profiles, base prices, and CricHeroes career stats.',
                        },
                        {
                          title: 'Auctioneer Control Console:',
                          desc: 'Keyboard-driven bidding workflow with team shortcut keys, bid history, and instant confirmation.',
                        },
                        {
                          title: '1920×1080 Venue Big Screen:',
                          desc: 'High-contrast projector display showing live player spotlights, current bids, team purses, and sold banners.',
                        },
                        {
                          title: 'Mobile Live Team View:',
                          desc: 'Real-time phone view for team owners and captains to track squads, balances, and maximum allowed bids.',
                        },
                        {
                          title: 'YouTube & OBS Stream Overlay:',
                          desc: 'Broadcast-ready 1920×1080 transparent overlay with dedicated table and auctioneer camera windows.',
                        },
                        {
                          title: 'Instant Squad Reports:',
                          desc: 'One-click downloadable Excel (.xlsx), PDF, and CSV team-by-team auction results.',
                        },
                      ]
                  ).map((item) => (
                    <li key={item.title} className="flex items-start gap-3 text-sm text-[#FFFFFF]/80">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#FF2B2B]" />
                      <span>
                        <strong className="font-semibold text-[#FFFFFF]">{item.title}</strong>{' '}
                        {item.desc}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Service Header */}
            <section id="offerings" className="space-y-8">
              <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
                <div className="max-w-3xl space-y-4">
                  <div className="inline-flex items-center gap-3 text-xs font-semibold tracking-[0.22em] text-[#FFFFFF]/65 uppercase">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF2B2B]" />
                    <span>{service.category || 'CURATED PACKAGES & OPTIONS'}</span>
                  </div>
                  <h1 className="text-4xl font-extrabold leading-[1.03] tracking-tight text-[#FFFFFF] sm:text-5xl lg:text-6xl">
                    {service.title}
                  </h1>
                  {service.short_description && (
                    <p className="text-base leading-relaxed text-[#FFFFFF]/80 sm:text-lg">
                      {service.short_description}
                    </p>
                  )}
                </div>

                {items.length > 0 && showTagFilterBar && (
                  <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter by category">
                    <button
                      type="button"
                      onClick={() => setActiveTagFilter('ALL')}
                      className={`rounded-full px-4 py-2 text-xs font-semibold tracking-wider uppercase transition cursor-pointer ${
                        activeTagFilter === 'ALL'
                          ? 'bg-[#FF2B2B] text-[#FFFFFF]'
                          : 'border border-[#FFFFFF]/15 bg-[#111111] text-[#FFFFFF]/75 hover:border-[#FFFFFF]/35'
                      }`}
                    >
                      ALL ({items.length})
                    </button>
                    {uniqueTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setActiveTagFilter(tag)}
                        className={`rounded-full px-4 py-2 text-xs font-semibold tracking-wider uppercase transition cursor-pointer ${
                          activeTagFilter === tag
                            ? 'bg-[#FF2B2B] text-[#FFFFFF]'
                            : 'border border-[#FFFFFF]/15 bg-[#111111] text-[#FFFFFF]/75 hover:border-[#FFFFFF]/35'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {items.length === 0 ? (
                <div className="rounded-md border border-[#FFFFFF]/12 bg-[#111111]/85 p-10 text-center">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#FFFFFF]/15 bg-[#262626]/60 px-4 py-1 text-xs font-semibold tracking-widest uppercase">
                    <Sparkles className="h-3.5 w-3.5 text-[#FF2B2B]" />
                    <span>Coming Soon</span>
                  </div>
                  <h2 className="mt-4 text-2xl font-bold text-[#FFFFFF]">
                    {displayConfig.emptyMessage}
                  </h2>
                  <p className="mx-auto mt-2 max-w-xl text-sm text-[#FFFFFF]/70">
                    {displayConfig.emptySubtext}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleInquiryRedirect('')}
                    className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#FF2B2B] px-6 py-3 text-xs font-semibold tracking-[0.16em] text-[#FFFFFF] uppercase transition hover:bg-[#D41F1F] cursor-pointer"
                  >
                    <span>INQUIRE WITH OUR TEAM</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <div
                  className={`grid grid-cols-1 gap-6 md:grid-cols-2 ${
                    cardsPerRow === 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
                  }`}
                >
                  {filteredItems.map((item) => {
                    const showItemImage = resolveItemFieldVisibility(
                      displayConfig,
                      item.display_config,
                      'showImage'
                    );
                    const showItemTag = resolveItemFieldVisibility(
                      displayConfig,
                      item.display_config,
                      'showTag'
                    );
                    const showItemPrice = resolveItemFieldVisibility(
                      displayConfig,
                      item.display_config,
                      'showPriceOrLabel'
                    );
                    const showItemDesc = resolveItemFieldVisibility(
                      displayConfig,
                      item.display_config,
                      'showDescription'
                    );
                    const showItemHighlights = resolveItemFieldVisibility(
                      displayConfig,
                      item.display_config,
                      'showHighlights'
                    );
                    const showItemCta = resolveItemFieldVisibility(
                      displayConfig,
                      item.display_config,
                      'showContactCta'
                    );
                    const highlights = Array.isArray(item.highlights) ? item.highlights : [];

                    return (
                      <div
                        key={item.id}
                        className="flex flex-col justify-between overflow-hidden rounded-md border border-[#FFFFFF]/12 bg-[#111111]/85 backdrop-blur-md"
                      >
                        <div>
                          {showItemImage && item.image_url ? (
                            <div className="h-52 w-full overflow-hidden bg-[#000000]">
                              <img
                                src={item.image_url}
                                alt={item.title}
                                loading="lazy"
                                className="h-full w-full object-cover"
                              />
                            </div>
                          ) : (
                            <div className="h-44 w-full overflow-hidden bg-[#000000]">
                              <ServiceSchematicVisual slug={service.slug} compact />
                            </div>
                          )}

                          <div className="space-y-3 p-6">
                            {(showItemTag && item.tag) || (showItemPrice && item.price_label) ? (
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold uppercase">
                                {showItemTag && item.tag && (
                                  <span className="rounded-full bg-[#262626]/70 px-3 py-1 tracking-wider text-[#FFFFFF]/90">
                                    {item.tag}
                                  </span>
                                )}
                                {showItemPrice && item.price_label && (
                                  <span className="text-[#FF2B2B]">{item.price_label}</span>
                                )}
                              </div>
                            ) : null}

                            <h3 className="text-xl font-bold text-[#FFFFFF]">{item.title}</h3>

                            {showItemDesc && item.description && (
                              <p className="text-sm leading-relaxed text-[#FFFFFF]/75">
                                {item.description}
                              </p>
                            )}

                            {showItemHighlights && highlights.length > 0 && (
                              <ul className="space-y-2 pt-2">
                                {highlights.map((bullet, bIdx) => (
                                  <li
                                    key={bIdx}
                                    className="flex items-start gap-2.5 text-xs text-[#FFFFFF]/80"
                                  >
                                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF2B2B]" />
                                    <span>{bullet}</span>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        {showItemCta && (
                          <div className="border-t border-[#FFFFFF]/10 px-6 py-4">
                            <button
                              type="button"
                              onClick={() => handleInquiryRedirect(item.title)}
                              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#262626] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#FFFFFF] uppercase transition hover:bg-[#FF2B2B] cursor-pointer"
                            >
                              <span>{item.cta_text || 'Inquire Now'}</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Gallery Showcase */}
            {displayConfig.showGalleryStrip && showcaseMedia.length > 0 && (
              <section className="mt-20 space-y-6">
                <h2 className="text-2xl font-bold tracking-tight text-[#FFFFFF] sm:text-3xl">
                  IN <span className="text-[#FF2B2B]">ACTION</span>
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {showcaseMedia.map((media) => (
                    <div
                      key={media.id}
                      className="aspect-[16/10] overflow-hidden rounded-md border border-[#FFFFFF]/12 bg-[#111111]"
                    >
                      <img
                        src={media.file_url}
                        alt={media.alt_text || media.title}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Direct Contact Strip */}
            <section className="mt-20 flex flex-col justify-between gap-6 rounded-md border border-[#FFFFFF]/12 bg-gradient-to-r from-[#262626]/70 to-[#111111] p-8 sm:flex-row sm:items-center sm:p-10">
              <div className="max-w-2xl space-y-2">
                <span className="text-[11px] font-semibold tracking-[0.2em] text-[#FF2B2B] uppercase">
                  Custom Proposals &amp; Inquiries
                </span>
                <h2 className="text-2xl font-bold text-[#FFFFFF] sm:text-3xl">
                  NEED A TAILORED {service.title} PLAN?
                </h2>
                <p className="text-sm text-[#FFFFFF]/75">
                  Speak directly with our sports operations specialists for custom dates, formats, and pricing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleInquiryRedirect('')}
                className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#FF2B2B] px-7 py-3.5 text-xs font-semibold tracking-[0.16em] text-[#FFFFFF] uppercase transition hover:bg-[#D41F1F] cursor-pointer"
              >
                <span>GO TO CONTACT US</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </section>
          </>
        )}

        {/* Explore Other Services */}
        {otherServices.length > 0 && (
          <section className="mt-20 space-y-6 border-t border-[#FFFFFF]/10 pt-14">
            <h2 className="text-xl font-bold tracking-tight text-[#FFFFFF] sm:text-2xl">
              DISCOVER OUR OTHER SERVICES
            </h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {otherServices.map((item) => (
                <Link
                  key={item.slug}
                  to={`/services/${item.slug}`}
                  className="flex items-center justify-between rounded-md border border-[#FFFFFF]/10 bg-[#111111]/80 px-5 py-4 text-sm font-semibold text-[#FFFFFF] transition hover:border-[#FF2B2B]/60 hover:bg-[#262626]/45"
                >
                  <span>{item.title}</span>
                  <ArrowRight className="h-4 w-4 text-[#FF2B2B]" />
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </article>
  );
}
