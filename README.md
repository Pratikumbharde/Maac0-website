# Maac0-website — MAAC0 Software Ecosystem Platform (MERN)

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
│       ├── index.css        # design tokens (MAAC0 green/lime palette, light + dark)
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

> **Not technical?** Read the [team guide](docs/USER-GUIDE.md): how to use the admin, with a full example.

> **AI assistant:** connect Claude Code or Claude Desktop to add your projects as products: see [docs/MCP.md](docs/MCP.md).

## Website builder

Everything visitors see is built from **sections** and edited visually in the admin panel:

- **Pages** (Admin → Pages): the home page, the directory pages (Products, Demos, Solutions, Integrations, Pricing,
  Resources, Case studies, Contact) and any number of your own pages at any address, nested as deep as you like
  (`/about`, `/about/team`). Built-in pages can be edited and hidden but not deleted.
- **Visual editor**: a live preview of the real site. Click text to change it, click an image to swap it, use the bar
  above a section to move, duplicate, hide or remove it, and "+ Add section" to insert one from a gallery of 36
  section types. These include images, banners, galleries, cards, tables, quotes, logo strips, enquiry forms and
  automatic catalog grids (products, categories, solutions, demos, integrations, testimonials, case studies,
  resources), plus the interactive directories. Every section has appearance options (background tone, alignment,
  spacing, anchor).
- **Drafts and publishing**: edits are autosaved as a draft that visitors don't see, until you press Publish. Each
  publish is kept in the version history (last 30) and can be restored. Undo/redo and desktop, tablet and phone
  previews are included.
- **The same editor is used for products, solutions and categories**. The header and footer are edited in
  Navigation; colours, fonts and interface wording in Settings.
- **A look per product**: in Colours & fonts (or "Change this product's look" on a product's form) pick
  "Change the look of: <product>" to give one product page its own colours (light and dark), fonts, text size, corners,
  button shape and shadows, with a live preview of that page. Only the changes are stored; everything else, and
  every product without changes, keeps following the website theme. "Use the website’s look again" removes them.

The contract between the editor, the preview and the API is documented in `docs/BUILDER.md`.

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

## Deploying to Vercel

The repo deploys to Vercel as **one project with two services** (see `vercel.json`):

| Service | Root | Framework | Public paths |
|---|---|---|---|
| `client` | `client/` | Vite (static SPA, with fallback to `index.html`) | everything not listed below |
| `server` | `server/` | Express (entry `server/src/vercel.js`) | `/api/*`, `/sitemap.xml`, `/robots.txt` |

The browser calls `/api` on the same domain, so cookies and CSRF checks work as they do locally, and no service bindings are needed. On Vercel, page titles and descriptions are set in the browser by React. The server-side meta injection used when self-hosting is not active there.

Vercel functions have no persistent disk and no local MongoDB, so production needs two hosted services:

1. **MongoDB Atlas.** Create a free cluster and a database user. Under *Network Access*, allow `0.0.0.0/0` (Vercel has no fixed IPs). Copy the `mongodb+srv://…` URI.
2. **Vercel Blob** for media uploads. In the Vercel project, go to *Storage → Create → Blob* and connect it to the project. This adds `BLOB_STORE_ID` (newer stores, authenticated with Vercel OIDC) or `BLOB_READ_WRITE_TOKEN` (older stores); either one makes uploads go to Blob automatically instead of `server/uploads`.

Steps:
1. In Vercel, *Add New → Project → Import* `Pratikumbharde/Maac0-website`. Keep the root directory as the repo root; Vercel reads both services from `vercel.json`. To run everything locally the Vercel way, use `vercel dev`.
2. Add these **Environment Variables** (Production):

   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `MONGO_URI` | your Atlas URI, including the database name: `mongodb+srv://USER:PASS@cluster0.xxxx.mongodb.net/onewebsite?retryWrites=true&w=majority` |
   | `PUBLIC_SITE_URL` | `https://<your-project>.vercel.app` (or your custom domain) |
   | `ALLOWED_ORIGINS` | same as `PUBLIC_SITE_URL` |
   | `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | first Super Admin (remove the password after first login) |
   | `SMTP_HOST` `SMTP_PORT` `SMTP_SECURE` `SMTP_USER` `SMTP_PASS` `SMTP_FROM` | your SMTP settings (Gmail: `smtp.gmail.com`, `587`, `false`, app password) |
   | `LEAD_NOTIFY_TO` | who receives enquiry emails |
   | `MAX_UPLOAD_MB` | `4` (Vercel limits request bodies to 4.5 MB) |
   | `BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN` | added automatically when you connect the Blob store (choose **Public** access) |

3. Deploy. The first request creates the roles and the Super Admin.
4. Load sample content into Atlas once from your machine (the sample screenshot ships with the client build, so no Blob token is needed):
   ```bash
   cd server
   MONGO_URI="mongodb+srv://..." SEED_ADMIN_EMAIL="you@example.com" SEED_ADMIN_PASSWORD="a-strong-password" npm run seed
   ```
5. Add your custom domain in Vercel and update `PUBLIC_SITE_URL` and `ALLOWED_ORIGINS` to match.

Notes: rate limits are counted per function instance on serverless. For strict global limits, add a shared store such as Upstash Redis. Lead notification emails are sent before the response returns on Vercel, so they aren't cut off when the function freezes.

## Self-hosted deployment (VPS / Docker / Render)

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
| Navy / electric-blue palette | Replaced with the **MAAC0 V3 HTML palette** (ink, lime, mint, forest green) |
| Separate `Features` collection and `/admin/features` | Dropped. Features are edited in the section builder's *Features grid*, so there is no duplicate data |
| Cloudinary / S3 | Local `server/uploads` with sharp optimisation, behind a pluggable storage driver |
| Testimonials / case studies / statistics on the homepage | Shown only when verified content exists |
| HTML prototype extras (favorites, compare, browser translation) | Not carried over. Product comparison is a good Release 2 candidate |
| Analytics | Privacy-friendly per-page daily view counters (no cookies or IPs), shown on the dashboard |
