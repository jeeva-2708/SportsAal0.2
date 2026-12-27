import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSiteData } from '../../context/SiteDataContext.jsx';
import { COMPANY_EMAIL, COMPANY_PHONE, telHref } from '../../data/company.js';
import { realSocials } from './socials.js';

const LOGO = '/assets/sportsaal-orizon/brand/sportsaal-logo-ivory.png';

export default function SiteFooter({ onScrollTarget }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { sections, services } = useSiteData();
  const contact = sections?.contact || {};
  const phone = contact.phone || COMPANY_PHONE;
  const email = contact.email || COMPANY_EMAIL;
  const socials = realSocials(sections?.footer?.socials);

  const goHome = (e, anchor) => {
    e.preventDefault();
    if (pathname === '/') onScrollTarget?.(anchor);
    else navigate(`/${anchor}`);
  };

  return (
    <footer className="relative z-10 overflow-hidden bg-black text-white">
      <div className="ss-shell">
        <div className="grid gap-12 border-t border-white/25 py-14 md:grid-cols-12">
          <address className="space-y-5 not-italic md:col-span-5">
            <p className="text-white/75">{contact.location || 'Chennai, Tamil Nadu, India'}</p>
            <p className="flex flex-col items-start gap-1 text-xl">
              <a href={telHref(phone)} className="py-1 hover:text-brand">{phone}</a>
              <a href={`mailto:${email}`} className="py-1 break-all hover:text-brand">{email}</a>
            </p>
            {socials.length > 0 && (
              <p className="flex flex-wrap gap-5">
                {socials.map((s) => (
                  <a key={s.label} href={s.url} target="_blank" rel="noopener noreferrer" className="py-1 hover:text-brand">
                    {s.label}
                  </a>
                ))}
              </p>
            )}
          </address>

          <nav aria-label="Services" className="md:col-span-5">
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {(services || []).map((s) => (
                <li key={s.slug}>
                  <Link to={`/services/${s.slug}`} className="block py-2 text-sm font-medium uppercase hover:text-brand">
                    {s.title}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <nav aria-label="Site" className="text-sm font-medium uppercase md:col-span-2">
            <a href="/#work" onClick={(e) => goHome(e, '#work')} className="block py-2 hover:text-brand">Our work</a>
            <Link to="/auction" className="block py-2 hover:text-brand">Bid login</Link>
            <Link to="/score/login" className="block py-2 hover:text-brand">Score login</Link>
            <a href="/#contact" onClick={(e) => goHome(e, '#contact')} className="block py-2 hover:text-brand">Contact</a>
          </nav>
        </div>

        <img src={LOGO} alt="" width="897" height="130" loading="lazy" className="h-auto w-full" />

        <p className="py-8 text-sm text-white/70">
          © {new Date().getFullYear()} {sections?.footer?.copyrightText || 'Sportsaal Event Management. All rights reserved.'}
        </p>
      </div>
    </footer>
  );
}
