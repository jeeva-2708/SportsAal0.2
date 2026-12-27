import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';
import { useSiteData } from '../../context/SiteDataContext.jsx';
import { FALLBACK_SECTIONS } from '../../data/fallbackSiteData.js';
import { setContactPrefill } from '../../utils/navigation.js';
import { Gallery, Hero, ServicePaths, Statement, Tools, Work } from '../../components/home/HomeSections.jsx';
import ContactSection from '../../components/home/ContactSection.jsx';

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

// Already shown on this page as main services or software
const FEATURED = new Set([
  'venue-management',
  'event-management',
  'sports-technology',
  'auction-service-management',
  'sportsaal-score',
]);

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

export default function HomePage({ onRegisterScroller }) {
  const { sections, services } = useSiteData();
  const { hash } = useLocation();
  const rootRef = useRef(null);
  const lenisRef = useRef(null);
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia(REDUCED_MOTION).matches);

  const contact = sections?.contact || FALLBACK_SECTIONS.contact;
  const logos = sections?.trusted_by?.logos || FALLBACK_SECTIONS.trusted_by.logos;
  const photos = sections?.hero?.ribbonPhotos || FALLBACK_SECTIONS.hero.ribbonPhotos;
  const otherServices = (services || []).filter((s) => s.is_active !== false && !FEATURED.has(s.slug));

  useEffect(() => {
    const mq = window.matchMedia(REDUCED_MOTION);
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Smooth scrolling, kept in step with ScrollTrigger
  useEffect(() => {
    if (reducedMotion) return undefined;
    const lenis = new Lenis({ lerp: 0.1 });
    lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (t) => lenis.raf(t * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion]);

  const scrollTo = useCallback((anchor, immediate = false) => {
    const el = anchor === '#hero' ? null : document.getElementById(anchor.slice(1));
    const top = el ? el.getBoundingClientRect().top + window.scrollY : 0;
    if (lenisRef.current) lenisRef.current.scrollTo(top, { duration: 1.4, immediate });
    else window.scrollTo(0, top);
  }, []);

  useEffect(() => {
    onRegisterScroller?.(scrollTo);
    return () => onRegisterScroller?.(null);
  }, [onRegisterScroller, scrollTo]);

  // Arriving from another page at /#contact, /#work, ...
  useEffect(() => {
    if (!hash) return undefined;
    const t = setTimeout(() => scrollTo(hash, true), 150);
    return () => clearTimeout(t);
  }, [hash, scrollTo]);

  useGSAP(
    () => {
      if (reducedMotion) return;

      gsap.from('.hero-line', { yPercent: 105, duration: 1.1, stagger: 0.09, ease: 'power4.out' });
      gsap.from('.hero-foot', { autoAlpha: 0, y: 24, duration: 0.9, delay: 0.45, ease: 'power3.out' });

      // The video shrinks into a frame and the headline lifts while the next section slides over
      const shrink = (end, inset, radius) => {
        gsap
          .timeline({
            defaults: { ease: 'none' },
            scrollTrigger: { trigger: '.hero-track', start: 'top top', end, scrub: true },
          })
          .fromTo(
            '.hero-frame',
            { clipPath: 'inset(0% 0% 0% 0% round 0px)' },
            { clipPath: `inset(${inset} round ${radius})`, duration: 1 },
            0
          )
          .to('.hero-copy', { yPercent: -22, opacity: 0, duration: 0.8 }, 0);
      };
      const mm = gsap.matchMedia();
      mm.add('(min-width: 768px)', () => shrink('+=75%', '11% 9% 11% 9%', '28px'));
      mm.add('(max-width: 767px)', () => shrink('+=80%', '8% 5% 8% 5%', '18px'));

      gsap.utils.toArray('.reveal').forEach((el) => {
        SplitText.create(el, {
          type: 'lines',
          mask: 'lines',
          autoSplit: true,
          onSplit: (self) =>
            gsap.from(self.lines, {
              yPercent: 105,
              duration: 0.95,
              stagger: 0.09,
              ease: 'power4.out',
              scrollTrigger: { trigger: el, start: 'top 84%', once: true },
            }),
        });
      });

      gsap.utils.toArray('.fade-up').forEach((el) => {
        gsap.from(el, {
          autoAlpha: 0,
          y: 24,
          duration: 0.8,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 88%', once: true },
        });
      });

      // Photos lie back and stand up as they come into view
      gsap.utils.toArray('.work-tilt').forEach((el) => {
        gsap.fromTo(
          el,
          { rotateX: 42, scale: 0.94 },
          {
            rotateX: 0,
            scale: 1,
            ease: 'none',
            scrollTrigger: { trigger: el.parentElement, start: 'top 95%', end: 'top 30%', scrub: true },
          }
        );
      });
    },
    { scope: rootRef, dependencies: [reducedMotion], revertOnUpdate: true }
  );

  const bookGround = () => {
    setContactPrefill({ subject: 'venue-management' });
    scrollTo('#contact');
  };

  return (
    <main ref={rootRef}>
      <Hero logos={logos} reducedMotion={reducedMotion} onBook={bookGround} onWork={() => scrollTo('#work')} />
      <Statement />
      <ServicePaths otherServices={otherServices} />
      <Work onContact={() => scrollTo('#contact')} />
      <Tools />
      <Gallery photos={photos} socials={sections?.footer?.socials} />
      <ContactSection
        contact={contact}
        subjectOptions={contact.subjectOptions || FALLBACK_SECTIONS.contact.subjectOptions}
      />
    </main>
  );
}
