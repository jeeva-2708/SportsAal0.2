# Sportsaal

The Sportsaal web platform: a public marketing site for sports services, plus three tools that run behind it.

| Area | Path | What it does |
| --- | --- | --- |
| Public site | `/` | Home page, service pages and contact form |
| Admin portal | `/admin-login` | Edits site content, services and images, and tracks inquiries |
| Auction | `/auction` | Runs live cricket player auctions, with a big screen and an OBS overlay |
| Score | `/score` | Puts live cricket scores on a stream as an OBS overlay |

It is one Node.js app: a React single-page app and an Express API, backed by MySQL.

**Stack:** React 18, React Router 7, Vite 6, Tailwind CSS 4, GSAP and Lenis on the front end. Express 5, MySQL/MariaDB and optional Supabase Storage on the back end.

## Getting started

You need **Node.js 22 or newer** and a running **MySQL or MariaDB** server.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy the example environment file:

   ```bash
   cp .env.example .env
   ```

3. In `.env`, set your `MYSQL_*` values and choose your own passwords (see [Configuration](#configuration)). Do this before the first run, because the passwords are saved to the database when it is first seeded.

4. Start the API and the website together:

   ```bash
   npm run dev:all
   ```

Open <http://localhost:5173>. The API runs on port 5000, and Vite forwards `/api` and `/uploads` to it.

On startup the server creates the database if it is missing, applies `server/schema.sql` and adds starter content. To check the database connection, open <http://localhost:5000/api/health>.

To work on the public pages only, run `npm run dev`. Without the API, the site shows the built-in content from `src/data/fallbackSiteData.js`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev:all` | Run the API and the Vite dev server together |
| `npm run dev` | Run the Vite dev server only |
| `npm run server` | Run the API only (same as `npm start`) |
| `npm run build` | Build the front end into `dist/` |
| `npm run preview` | Preview the built front end |
| `npm run db:init` | Create the database, apply the schema and add starter content |
| `npm run admin:reset-password -- --email <email> --password <password>` | Reset an admin login, or create it if it does not exist |
| `npm run auction:owner-setup -- --password <password>` | Set the auction owner password and sign out existing owner sessions |
| `npm run score:test` | Run the scoring engine tests |

The API does not reload on changes, so restart it after editing `server/`. `npm run lint` is defined, but ESLint is not installed or configured yet.

## Configuration

Settings are read from `.env` in the project root. Never commit that file.

| Variable | Notes |
| --- | --- |
| `PORT` | API port. Default `5000`. The Vite proxy expects 5000, so update `vite.config.js` if you change it. |
| `NODE_ENV` | Set to `production` to serve `dist/` from Express and use secure cookies. |
| `CORS_ORIGIN` | Site origin. Default `http://localhost:5173`. |
| `DATABASE_URL` | Full connection string. Used instead of the `MYSQL_*` values when set. The database must already exist. |
| `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` | Connection details. `MYSQL_PASSWORD` must be present, even if it is empty. |
| `MYSQL_SSL` | Set to `true` if your database host requires SSL. |
| `JWT_SECRET` | Signs admin sessions. Use a random string of 32 or more characters in production. |
| `CREDENTIALS_ENC_KEY` | Optional. Key for encrypting stored credentials. Falls back to `JWT_SECRET`. |
| `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_DEFAULT_PASSWORD` | First admin portal login. Only used when no admin exists. |
| `AUCTION_OWNER_PASSWORD` | First auction owner password, at least 8 characters. |
| `SCORE_ADMIN_PASSWORD` | First Score admin password, at least 8 characters. The username is `sportsaal-admin`. Falls back to the admin password. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | Optional image storage. Without these, uploads are saved in `uploads/gallery/`. |
| `ALLOW_INSECURE_COOKIE` | Set to `true` only to test a production build over plain HTTP. |

## The tools

### Admin portal

Sign in at `/admin-login` to edit page sections, services and their items, the image gallery and contact inquiries. Uploads can be JPG, PNG, WebP, AVIF, GIF or SVG, up to 12 MB each and 10 at a time.

### Auction

| Page | Who uses it |
| --- | --- |
| `/auction` | Customers, to sign in |
| `/auction/owner` | Sportsaal, to create leagues and customer logins |
| `/auction/:leagueSlug/organizer/:key` | Organizers, to set up teams, players and purses |
| `/auction/:leagueSlug/admin/:key` | The auctioneer, to run bidding |
| `/auction/:leagueSlug/teams` | Teams and viewers, on a phone |
| `/auction/:leagueSlug/screen` | The big screen at the venue |
| `/auction/:leagueSlug/overlay` | OBS, as a browser source |

Organizer and auctioneer links contain a private key, so share them only with the people who need them. Customer leagues have a 12-hour limit once the auction starts, and close 5 hours after it first ends. The owner can extend this.

### Score

| Page | Who uses it |
| --- | --- |
| `/score/login` | Customers, to sign in |
| `/score` | Streamers, to pick a match and control the overlay |
| `/score/overlay/:streamKey` | OBS, as a browser source |
| `/score/admin-login` | Sportsaal, to sign in |
| `/score/admin` | Sportsaal, to manage customer logins |
| `/score/scorer` | Sportsaal, to score a match ball by ball |

Match data comes from CricHeroes pages or from Sportsaal's own scorer. CricHeroes data is read from its public web pages, so it can stop working if those pages change.

## Project structure

```text
src/
  components/home/      Home page sections, navbar and footer
  components/redesign/  Earlier redesign. Only ServiceSchematicVisual is still used
  components/common/    Shared components
  pages/                Home, ServiceDetail, Admin, Auction and Score
  context/              Loads site content from the API
  data/                 Built-in fallback content
  data/company.js       Default phone number and email
  styles/theme.css      Tailwind theme and public site styles
  sections/             Earlier home page sections, not used by the current one
server/
  index.js              Express app and startup
  config.js             Environment settings
  schema.sql            Database tables
  seed.js               Database setup and starter content
  routes/               API endpoints
  services/             Auction, scoring and credential logic
  storage.js            Supabase or local image storage
  tests/                Scoring engine tests
public/                 Static files
SportsaalBid/           Original standalone auction app, with its own README.txt
```

The API is grouped under `/api/public`, `/api/auth`, `/api/admin`, `/api/auction`, `/api/score` and `/api/cricheroes`.

Design and responsiveness rules are in [AGENTS.md](AGENTS.md). Shared styles in `src/styles/theme.css` start with `ss-`, so they do not affect the Auction, Score and Admin pages.

The home page video and images are in `public/assets/home/`. The hero plays `hero-hit.mp4` once and then loops `hero-ball.mp4`. Portrait screens use the `-mobile` versions. Each video has a `.webp` of its first frame with the same name. The last frame of the hit must match the first frame of the ball clip, so replace them together.

## Deployment

### Render

[render.yaml](render.yaml) deploys the whole app as one web service. Before the first deploy:

1. Create a MySQL database and set `DATABASE_URL`.
2. Set the Supabase variables, because files saved to the service's local disk are lost on redeploy.
3. Add `ADMIN_EMAIL`, `ADMIN_DEFAULT_PASSWORD`, `AUCTION_OWNER_PASSWORD` and `SCORE_ADMIN_PASSWORD` yourself. They are not in `render.yaml`, and the admin and Score logins otherwise start with the default password in the source code.

Run a single instance. Live auction updates are held in memory, so they do not reach viewers connected to another instance.

### Any Node.js host

```bash
npm install --include=dev
npm run build
npm start
```

Set `NODE_ENV=production` when running `npm start`.

### Netlify

[netlify.toml](netlify.toml) publishes the front end only. The admin portal, auction, scoring and contact form need the API, and no proxy to it is configured.

## Security checklist

- Set your own `JWT_SECRET` and all passwords before going live.
- Keep `SUPABASE_SERVICE_ROLE_KEY` on the server only.
- Restrict access to the database and its backups. They hold recoverable login credentials, not just hashes.
