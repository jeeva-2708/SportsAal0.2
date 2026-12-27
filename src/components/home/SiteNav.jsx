import React, { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { setContactPrefill } from '../../utils/navigation.js';

const LOGO = '/assets/sportsaal-orizon/brand/sportsaal-logo-ivory.png';

const LINKS = [
  { label: 'Ground Booking', href: '/services/venue-management' },
  { label: 'Events', href: '/services/event-management' },
  { label: 'Live Streaming', href: '/services/sports-technology' },
  { label: 'Our Work', href: '#work' },
];

const MOBILE_EXTRA = [
  { label: 'Sportsaal Bid', href: '/auction' },
  { label: 'Sportsaal Score', href: '/score/login' },
  { label: 'Contact', href: '#contact' },
];

export default function SiteNav({ onScrollTarget }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [solid, setSolid] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [open, setOpen] = useState(false);
  const lastY = useRef(0);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setSolid(y > 40);
      if (Math.abs(y - lastY.current) > 6) {
        setHidden(y > 200 && y > lastY.current);
        lastY.current = y;
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const go = (e, href) => {
    e.preventDefault();
    setOpen(false);
    if (href.startsWith('/')) navigate(href);
    else if (pathname === '/') onScrollTarget?.(href);
    else navigate(`/${href}`);
  };

  const bookGround = (e) => {
    setContactPrefill({ subject: 'venue-management' });
    go(e, '#contact');
  };

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-50 text-white transition-[transform,background-color] duration-500 ${
          hidden && !open ? '-translate-y-full focus-within:translate-y-0' : ''
        } ${solid && !open ? 'bg-black/85 backdrop-blur-md' : ''}`}
      >
        <div className="ss-shell flex h-18 items-center justify-between gap-6">
          <a href="/" onClick={(e) => go(e, pathname === '/' ? '#hero' : '/')} aria-label="Sportsaal home">
            <img src={LOGO} alt="Sportsaal" width="897" height="130" className="h-6 w-auto sm:h-7" />
          </a>

          <nav
            aria-label="Main"
            className={`hidden items-center rounded-[4px] px-2 lg:flex ${solid ? '' : 'bg-white/12 backdrop-blur-md'}`}
          >
            {LINKS.map((l) => (
              <a
                key={l.label}
                href={l.href}
                onClick={(e) => go(e, l.href)}
                className="px-3.5 py-3 text-sm font-medium uppercase transition-colors hover:text-brand"
              >
                {l.label}
              </a>
            ))}
          </nav>

          <a href="#contact" onClick={bookGround} className="ss-btn ss-btn-white max-lg:hidden">
            Book a ground
          </a>

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
            className="-mr-2.5 grid h-11 w-11 cursor-pointer place-items-center lg:hidden"
          >
            {open ? <X className="h-7 w-7" /> : <Menu className="h-7 w-7" />}
          </button>
        </div>
      </header>

      {open && (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-40 flex flex-col justify-between gap-8 overflow-y-auto bg-black px-5 pt-24 pb-8 lg:hidden"
        >
          <nav aria-label="Mobile" className="flex flex-col">
            {LINKS.map((l) => (
              <a key={l.label} href={l.href} onClick={(e) => go(e, l.href)} className="ss-display py-1.5 text-[2.75rem]">
                {l.label}
              </a>
            ))}
            <div className="mt-6 flex flex-col border-t border-white/20 pt-4">
              {MOBILE_EXTRA.map((l) => (
                <a key={l.label} href={l.href} onClick={(e) => go(e, l.href)} className="py-2.5 text-lg text-white/80">
                  {l.label}
                </a>
              ))}
            </div>
          </nav>
          <a href="#contact" onClick={bookGround} className="ss-btn ss-btn-white w-full">
            Book a ground
          </a>
        </div>
      )}
    </>
  );
}
