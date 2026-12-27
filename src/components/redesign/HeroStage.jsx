import React from 'react';
import { ArrowDown, ArrowUpRight } from 'lucide-react';

/**
 * CHAPTER 01 — HERO / INTRODUCTION
 * Clean editorial composition with newly generated floodlit stadium batsman photography,
 * Manrope 800 display headline, supporting copy, and vertical scroll progression.
 */
export default function HeroStage({ sectionRef, onExplore, onContact }) {
  return (
    <section
      id="hero"
      ref={sectionRef}
      className="editorial-grid-bg relative flex min-h-screen w-full items-center overflow-hidden bg-[#101713] pt-28 pb-24"
    >
      {/* Clean Background Stadium Visual + Depth Scrim */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
        <img
          src="/assets/sportsaal-orizon/hero/hero-poster.webp"
          alt="Professional cricket batsman in floodlit stadium"
          className="hero-parallax-img h-full w-full object-cover object-center opacity-70 will-change-transform"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#101713] via-[#101713]/55 to-[#101713]/55" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#101713]/95 via-[#101713]/68 to-transparent" />
      </div>

      {/* Foreground Typography & Actions */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10">
        <div className="max-w-3xl space-y-6">
          <div className="hero-stagger inline-flex items-center gap-3 rounded-full border border-[#F5F2EA]/15 bg-[#163D2D]/65 px-4 py-1.5 backdrop-blur-md">
            <span className="h-2 w-2 rounded-full bg-[#E53935]" />
            <span className="text-[11px] font-semibold tracking-[0.2em] text-[#F5F2EA]/90 uppercase">
              01 / 09 · Sportsaal Event Management
            </span>
          </div>

          <h1 className="hero-stagger text-4xl font-extrabold leading-[1.03] tracking-tight text-[#F5F2EA] sm:text-6xl lg:text-[4.4rem] xl:text-[4.85rem]">
            BEYOND THE GAME.{' '}
            <span className="block text-[#F5F2EA]/88">INTO THE EXPERIENCE.</span>
          </h1>

          <p className="hero-stagger max-w-xl text-base font-normal leading-relaxed text-[#F5F2EA]/80 sm:text-lg">
            Bringing sports, people and experiences together through professional event management and sports solutions.
          </p>

          <div className="hero-stagger flex flex-wrap items-center gap-4 pt-2">
            <button
              type="button"
              onClick={onExplore}
              className="inline-flex items-center gap-2.5 rounded-full bg-[#E53935] px-7 py-3.5 text-xs font-bold tracking-[0.16em] text-[#F5F2EA] uppercase shadow-xl shadow-[#E53935]/20 transition hover:bg-[#C62828] cursor-pointer"
            >
              <span>Explore Services</span>
              <ArrowDown className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={onContact}
              className="inline-flex items-center gap-2 rounded-full border border-[#F5F2EA]/25 bg-[#141F1A]/80 px-7 py-3.5 text-xs font-semibold tracking-[0.16em] text-[#F5F2EA] uppercase backdrop-blur-md transition hover:border-[#F5F2EA] cursor-pointer"
            >
              <span>Contact Us</span>
              <ArrowUpRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
