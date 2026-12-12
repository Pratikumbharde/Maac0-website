# Maac0-website — MAA0 Software Ecosystem Platform (MERN)

A multi-product software discovery website with a full CMS/admin panel.
Visitors browse products, categories, industry solutions, demos, integrations, pricing and resources, and submit enquiries.
Everything public is managed from `/admin`. Adding a product, editing its page sections, uploading screenshots or creating demos needs no code changes.

- **client/**: React 19 + Vite 8, React Router 7, Tailwind CSS 4, Motion. Public site (`src/site`) and admin CMS (`src/admin`) are separate lazy bundles.
- **server/**: Node + Express 5, MongoDB + Mongoose 9, Zod 4 validation. Session auth with HTTP-only cookies, role permissions, sharp image processing and Nodemailer.

## Project structure

```
onewebsite/
├── package.json             # root scripts (dev, build, seed, test, start)
├── client/
│   ├── index.html           # <!--seo--> block is replaced per page by the server in production
│   ├── public/              # logo.svg, favicon.png
│   └── src/
│       ├── main.jsx         # router: /admin/* → AdminApp, /* → SiteApp
│       ├── index.css        # design tokens (MAA0 green/lime palette, light + dark)
│       ├── lib/             # api client, hooks, formatters
│       ├── components/      # shared UI kit + <Seo>
│       ├── site/            # public website (pages, layout, section renderers, lead form)
│       └── admin/           # admin CMS (dashboard, resource managers, section builder, media, leads…)
└── server/
    ├── API.md               # REST API reference
    ├── src/
    │   ├── app.js / server.js
    │   ├── config/          # env + db
    │   ├── models/          # auth (User, Role, Session, AuditLog), catalog (Product, Category, Section, Demo,
    │   │                    #   Integration, PricingPlan), content (Solution, Testimonial, CaseStudy, Page,
    │   │                    #   BlogPost, Navigation, SiteSettings, Media), ops (Lead, PageView)
    │   ├── validators/      # Zod schemas incl. typed schema per section type
    │   ├── middleware/      # auth/session, CSRF guard, rate limits, errors
    │   ├── routes/          # auth, public, admin/* (generic CRUD factory + sections, media, leads, users, system)
    │   ├── lib/             # crud factory, storage (uploads), mailer, audit, permissions, utils
    │   ├── seo/             # sitemap.xml, robots.txt, per-page meta injection for the built SPA
    │   └── seed/            # bootstrap (roles + Super Admin from env) and sample content
    ├── tests/               # node:test + supertest integration tests
    └── uploads/             # uploaded media (git-ignored)
```

## Requirements

- Node.js 20+ (tested on 22)
- MongoDB 6+ running locally (`mongodb://127.0.0.1:27017`) or a MongoDB Atlas URI

## Setup

```bash
npm run install:all                 # installs root, server and client dependencies
cp server/.env.example server/.env  # then edit values (see below)
npm run seed                        # creates roles, the Super Admin and sample content
npm run dev                         # API on :5000, website on http://localhost:5173
```

- Website: http://localhost:5173
- Admin: http://localhost:5173/admin. Log in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` from `server/.env`.

### Admin setup

1. Set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` (10+ characters) in `server/.env`.
2. Start the server or run `npm run seed`. A Super Admin is created **only if none exists**.
3. Log in, change the password (user menu → Change password), then **remove `SEED_ADMIN_PASSWORD` from `.env`**.
4. Create other users in **Admin → Users & roles**. The built-in roles are Super Admin, Admin, Content Manager and Sales Manager. Permissions per role are editable there and enforced by the API.

### Environment variables (`server/.env`)

| Variable | Purpose |
|---|---|
| `MONGO_URI` | MongoDB connection string |
| `PORT` | API port (default 5000) |
| `PUBLIC_SITE_URL` | Public URL used in sitemap, canonical tags and email links |
| `ALLOWED_ORIGINS` | Comma-separated origins allowed to make cookie-authenticated requests |
| `SESSION_TTL_HOURS` | Admin session lifetime (default 12) |
| `COOKIE_SECURE` / `TRUST_PROXY` | `true` in production behind HTTPS / a reverse proxy |
| `SEED_ADMIN_NAME/EMAIL/PASSWORD` | Initial Super Admin (never hardcoded) |
| `UPLOAD_DIR`, `MAX_UPLOAD_MB` | Media storage folder (default `server/uploads`) and per-file limit |
| `SMTP_HOST/PORT/SECURE/USER/PASS/FROM` | SMTP for lead notifications. Leave `SMTP_HOST` empty in development to skip sending |
| `LEAD_NOTIFY_TO` | Extra notification recipients (also configurable in Admin → Settings) |
| `CLIENT_DIST` | Built client path served by Express in production (default `../client/dist`) |

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | API (nodemon) + Vite dev server with `/api` and `/uploads` proxy |
| `npm run seed` | Baseline + sample content (skips if products exist) |
| `npm run seed:reset` | Wipes **content** collections and re-seeds (users, roles and leads are kept) |
| `npm test` | Backend integration tests (uses the `onewebsite_test` database; override with `MONGO_URI_TEST`) |
| `npm run build` | Production build of the client into `client/dist` |
| `npm start` | Production server: API + built client + sitemap/robots + SEO meta injection |

## Deployment

Express serves the API and the built React app from one origin, so cookies, CSRF checks and SEO meta injection all work without extra configuration.

```bash
npm run install:all
npm run build
NODE_ENV=production npm start      # or use a process manager: pm2 start server/src/server.js --name maa0
```

Production checklist:
- `NODE_ENV=production`, `PUBLIC_SITE_URL=https://your-domain`, `ALLOWED_ORIGINS=https://your-domain`
- Behind nginx/a load balancer with HTTPS: `TRUST_PROXY=true` (cookies are `Secure` automatically in production)
- Use a managed MongoDB (Atlas) with backups enabled; back up `server/uploads` too, or mount it on a persistent volume
- Configure SMTP and add notification recipients in Admin → Settings
- Remove `SEED_ADMIN_PASSWORD` after the first login
- Replace the draft Privacy and Terms pages (Admin → Pages) with legally approved text
- Review every product's status label (Live / Beta / Coming soon / Internal) before launch

Example nginx block:

```nginx
server {
  server_name example.com;
  client_max_body_size 50m;
  location / { proxy_pass http://127.0.0.1:5000; proxy_set_header Host $host;
               proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; proxy_set_header X-Forwarded-Proto $scheme; }
}
```

**Media storage.** Uploads are validated by decoding them with sharp, then stored as optimised WebP with responsive variants (480/960/1600 px) in `server/uploads`. To move to S3/R2/Cloudinary later, implement the same `put/remove` interface in `server/src/lib/storage.js`.

## Security summary

- Passwords hashed with scrypt; account lock after 5 failed logins; login and form rate limiting
- Server-side sessions (hashed tokens in MongoDB with TTL) in HTTP-only, SameSite=Lax cookies; sessions revoked on password reset or deactivation
- CSRF: required `X-Requested-With` header plus Origin allow-list on all state-changing admin requests
- Role permissions checked on every admin endpoint; the last Super Admin cannot be removed
- Zod validation on every write; URLs restricted to http(s) or relative paths (no `javascript:`)
- Uploads: image MIME allow-list, size/count limits, real decoding, SVGs rasterised, path-traversal guard
- Helmet security headers and CSP; leads are never exposed by public APIs; CSV export guards against formula injection
- Audit log for logins, content changes, exports, user and role changes

## Content rules (from the research brief)

- No invented testimonials, customer logos, case studies or statistics. Testimonials appear only when **approved**, case studies only when **verified**, and statistics sections require a source.
- Product maturity labels are honest. `internal` products are never listed publicly.
- Demos use synthetic sample data. Sandbox demos run in a sandboxed iframe behind a "demonstration environment" banner.

## Scope decisions vs. the master prompt

| Prompt item | Decision |
|---|---|
| Next.js / TypeScript | Kept the existing **MERN** setup (Vite + React, JavaScript). SEO comes from per-route meta injection in Express, React 19 native `<title>/<meta>`, JSON-LD, sitemap and robots |
| Navy / electric-blue palette | Replaced with the **MAA0 V3 HTML palette** (ink, lime, mint, forest green) |
| Separate `Features` collection and `/admin/features` | Dropped. Features are edited in the section builder's *Features grid*, so there is no duplicate data |
| Cloudinary / S3 | Local `server/uploads` with sharp optimisation, behind a pluggable storage driver |
| Testimonials / case studies / statistics on the homepage | Shown only when verified content exists |
| HTML prototype extras (favorites, compare, browser translation) | Not carried over. Product comparison is a good Release 2 candidate |
| Analytics | Privacy-friendly per-page daily view counters (no cookies or IPs), shown on the dashboard |
