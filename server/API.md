# REST API reference

Base URL: `/api`. JSON everywhere. Errors: `{ message, errors?: [{ path, message }] }` with proper HTTP status.
Paginated lists return `{ items, total, page, pages, limit }`. Query: `page`, `limit`, `q` (search), `sort` (`field` or `-field`).

Image/URL fields are plain strings (`/uploads/...` or `https://...`). Media records also carry `variants: [{ width, url }]`.

## Public API — `/api/public` (no auth, only published content)

| Method | Path | Notes |
|---|---|---|
| GET | `/bootstrap` | `{ settings, navigation, categories:[{_id,name,slug,icon,description,productCount}], megaProducts:[{name,slug,tagline,logo,category:{name,slug},maturity}], solutions:[{name,slug,icon,summary}] }` — layout data |
| GET | `/home` | `{ featuredProducts, categories, solutions, demos, integrations, testimonials, caseStudies, resources, productCount }` |
| GET | `/products` | `?q&category=<slug>&industry=<slug>&maturity=live\|beta\|coming_soon&featured=true&sort=featured\|name\|newest&page&limit` → paginated + `facets:{ categories, industries }` |
| GET | `/products/:slug` | `{ product, sections, plans, demos, testimonials, related }`. `?preview=1` shows drafts to a signed-in admin with `products:read`. Product has `category`, `industries`, `integrations` populated. Sections enabled + ordered; `interactiveDemo` sections get `data.demoDoc` resolved |
| GET | `/categories/:slug` | `{ category, products }` |
| GET | `/solutions` | `{ items }` |
| GET | `/solutions/:slug` | `{ solution (products populated), sections, caseStudies, demos }` |
| GET | `/demos` | `?product=<slug>&category=<slug>&type=video\|walkthrough\|sandbox` → `{ items, products, categories }` (items have `product:{name,slug,logo,category}`) |
| GET | `/demos/:slug` | `{ demo, product, related }` |
| GET | `/integrations` | `?q&category&kind` → `{ items, categories }` |
| GET | `/integrations/:slug` | `{ integration (products populated) }` |
| GET | `/pricing` | `{ groups:[{ product:{name,slug,logo,tagline}, plans }] }` |
| GET | `/resources` | `?type=blog\|guide\|tutorial\|announcement\|documentation&q&page&limit` → paginated |
| GET | `/resources/:slug` | `{ post, related }` |
| GET | `/case-studies` | `{ items }` (verified + published only) |
| GET | `/case-studies/:slug` | `{ caseStudy }` |
| GET | `/pages/:slug` | `{ page, sections }` (`?preview=1` for admins) |
| GET | `/search` | `?q` → `{ products, solutions, integrations, resources, demos }` |
| POST | `/leads` | body: `name,email,phone?,company?,designation?,product?(id),enquiryType(sales\|demo\|support\|general\|partnership),message?,consent:true,sourcePage?,utm?,website(honeypot, empty)` → `201 { ok:true }`. Rate limited |
| POST | `/track` | `{ path }` → `204`. Aggregate page-view counter, no identifiers |

Also served by Express: `GET /sitemap.xml`, `GET /robots.txt`, `GET /uploads/*`.

## Auth — `/api/auth`

| Method | Path | Notes |
|---|---|---|
| POST | `/login` | `{ email, password }` → sets HTTP-only `sid` cookie, returns `{ user, permissions }`. Rate limited, account lock after repeated failures |
| POST | `/logout` | clears session |
| GET | `/me` | `{ user:{_id,name,email,role:{_id,key,name}}, permissions:[...] }` or 401 |
| POST | `/change-password` | `{ currentPassword, newPassword }` |

## Admin API — `/api/admin` (session cookie required)

**Every non-GET request must send header `X-Requested-With: fetch`** (CSRF guard). Permissions are `<resource>:read|write`; `*` = all.

Generic CRUD (`GET /`, `GET /:id`, `POST /`, `PUT /:id` (partial), `DELETE /:id`) for:
`/products` (+ `POST /:id/duplicate`; filters `status, maturity, featured, category`), `/categories`, `/demos` (filters `status,type,product`), `/solutions`, `/integrations` (filters `status,kind,availability`), `/pricing` (filters `product,status`), `/testimonials` (filters `approved,product`), `/case-studies`, `/blog` (filters `status,type`), `/pages`.
Slugs are auto-generated from name/title when omitted and kept unique.

| Method | Path | Notes |
|---|---|---|
| GET | `/dashboard` | `{ counts:{products,published,drafts,categories,demoRequests,enquiries,newLeads}, recentLeads, recentProducts, activity:[{date,count}] (14 days), topPages }` |
| GET | `/options` | `{ categories, products, solutions, integrations, demos, users }` — `{_id,name|title,slug}` lists for selects |
| GET | `/sections?ownerType=Product\|Page\|Solution&owner=<id>` | `{ items }` ordered |
| POST | `/sections` | `{ ownerType, owner, type, name?, enabled?, data }` — data validated per type |
| PUT | `/sections/:id` | `{ name?, enabled?, data? }` |
| DELETE | `/sections/:id` | |
| POST | `/sections/reorder` | `{ ids:[...] }` in new order |
| POST | `/sections/:id/duplicate` | |
| GET | `/sections/types` | `{ types:[{type,label,description}] }` |
| GET | `/media` | `?q&folder&kind&page&limit` paginated; plus `GET /media/folders` → `{ folders }` |
| POST | `/media/upload` | multipart: `files` (1–20 images, ≤ MAX_UPLOAD_MB each), `folder?`, `alt?` → `{ items }` |
| POST | `/media/video` | `{ url, alt?, folder? }` |
| PUT | `/media/:id` | `{ alt?, folder? }` |
| DELETE | `/media/:id` | deletes files from `server/uploads` too |
| GET | `/leads` | `?q&status&enquiryType&product&from&to&page&limit` |
| GET | `/leads/export.csv` | same filters, CSV download |
| GET | `/leads/:id` | |
| PUT | `/leads/:id` | `{ status?, assignedTo? }` |
| POST | `/leads/:id/notes` | `{ body }` |
| DELETE | `/leads/:id` | |
| GET/POST/PUT/DELETE | `/users`, `/users/:id` | `{ name,email,password,role,active }` |
| GET/POST/PUT/DELETE | `/roles`, `/roles/:id` | `{ key,name,description,permissions[] }`; system roles cannot be deleted; `super_admin` permissions locked |
| GET | `/permissions` | `{ resources:{key:label}, all:[...] }` |
| GET/PUT | `/settings` | site settings singleton |
| GET/PUT | `/navigation` | `{ header:[{label,url,mega:'none'\|'products'\|'solutions',children:[{label,url,description}]}], headerCta:{label,url}, footer:[{title,links:[{label,url}]}] }` |
| GET | `/seo` | `{ items:[{type,_id,name,slug,path,status,seo,issues:[...]}] }` overview of every public entity |
| GET | `/audit` | paginated audit log `?action&resource&page` |

## Website builder — `/api/admin/builder` and `/api/public/page`

See `docs/BUILDER.md` for the full contract (draft, publish, versions, restore, page creation and duplication, and
the page-by-address public endpoint).
