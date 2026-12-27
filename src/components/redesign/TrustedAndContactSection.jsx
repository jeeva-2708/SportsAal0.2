import React from 'react';
import { Phone, Mail, MapPin, Clock } from 'lucide-react';

export default function TrustedAndContactSection({
  trustedRef,
  partnerLogos = [],
  trustedCfg,
  testimonials = [],
  contactRef,
  contactCfg,
  subjectOptions = [],
  formData,
  setFormData,
  formErrors,
  isSubmitting,
  submitMessage,
  onSubmit,
}) {
  return (
    <>
      {/* =====================================================================
          CHAPTER 08 — TRUSTED BY
          ===================================================================== */}
      <section
        id="trusted-by"
        ref={trustedRef}
        className="relative w-full overflow-hidden border-t border-[#F5F2EA]/8 bg-[#101713] py-24 sm:py-32"
      >
        <div className="pointer-events-none absolute inset-0 z-0">
          <img
            src="/assets/sportsaal-orizon/trusted-by/background.webp"
            alt=""
            loading="lazy"
            className="h-full w-full object-cover opacity-22"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-[#101713] via-[#101713]/75 to-[#101713]" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-5 sm:px-8 lg:px-10">
          <div className="max-w-3xl space-y-4">
            <div className="trust-animate inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
              <span>08 / 09 · Trusted By</span>
            </div>
            <h2 className="trust-animate text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
              TRUST BUILDS GREAT PARTNERSHIPS.
            </h2>
            <p className="trust-animate text-base font-normal leading-relaxed text-[#F5F2EA]/75">
              {trustedCfg?.description ||
                'Top organizations partner with Sportsaal for corporate sports championships and arena partnerships.'}
            </p>
          </div>

          {/* Verified Partner Logos Grid */}
          <div className="trust-animate mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {partnerLogos.map((logo) => (
              <div
                key={logo.id || logo.name}
                className="flex h-28 items-center justify-center rounded-2xl border border-[#F5F2EA]/12 bg-[#141F1A]/88 px-6 backdrop-blur-sm transition hover:border-[#F5F2EA]/30"
              >
                <img
                  src={logo.src}
                  alt={logo.name}
                  className="max-h-10 w-auto object-contain brightness-0 invert opacity-95"
                />
              </div>
            ))}
          </div>

          {/* Verified Client Quotes */}
          {testimonials.length > 0 && (
            <div id="testimonials" className="mt-20">
              <div className="mb-8 flex items-center justify-between border-b border-[#F5F2EA]/10 pb-4">
                <h3 className="text-lg font-bold tracking-tight text-[#F5F2EA] sm:text-xl">
                  What Our Clients Say
                </h3>
                <span className="text-xs font-semibold tracking-[0.16em] text-[#F5F2EA]/45 uppercase">
                  Client Testimonials
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
                {testimonials.map((t) => (
                  <blockquote
                    key={t.id || t.name}
                    className="trust-animate flex flex-col justify-between rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-6"
                  >
                    <p className="text-sm font-normal leading-relaxed text-[#F5F2EA]/85">
                      &ldquo;{t.quote}&rdquo;
                    </p>
                    <footer className="mt-5 border-t border-[#F5F2EA]/10 pt-4">
                      <div className="text-sm font-semibold text-[#F5F2EA]">{t.name}</div>
                      <div className="text-xs text-[#F5F2EA]/60">
                        {t.role} · {t.company}
                      </div>
                    </footer>
                  </blockquote>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* =====================================================================
          CHAPTER 09 — CONTACT
          ===================================================================== */}
      <section
        id="contact"
        ref={contactRef}
        className="editorial-grid-bg relative w-full border-t border-[#F5F2EA]/8 bg-[#0D1310] py-24 sm:py-32"
      >
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-12 px-5 sm:px-8 lg:grid-cols-12 lg:px-10">
          {/* Contact Information */}
          <div className="space-y-6 lg:col-span-5">
            <div className="contact-animate inline-flex items-center gap-3 text-xs font-semibold tracking-[0.2em] text-[#F5F2EA]/60 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-[#E53935]" />
              <span>09 / 09 · Contact Us</span>
            </div>

            <h2 className="contact-animate text-3xl font-bold leading-[1.08] tracking-tight text-[#F5F2EA] sm:text-5xl">
              LET&apos;S CREATE SOMETHING EXTRAORDINARY.
            </h2>

            <p className="contact-animate text-base font-normal leading-relaxed text-[#F5F2EA]/75">
              {contactCfg?.description ||
                "Have an event in mind or a question? We'd love to hear from you. Reach out to our team and let's make it happen."}
            </p>

            <div className="contact-animate grid grid-cols-1 gap-3.5 pt-2 sm:grid-cols-2 lg:grid-cols-1">
              <div className="flex items-start gap-3.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-4">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                <div>
                  <div className="text-[11px] font-semibold tracking-wider text-[#F5F2EA]/45 uppercase">
                    Phone
                  </div>
                  <div className="text-sm font-semibold text-[#F5F2EA]">
                    {contactCfg?.phone || '+91 98765 43210'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-4">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                <div>
                  <div className="text-[11px] font-semibold tracking-wider text-[#F5F2EA]/45 uppercase">
                    Email
                  </div>
                  <div className="text-sm font-semibold text-[#F5F2EA]">
                    {contactCfg?.email || 'info@sportsaal.com'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-4">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                <div>
                  <div className="text-[11px] font-semibold tracking-wider text-[#F5F2EA]/45 uppercase">
                    Location
                  </div>
                  <div className="text-sm font-semibold text-[#F5F2EA]">
                    {contactCfg?.location || 'Chennai, Tamil Nadu, India'}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5 rounded-2xl border border-[#F5F2EA]/10 bg-[#141F1A]/85 p-4">
                <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#E53935]" />
                <div>
                  <div className="text-[11px] font-semibold tracking-wider text-[#F5F2EA]/45 uppercase">
                    Hours
                  </div>
                  <div className="text-sm font-semibold text-[#F5F2EA]">
                    {contactCfg?.hours || 'Mon - Sat | 9 AM - 7 PM'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Inquiry Form */}
          <div className="lg:col-span-7">
            <form
              onSubmit={onSubmit}
              className="contact-animate rounded-3xl border border-[#F5F2EA]/12 bg-[#141F1A]/90 p-6 shadow-2xl sm:p-10"
              noValidate
            >
              <h3 className="text-xl font-bold text-[#F5F2EA]">
                {contactCfg?.formTitle || 'SEND US A MESSAGE'}
              </h3>
              <p className="mt-1 text-sm text-[#F5F2EA]/65">
                {contactCfg?.formSubtitle ||
                  "Fill in the details and we'll get back to you shortly."}
              </p>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wider text-[#F5F2EA]/75 uppercase">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="Your name"
                    className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#101713] px-4 py-3 text-sm text-[#F5F2EA] placeholder-[#F5F2EA]/35 focus:border-[#E53935] focus:outline-none"
                  />
                  {formErrors.name && (
                    <p className="mt-1 text-xs text-[#ff8b94]">{formErrors.name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wider text-[#F5F2EA]/75 uppercase">
                    Email *
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="you@company.com"
                    className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#101713] px-4 py-3 text-sm text-[#F5F2EA] placeholder-[#F5F2EA]/35 focus:border-[#E53935] focus:outline-none"
                  />
                  {formErrors.email && (
                    <p className="mt-1 text-xs text-[#ff8b94]">{formErrors.email}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wider text-[#F5F2EA]/75 uppercase">
                    Phone (10 digits)
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={formData.phone}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        phone: e.target.value.replace(/\D/g, '').slice(0, 10),
                      })
                    }
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#101713] px-4 py-3 text-sm text-[#F5F2EA] placeholder-[#F5F2EA]/35 focus:border-[#E53935] focus:outline-none"
                  />
                  {formErrors.phone && (
                    <p className="mt-1 text-xs text-[#ff8b94]">{formErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold tracking-wider text-[#F5F2EA]/75 uppercase">
                    Service / Subject
                  </label>
                  <select
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#101713] px-4 py-3 text-sm text-[#F5F2EA] focus:border-[#E53935] focus:outline-none"
                  >
                    <option value="">Select an option</option>
                    {subjectOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-4">
                <label className="mb-1.5 block text-xs font-semibold tracking-wider text-[#F5F2EA]/75 uppercase">
                  Message *
                </label>
                <textarea
                  rows={4}
                  value={formData.message}
                  onChange={(e) => setFormData({ ...formData, message: e.target.value })}
                  placeholder="Share tournament dates, teams, venue, or broadcast requirements..."
                  className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#101713] px-4 py-3 text-sm text-[#F5F2EA] placeholder-[#F5F2EA]/35 focus:border-[#E53935] focus:outline-none"
                />
                {formErrors.message && (
                  <p className="mt-1 text-xs text-[#ff8b94]">{formErrors.message}</p>
                )}
              </div>

              {formErrors.submit && (
                <p className="mt-3 text-xs text-[#ff8b94]">{formErrors.submit}</p>
              )}
              {submitMessage && (
                <p className="mt-3 rounded-xl border border-[#29664D] bg-[#163D2D]/60 px-4 py-2.5 text-xs font-medium text-[#F5F2EA]">
                  {submitMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="mt-6 inline-flex w-full items-center justify-center rounded-full bg-[#E53935] px-8 py-3.5 text-xs font-bold tracking-[0.16em] text-[#F5F2EA] uppercase shadow-xl shadow-[#E53935]/20 transition hover:bg-[#C62828] disabled:opacity-60 sm:w-auto cursor-pointer"
              >
                {isSubmitting ? 'Sending...' : 'Send Inquiry'}
              </button>
            </form>
          </div>
        </div>
      </section>
    </>
  );
}
