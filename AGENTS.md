# Sportsaal 3.0 Project Guidelines & Blueprint

## 1. Vision & Overview
The public site uses large condensed headlines, full-width black and white sections, one red accent and a few strong scroll effects. The layout and motion take their direction from mdntevents.com. Use Sportsaal's own brand, copy and images.

Lead with the three main services: Ground Booking, Event Management and Live Streaming.

---

## 2. Core Theme & Design Tokens
Defined in `src/styles/theme.css`. There is no light/dark toggle. Sections alternate between black and white.

### Color Palette
- **Black**: `#000000` (default background)
- **White**: `#FFFFFF` (alternate sections, text on black)
- **Brand Red**: `--color-brand: #FF2B2B` (key words, button dots, the software section)
- **Brand Red, dark**: `--color-brand-dark: #D41F1F`
- Use black text on red, not white. It is easier to read.

### Typography
- **Headings**: `'Anton'`, uppercase (`.ss-display`)
- **Body and UI**: `'Inter'`

### Shared classes
Prefix shared classes with `ss-` (`.ss-btn`, `.ss-shell`, `.ss-field`). The Auction and Score pages have their own `.btn` and `.field` styles, and unprefixed names will break them.

---

## 3. Home Page Sections
Built in `src/components/home/` and put together in `src/pages/Home/HomePage.jsx`.

1. **Navbar**: three main services, Our Work and `BOOK A GROUND`. Hides on scroll down, returns on scroll up.
2. **Hero**: looping video shown straight away, with no intro or loader. On scroll it shrinks into a rounded frame and the next section slides over it.
3. **Statement**: one large sentence with key words in red.
4. **Main services**: three large titles. Text only on desktop, with an inline photo on smaller screens.
5. **Our Work**: photos tilt upright on scroll. Replace with real events when available.
6. **Software**: Sportsaal Bid and Sportsaal Score, on red.
7. **Gallery**: moving photo strip, edited in Admin under the hero photos.
8. **Contact**: rotating text ring, contact details and inquiry form.
9. **Footer**: contact details, links and a full-width logo.

---

## 4. Development & Implementation Rules
1. **One Theme**: No theme toggle or dual-theme overrides.
2. **High-Performance Animations**: Smooth CSS keyframes, transforms, and transitions (`transform`, `opacity`). Respect `prefers-reduced-motion`.
3. **Mandatory Mobile Responsiveness (CRITICAL)**: Every new design, component, and section we build MUST be fully mobile-responsive across small devices (≤480px) and tablets (≤768px / ≤1150px). Elements must never leave huge dead gaps, unreadable text, or awkward empty space; layouts must scale cohesively and look polished on mobile viewports.
4. **Mobile Navigation Architecture**: The mobile navbar must always display the brand logo and the hamburger menu toggle. Secondary header action buttons (e.g. "BOOK A GROUND") must be moved cleanly inside the mobile full-screen menu drawer rather than cluttering the mobile header bar.
5. **Curated High-Res Media**: Multi-sport action visuals optimized in WebP/JPG format.
