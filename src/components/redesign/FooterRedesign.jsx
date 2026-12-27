import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useSiteData } from '../../context/SiteDataContext.jsx';

const LOGO_IVORY_URL = '/assets/sportsaal-orizon/brand/sportsaal-logo-ivory.png';

export default function FooterRedesign({ onScrollTarget }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { sections } = useSiteData();
  const footerCfg = sections?.footer || {};

  const quickLinks = [
    { label: '01 · Introduction', href: '#hero' },
    { label: '02 · Ecosystem', href: '#ecosystem' },
    { label: '03 · Event Journey', href: '#journey' },
    { label: '04 · Services', href: '#services' },
    { label: '05 · Why Sportsaal', href: '#why-sportsaal' },
    { label: '06 · Sports Tech', href: '#technology' },
    { label: '07 · How We Work', href: '#process' },
    { label: '08 · Trusted By', href: '#trusted-by' },
    { label: '09 · Contact', href: '#contact' },
  ];

  const socials = Array.isArray(footerCfg.socials) ? footerCfg.socials : [];

  const handleNav = (e, href) => {
    e.preventDefault();
    if (!href) return;
    if (href.startsWith('/') && !href.startsWith('/#')) {
      navigate(href);
      return;
    }
    const anchor = href.startsWith('/#') ? href.slice(1) : href;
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
    <footer className="relative z-20 border-t border-[#F5F2EA]/10 bg-[#0A0F0C] text-[#F5F2EA] font-sans">
      <div className="mx-auto max-w-7xl px-5 pt-14 pb-24 sm:px-8 lg:px-10">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="space-y-4 md:col-span-5">
            <img src={LOGO_IVORY_URL} alt="SPORTSAAL" className="h-8 w-auto object-contain" />
            <p className="max-w-sm text-sm leading-relaxed text-[#F5F2EA]/70">
              {footerCfg.brandDesc ||
                'Delivering end-to-end cricket solutions through events, infrastructure, technology and passion for the game.'}
            </p>
          </div>

          <div className="space-y-3 md:col-span-4">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-[#F5F2EA]/45 uppercase">
              Chapters
            </h3>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5">
              {quickLinks.map((item) => (
                <li key={item.label}>
                  <a
                    href={item.href}
                    onClick={(e) => handleNav(e, item.href)}
                    className="text-xs font-medium text-[#F5F2EA]/80 transition-colors hover:text-[#E53935]"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-3 md:col-span-3">
            <h3 className="text-xs font-semibold tracking-[0.18em] text-[#F5F2EA]/45 uppercase">
              Connect
            </h3>
            <div className="flex flex-wrap gap-2">
              {socials.map((s) => (
                <a
                  key={s.label}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center rounded-full border border-[#F5F2EA]/15 bg-[#141F1A] px-4 py-1.5 text-xs font-semibold text-[#F5F2EA]/85 transition hover:border-[#E53935] hover:bg-[#E53935]"
                >
                  {s.label}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-[#F5F2EA]/10 pt-6 text-xs text-[#F5F2EA]/45 sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()}{' '}
            {footerCfg.copyrightText || 'Sportsaal Event Management. All rights reserved.'}
          </p>
          <p className="tracking-[0.16em] uppercase text-[#F5F2EA]/35">
            Sportsaal · Sports &amp; Event Management
          </p>
        </div>
      </div>
    </footer>
  );
}
