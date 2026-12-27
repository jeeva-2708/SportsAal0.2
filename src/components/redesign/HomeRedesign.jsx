import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Lenis from 'lenis';
import StageHud from './StageHud.jsx';
import HeroStage from './HeroStage.jsx';
import EcosystemAndJourneySection from './EcosystemAndJourneySection.jsx';
import ServicesAndWhySection from './ServicesAndWhySection.jsx';
import TechAndProcessSection from './TechAndProcessSection.jsx';
import TrustedAndContactSection from './TrustedAndContactSection.jsx';
import { useSiteData } from '../../context/SiteDataContext.jsx';
import { publicApi } from '../../lib/api.js';
import { consumeContactPrefill } from '../../utils/navigation.js';
import { FALLBACK_SECTIONS } from '../../data/fallbackSiteData.js';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export default function HomeRedesign({ onRegisterScroller, onStageChange }) {
  const { sections, services } = useSiteData();
  const activeServices = (services || []).filter((s) => s.is_active !== false);

  const trustedCfg = sections?.trusted_by || FALLBACK_SECTIONS.trusted_by;
  const partnerLogos =
    Array.isArray(trustedCfg.logos) && trustedCfg.logos.length > 0
      ? trustedCfg.logos
      : FALLBACK_SECTIONS.trusted_by.logos;
  const testimonialsCfg = sections?.testimonials || FALLBACK_SECTIONS.testimonials;
  const testimonials = Array.isArray(testimonialsCfg.items) ? testimonialsCfg.items : [];
  const contactCfg = sections?.contact || FALLBACK_SECTIONS.contact;

  const subjectOptions =
    Array.isArray(contactCfg.subjectOptions) && contactCfg.subjectOptions.length > 0
      ? contactCfg.subjectOptions
      : [
          ...activeServices.map((s) => ({ value: s.slug, label: s.title })),
          { value: 'general', label: 'General Inquiry' },
        ];

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [activeStage, setActiveStage] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);

  const rootRef = useRef(null);
  const heroRef = useRef(null);
  const ecosystemRef = useRef(null);
  const journeyRef = useRef(null);
  const servicesRef = useRef(null);
  const whyRef = useRef(null);
  const technologyRef = useRef(null);
  const processRef = useRef(null);
  const trustedRef = useRef(null);
  const contactRef = useRef(null);
  const lenisRef = useRef(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    subject: '',
    message: '',
  });
  const [formErrors, setFormErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitMessage, setSubmitMessage] = useState('');

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    const applyPrefill = (payload) => {
      if (!payload) return;
      setFormData((prev) => ({
        ...prev,
        subject: payload.subject || prev.subject,
        message: payload.message || prev.message,
      }));
    };
    const initial = consumeContactPrefill();
    if (initial) applyPrefill(initial);
    const onPrefill = (e) => applyPrefill(e.detail);
    window.addEventListener('sportsaal:contact-prefill', onPrefill);
    return () => window.removeEventListener('sportsaal:contact-prefill', onPrefill);
  }, []);

  const scrollToTarget = (anchor) => {
    const target = anchor === '#hero' ? 0 : document.querySelector(anchor);
    if (lenisRef.current) {
      lenisRef.current.scrollTo(target ?? 0, { duration: 1.05 });
    } else if (target === 0) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    onRegisterScroller?.(scrollToTarget);
  });

  useEffect(() => {
    onStageChange?.(activeStage);
  }, [activeStage, onStageChange]);

  // Lenis Vertical Smooth Scroll + ScrollTrigger Synchronization
  useEffect(() => {
    if (reducedMotion) return;
    const lenis = new Lenis({
      lerp: 0.085,
      smoothWheel: true,
    });
    lenisRef.current = lenis;
    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [reducedMotion]);

  // Master Vertical GSAP Scroll Choreography across 9 Chapters
  useGSAP(
    () => {
      const stageRefs = [
        heroRef.current,
        ecosystemRef.current,
        journeyRef.current,
        servicesRef.current,
        whyRef.current,
        technologyRef.current,
        processRef.current,
        trustedRef.current,
        contactRef.current,
      ];

      // Always track active chapter & scroll progress even under reduced motion
      ScrollTrigger.create({
        trigger: rootRef.current,
        start: 'top top',
        end: 'bottom bottom',
        onUpdate: (self) => setScrollProgress(self.progress),
      });

      stageRefs.forEach((el, idx) => {
        if (!el) return;
        ScrollTrigger.create({
          trigger: el,
          start: 'top 50%',
          end: 'bottom 50%',
          onEnter: () => setActiveStage(idx),
          onEnterBack: () => setActiveStage(idx),
        });
      });

      if (reducedMotion) return;

      // Chapter 01 Hero subtle vertical parallax
      gsap.from('.hero-stagger', {
        y: 22,
        opacity: 0,
        stagger: 0.08,
        duration: 0.75,
        ease: 'power2.out',
      });

      gsap.to('.hero-parallax-img', {
        yPercent: 12,
        scale: 1.06,
        ease: 'none',
        scrollTrigger: {
          trigger: heroRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      // Helper for progressive bidirectional chapter reveals (never traps invisible on fast scroll)
      const bindGroupReveal = (selector, triggerEl) => {
        const els = triggerEl?.querySelectorAll(selector);
        if (!els || els.length === 0) return;
        gsap.from(els, {
          y: 20,
          opacity: 0,
          stagger: 0.06,
          duration: 0.65,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
          scrollTrigger: {
            trigger: triggerEl,
            start: 'top 86%',
            toggleActions: 'play none none reverse',
          },
        });
      };

      bindGroupReveal('.eco-animate', ecosystemRef.current);
      bindGroupReveal('.journey-stage-card', journeyRef.current);
      bindGroupReveal('.service-card-item', servicesRef.current);
      bindGroupReveal('.why-animate', whyRef.current);
      bindGroupReveal('.tech-animate', technologyRef.current);
      bindGroupReveal('.process-animate', processRef.current);
      bindGroupReveal('.trust-animate', trustedRef.current);
      bindGroupReveal('.contact-animate', contactRef.current);

      // Chapter 03 Editorial Image Mask Reveal
      gsap.fromTo(
        '.editorial-mask-reveal',
        { clipPath: 'inset(10% 0% 10% 0%)' },
        {
          clipPath: 'inset(0% 0% 0% 0%)',
          duration: 0.85,
          ease: 'power2.out',
          scrollTrigger: {
            trigger: journeyRef.current,
            start: 'top 78%',
            end: 'top 35%',
            scrub: 0.6,
          },
        }
      );
    },
    { scope: rootRef, dependencies: [reducedMotion, activeServices.length] }
  );

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!formData.name.trim()) errs.name = 'Please enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      errs.email = 'Please enter a valid email address.';
    }
    const digits = formData.phone.replace(/\D/g, '');
    if (digits && digits.length !== 10) {
      errs.phone = 'Phone number must be 10 digits.';
    }
    if (!formData.message.trim()) errs.message = 'Please tell us about your requirement.';

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setIsSubmitting(true);
    setSubmitMessage('');
    try {
      await publicApi.submitInquiry({
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: digits,
        subject: formData.subject || 'general',
        message: formData.message.trim(),
      });
      setSubmitMessage('Thank you! Our team has received your inquiry and will respond shortly.');
      setFormData({ name: '', email: '', phone: '', subject: '', message: '' });
    } catch (err) {
      setFormErrors({
        submit: err?.message || 'Unable to submit right now. Please email info@sportsaal.com.',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className="sportsaal-editorial-root relative min-h-screen bg-[#101713] text-[#F5F2EA] font-sans selection:bg-[#E53935] selection:text-[#F5F2EA]"
    >
      <StageHud
        activeStage={activeStage}
        progress={scrollProgress}
        onSelectChapter={scrollToTarget}
      />

      {/* 01 HERO */}
      <HeroStage
        sectionRef={heroRef}
        onExplore={() => scrollToTarget('#services')}
        onContact={() => scrollToTarget('#contact')}
      />

      {/* 02 ECOSYSTEM & 03 SPORTING EVENT JOURNEY */}
      <EcosystemAndJourneySection
        ecosystemRef={ecosystemRef}
        journeyRef={journeyRef}
      />

      {/* 04 OUR INTEGRATED SERVICES & 05 WHY SPORTSAAL */}
      <ServicesAndWhySection
        servicesRef={servicesRef}
        whyRef={whyRef}
        activeServices={activeServices}
      />

      {/* 06 SPORTS TECHNOLOGY & 07 HOW WE WORK */}
      <TechAndProcessSection
        technologyRef={technologyRef}
        processRef={processRef}
      />

      {/* 08 TRUSTED BY & 09 CONTACT */}
      <TrustedAndContactSection
        trustedRef={trustedRef}
        partnerLogos={partnerLogos}
        trustedCfg={trustedCfg}
        testimonials={testimonials}
        contactRef={contactRef}
        contactCfg={contactCfg}
        subjectOptions={subjectOptions}
        formData={formData}
        setFormData={setFormData}
        formErrors={formErrors}
        isSubmitting={isSubmitting}
        submitMessage={submitMessage}
        onSubmit={handleContactSubmit}
      />
    </div>
  );
}
