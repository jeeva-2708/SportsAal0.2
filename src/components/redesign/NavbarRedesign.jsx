import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Menu, X, ArrowUpRight, Radio, Gavel } from 'lucide-react';

const LOGO_IVORY_URL = '/assets/sportsaal-orizon/brand/sportsaal-logo-ivory.png';

const NAV_LINKS = [
  { label: 'Ecosystem', href: '#ecosystem', stageIndex: 1 },
  { label: 'Journey', href: '#journey', stageIndex: 2 },
  { label: 'Services', href: '#services', stageIndex: 3 },
  { label: 'Why Sportsaal', href: '#why-sportsaal', stageIndex: 4 },
  { label: 'Technology', href: '#technology', stageIndex: 5 },
  { label: 'Partners', href: '#trusted-by', stageIndex: 7 },
  { label: 'Contact', href: '#contact', stageIndex: 8 },
];

export default function NavbarRedesign({ onScrollTarget, activeStageIndex = 0 }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isScrolled, setIsScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setIsScrolled(window.scrollY > 24);
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  const handleLinkClick = (e, href) => {
    e.preventDefault();
    setDrawerOpen(false);
    const target = href || '#hero';

    if (target.startsWith('/') && !target.startsWith('/#')) {
      navigate(target);
      return;
    }

    const anchor = target.startsWith('/#') ? target.slice(1) : target;
    if (location.pathname === '/') {
      if (onScrollTarget) {
        onScrollTarget(anchor);
      } else {
        document.querySelector(anchor)?.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      navigate('/' + anchor);
    }
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 font-sans transition-all duration-300 ${
          isScrolled
            ? 'border-b border-[#F5F2EA]/10 bg-[#101713]/90 backdrop-blur-md shadow-lg shadow-black/25'
            : 'bg-gradient-to-b from-[#101713]/85 to-transparent'
        }`}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 sm:px-8 lg:px-10">
          <a
            href="/"
            onClick={(e) => handleLinkClick(e, '#hero')}
            className="flex items-center gap-3 focus:outline-none"
            aria-label="Sportsaal Home"
          >
            <img src={LOGO_IVORY_URL} alt="SPORTSAAL" className="h-7 w-auto object-contain sm:h-8" />
          </a>

          {/* Desktop Navigation */}
          <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary navigation">
            {NAV_LINKS.map((link) => {
              const isActive = location.pathname === '/' && activeStageIndex === link.stageIndex;
              return (
                <a
                  key={link.label}
                  href={link.href}
                  onClick={(e) => handleLinkClick(e, link.href)}
                  className={`text-xs font-semibold tracking-[0.12em] uppercase transition-colors ${
                    isActive ? 'text-[#E53935]' : 'text-[#F5F2EA]/75 hover:text-[#F5F2EA]'
                  }`}
                >
                  {link.label}
                </a>
              );
            })}
          </nav>

          {/* Header CTA + Mobile Menu Toggle */}
          <div className="flex items-center gap-3">
            <a
              href="#contact"
              onClick={(e) => handleLinkClick(e, '#contact')}
              className="hidden rounded-full border border-[#F5F2EA]/20 bg-[#163D2D]/80 px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F5F2EA] uppercase transition hover:border-[#E53935] hover:bg-[#E53935] lg:inline-flex"
            >
              Inquire Now
            </a>

            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-label={drawerOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={drawerOpen}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#F5F2EA]/20 bg-[#141F1A]/90 text-[#F5F2EA] transition hover:border-[#F5F2EA]/50 lg:hidden cursor-pointer"
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Full-Screen Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-[#101713]/98 px-6 py-8 backdrop-blur-xl lg:hidden font-sans">
          <div className="flex items-center justify-between border-b border-[#F5F2EA]/10 pb-5">
            <img src={LOGO_IVORY_URL} alt="SPORTSAAL" className="h-7 w-auto object-contain" />
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#F5F2EA]/20 bg-[#141F1A] text-[#F5F2EA] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <nav className="my-8 space-y-2.5" aria-label="Mobile navigation">
            {NAV_LINKS.map((item, idx) => (
              <a
                key={`mob-${item.label}`}
                href={item.href}
                onClick={(e) => handleLinkClick(e, item.href)}
                className="flex items-center justify-between border-b border-[#F5F2EA]/8 py-3 text-lg font-bold tracking-tight text-[#F5F2EA] uppercase transition hover:text-[#E53935]"
              >
                <span>
                  <span className="mr-3 text-xs font-semibold text-[#F5F2EA]/40">0{idx + 2}</span>
                  {item.label}
                </span>
                <ArrowUpRight className="h-4 w-4 text-[#F5F2EA]/40" />
              </a>
            ))}
            <div className="grid grid-cols-1 gap-2.5 pt-4">
              <Link
                to="/auction"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center justify-between rounded-xl border border-[#F5F2EA]/12 bg-[#141F1A] px-4 py-3 text-xs font-semibold text-[#F5F2EA]"
              >
                <span className="flex items-center gap-2.5">
                  <Gavel className="h-4 w-4 text-[#E53935]" /> Sportsaal Bid
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
              </Link>
              <Link
                to="/score/login"
                onClick={() => setDrawerOpen(false)}
                className="flex items-center justify-between rounded-xl border border-[#F5F2EA]/12 bg-[#141F1A] px-4 py-3 text-xs font-semibold text-[#F5F2EA]"
              >
                <span className="flex items-center gap-2.5">
                  <Radio className="h-4 w-4 text-[#E53935]" /> Sportsaal Score
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 opacity-60" />
              </Link>
            </div>
          </nav>

          <a
            href="#contact"
            onClick={(e) => handleLinkClick(e, '#contact')}
            className="inline-flex w-full items-center justify-center rounded-full bg-[#E53935] px-6 py-4 text-xs font-bold tracking-[0.16em] text-[#F5F2EA] uppercase"
          >
            Inquire Now
          </a>
        </div>
      )}
    </>
  );
}
