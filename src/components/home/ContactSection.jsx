import React, { useEffect, useState } from 'react';
import { publicApi } from '../../lib/api.js';
import { consumeContactPrefill } from '../../utils/navigation.js';
import { COMPANY_EMAIL, COMPANY_PHONE, telHref } from '../../data/company.js';

const EMPTY = { name: '', email: '', phone: '', subject: '', message: '' };

/** Sends a copy of the inquiry to the inbox set in Admin > Contact. Throws if it was not accepted. */
async function emailInquiry(target, d) {
  const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(target)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      Name: d.name,
      Email: d.email,
      Phone: d.phone || 'Not provided',
      Subject: d.subject,
      Message: d.message,
      _subject: `Sportsaal Inquiry from ${d.name} (${d.subject})`,
      _captcha: 'false',
      _template: 'table',
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || String(body.success) === 'false') throw new Error('Email not accepted');
}

function Field({ id, label, error, children }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-white/80">{label}</label>
      {children}
      {error && <p id={`${id}-error`} className="mt-2 text-sm text-[#ff8f8f]">{error}</p>}
    </div>
  );
}

export default function ContactSection({ contact, subjectOptions }) {
  const [data, setData] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | sent | failed

  const phone = contact.phone || COMPANY_PHONE;
  const email = contact.email || COMPANY_EMAIL;

  useEffect(() => {
    const apply = (p) =>
      p && setData((d) => ({ ...d, subject: p.subject || d.subject, message: p.message || d.message }));
    apply(consumeContactPrefill());
    const onPrefill = (e) => apply(e.detail);
    window.addEventListener('sportsaal:contact-prefill', onPrefill);
    return () => window.removeEventListener('sportsaal:contact-prefill', onPrefill);
  }, []);

  const bind = (key) => ({
    id: `contact-${key}`,
    name: key,
    className: 'ss-field',
    value: data[key],
    'aria-invalid': Boolean(errors[key]),
    'aria-describedby': errors[key] ? `contact-${key}-error` : undefined,
    onChange: (e) => setData({ ...data, [key]: e.target.value }),
  });

  const submit = async (e) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v.trim()]));
    clean.phone = clean.phone.replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '');
    clean.subject = clean.subject || 'general';

    const errs = {};
    if (!clean.name) errs.name = 'Enter your name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) errs.email = 'Enter a valid email address.';
    if (clean.phone && clean.phone.length !== 10) errs.phone = 'Enter a 10-digit phone number.';
    if (!clean.message) errs.message = 'Tell us what you are planning.';
    setErrors(errs);
    const first = Object.keys(errs)[0];
    if (first) {
      document.getElementById(`contact-${first}`)?.focus();
      return;
    }

    setStatus('sending');
    const results = await Promise.allSettled([
      publicApi.submitContact(clean),
      contact.formEmailTarget
        ? emailInquiry(contact.formEmailTarget, clean)
        : Promise.reject(new Error('No inbox set')),
    ]);
    // One copy reaching the team is enough. Only fail when both were missed.
    if (results.some((r) => r.status === 'fulfilled')) {
      setStatus('sent');
      setData(EMPTY);
    } else {
      setStatus('failed');
    }
  };

  return (
    <section id="contact" className="relative z-10 overflow-hidden bg-black py-20 md:py-28">
      <div className="relative mx-auto grid aspect-square w-[min(92vw,680px)] place-items-center">
        <svg viewBox="0 0 600 600" className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <path id="ring-path" d="M300,300 m-228,0 a228,228 0 1,1 456,0 a228,228 0 1,1 -456,0" />
          </defs>
          <g className="ring-spin">
            <text fill="#fff" fontFamily="Anton, sans-serif" fontSize="76">
              <textPath href="#ring-path" textLength="1425" lengthAdjust="spacing">
                LET’S BUILD YOUR NEXT <tspan fill="#FF2B2B">MATCH DAY</tspan> •{' '}
              </textPath>
            </text>
          </g>
        </svg>
        <div className="relative w-[52%] space-y-5 text-center">
          <h2 className="text-balance text-lg font-medium leading-snug sm:text-2xl">
            Tell us what you’re planning. We’ll tell you how we’d run it.
          </h2>
          <a href={telHref(phone)} className="ss-btn ss-btn-white">Call us</a>
        </div>
      </div>

      <div className="ss-shell mt-16 grid gap-14 md:mt-24 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <h3 className="reveal ss-display text-[clamp(2.75rem,5.2vw,5rem)]">Get in touch</h3>
          <p className="max-w-[44ch] text-base leading-relaxed text-white/80">
            Send us the date, the number of teams and the area you want to play in.
          </p>
          <p className="flex flex-col items-start text-xl">
            <a href={telHref(phone)} className="py-1.5 hover:text-brand">{phone}</a>
            <a href={`mailto:${email}`} className="py-1.5 break-all hover:text-brand">{email}</a>
          </p>
          <p className="text-base text-white/75">
            {contact.location || 'Chennai, Tamil Nadu, India'}
            <br />
            {contact.hours || 'Mon - Sat | 9 AM - 7 PM'}
          </p>
        </div>

        <form onSubmit={submit} noValidate className="grid gap-8 sm:grid-cols-2 lg:col-span-7">
          <Field id="contact-name" label="Name" error={errors.name}>
            <input type="text" autoComplete="name" {...bind('name')} />
          </Field>
          <Field id="contact-email" label="Email" error={errors.email}>
            <input type="email" autoComplete="email" {...bind('email')} />
          </Field>
          <Field id="contact-phone" label="Phone (optional)" error={errors.phone}>
            <input type="tel" autoComplete="tel" {...bind('phone')} />
          </Field>
          <Field id="contact-subject" label="What do you need?">
            <select {...bind('subject')}>
              <option value="">Choose a service</option>
              {subjectOptions.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field id="contact-message" label="Message" error={errors.message}>
              <textarea rows={4} {...bind('message')} />
            </Field>
          </div>
          <div className="space-y-4 sm:col-span-2">
            <button type="submit" disabled={status === 'sending'} className="ss-btn ss-btn-white">
              {status === 'sending' ? 'Sending' : 'Send message'}
            </button>
            <p role="status" className="text-base">
              {status === 'sent' && 'Thanks, we have your message and will get back to you shortly.'}
              {status === 'failed' && (
                <span className="text-[#ff8f8f]">
                  Your message did not go through. Please call {phone} or email {email}.
                </span>
              )}
            </p>
          </div>
        </form>
      </div>
    </section>
  );
}
