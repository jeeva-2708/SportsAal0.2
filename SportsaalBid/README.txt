SportsaalBid — cricket player auction (rental / SaaS edition)
==============================================================

PAGES
  index.html      Home page + customer Login (username/password from the owner)
  owner.html      Owner panel (you only): create customer/own leagues, logins, extend, block, delete
  organizer.html  Organizer desk: teams, players, purse & bidding settings
  admin.html      Auctioneer console: Start auction, bids, sold/unsold, End/Reopen, Excel/PDF
  screen.html     Big screen for the venue (1920x1080)
  overlay.html    YouTube / OBS browser-source overlay (1920x1080, two camera windows)
  teams.html      Teams & players live view for phones

SCRIPTS / STYLES
  config.js       Supabase project URL + publishable key (safe to be public)
  app.js          Shared code: database, realtime, bid maths, access timer, links
  admin.js, organizer.js, owner.js, index.js, display.js, exports.js
  style.css, display.css
  api/cricheroes.js   Vercel serverless function (reads a public CricHeroes profile)

DATABASE (Supabase SQL Editor — run in this order on a NEW project)
  sql/schema.sql
  sql/002_reauction.sql
  sql/003_screen_mode.sql
  sql/004_team_logo.sql
  sql/005_reserve.sql
  sql/006_rental.sql
  then:  select public.auc_owner_setup('your-owner-password');

TECH STACK
  Plain HTML/CSS/JavaScript (no build step) · Supabase (PostgreSQL, Realtime, RLS, pgcrypto)
  supabase-js 2.45.4 · SheetJS xlsx 0.18.5 · jsPDF 2.5.1 + autotable 3.8.2 · Vercel hosting

DEPLOY
  cd auction-web
  npx vercel deploy --prod
  (To move to a new Supabase project, change url/key in config.js.)

NOT INCLUDED (on purpose)
  .env.local and .vercel/  — your private Vercel login token and project link.
  Never share the Supabase secret / service_role key or database password.

RENTAL RULES (enforced in the database)
  Customer leagues: no time limit while setting up. "Start auction" starts a 12-hour limit.
  The FIRST "End auction" closes access 5 hours later (Reopen allowed within those 5 hours).
  When access closes, every link stops. Your own leagues never expire.
