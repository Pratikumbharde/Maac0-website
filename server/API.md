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
| GET | `/password-link?token=` | Checks an invitation / "forgot password" link without using it → `{ purpose:'invite'\|'reset', name, email, products:[names], expiresAt }`; 410 when expired, used or unknown |
| POST | `/set-password` | `{ token, password }` (≥ 10 chars). Uses the link (single use, deleted atomically), sets the password, accepts a pending invitation, **ends every other session** and other open links, signs in → `{ user, permissions }`; 410 if the link is invalid. Rate limited |
| POST | `/forgot-password` | `{ email }` → always `200 { ok, message }` (never reveals whether the account exists). Emails a 1-hour link to active accounts. Rate limited (5/hour per IP) |

`/me` and `/login` also return `user.home` (`/admin/my-products` for product owners, else `/admin`) and, for product owners, `user.products` (ids).
Links in emails are `<CLIENT_URL or the request origin>/account/set-password?token=…`. Only a SHA-256 hash of each token is stored (`AuthToken`, TTL-indexed): invitations last 7 days, reset links 1 hour.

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
| GET/POST/PUT/DELETE | `/users`, `/users/:id` | `{ name,email,password,role,active,products? }` (`products`: required for the `product_owner` role, ignored otherwise). Users have `invitePending`, `invitedAt` |
| POST | `/users/invite` | `{ name, email, role, products? }` → creates the person as invited (cannot sign in yet) and emails a 7-day set-password link → `201 { user, emailSent, reason? ('not_configured'\|'failed'), link? }` — `link` is only returned when the email was not sent, so the admin can pass it on |
| POST | `/users/:id/resend-invite` | new link (the old one stops working), same answer as invite |
| POST | `/users/:id/cancel-invite` | removes a person who has not accepted yet, and their link |
| GET/POST/PUT/DELETE | `/roles`, `/roles/:id` | `{ key,name,description,permissions[] }`; system roles cannot be deleted; `super_admin` permissions locked |
| GET | `/permissions` | `{ resources:{key:label}, all:[...] }` |
| GET/PUT | `/settings` | site settings singleton |
| GET/PUT | `/navigation` | `{ header:[{label,url,mega:'none'\|'products'\|'solutions',children:[{label,url,description}]}], headerCta:{label,url}, footer:[{title,links:[{label,url}]}] }` |
| GET | `/seo` | `{ items:[{type,_id,name,slug,path,status,seo,issues:[...]}] }` overview of every public entity |
| GET | `/audit` | paginated audit log `?action&resource&page` |

## Website builder — `/api/admin/builder` and `/api/public/page`

See `docs/BUILDER.md` for the full contract (draft, publish, versions, restore, page creation and duplication, and
the page-by-address public endpoint).

## Import a product from its website — `/api/admin/import`

Both need `products:write`; storing pictures also needs `media:write` (403 otherwise). Rate-limited (40 per 10 minutes).
Format of the product file and what is read from plain pages: `docs/PRODUCT-MANIFEST.md`.

| Method | Path | Notes |
|---|---|---|
| POST | `/import/read` | `{ url }` → reads only, saves nothing. → `{ source: 'manifest'\|'page', url, finalUrl, product: { name, slug, tagline, description, websiteUrl, demoUrl, maturity, tags, category (slug/name or null), cta:{primary,secondary}, seo:{title,description} }, images: { logo, coverImage } (absolute links or null), sections: [{ type, name, data }] (valid section data), warnings: [plain text] }`. 400 with a plain `message` for blocked links (non-http(s), private/loopback/link-local/metadata addresses, user:password, non-standard ports), time-outs (10 s), pages over 2 MB and HTTP errors. A link without `https://` is read as https. |
| POST | `/import/apply` | `{ url, product, images, sections, source?, productId?, include?: { fields?: [...], images?: bool, sections?: bool } }`. `source` (`manifest`\|`page`, default `page`) is stored as `product.source.method`. **Without `productId`**: creates a product, always `status: 'draft'`, unique slug, category resolved by id/slug/name (never created; warning if not found), pictures downloaded (≤ 8 MB, image types only) and stored like uploads (+ Media entries in folder `products`), sections created and published → 201. **With `productId`**: only `include.fields` are changed (default: all of `name, slug, tagline, description, websiteUrl, demoUrl, maturity, tags, category, cta, seo`; empty values never wipe existing ones; `cta`/`seo` merged), pictures only if `include.images`, sections written to the builder draft (sections with the same type and name are replaced, others appended); status never changes → 200. Both set `product.source = { url, importedAt, method }` and write an `import` audit entry. → `{ productId, slug, created, sectionsAs: 'published'\|'draft', warnings }`. Invalid data → 400 with `errors` at `product.<field>` / `sections.<i>.data.<field>`. A picture that can't be copied is a warning, not an error. |

## Product owner portal and review — `/api/admin/portal`, `/api/admin/reviews`

Access level **Product owner** (`product_owner`, built in, cannot be edited): the user has `products: [ids]`. The server lets
these users call **only** `/api/admin/portal/*`, `GET /api/admin/media` and `/media/folders` (their own uploads only) and
`POST /api/admin/media/upload` (stored in folder `product-teams`); everything else is 403, whatever the role's ticks say.

The form (`data`) uses the product manifest shape (`docs/PRODUCT-MANIFEST.md`, plain-list form, plus `screenshots`):
`{ name, tagline, description, websiteUrl, demoUrl, logo, coverImage, screenshots:[{image,caption}], features:[{icon,title,description}], steps:[{title,description}], faq:[{question,answer}], banner:{heading,body}, cta:{primary:{label,url},secondary:{label,url}}, tags:[], maturity }`.
It is stored on the product as `submission: { data, status: 'draft'|'submitted'|'changes_requested'|'approved', note, changeNote, updatedAt, submittedAt, reviewedAt, approvedAt, by, reviewedBy }` (`select: false`: never returned by the product endpoints).
A form is an **update** when the product had an approved form before (`approvedAt`) or is live: `submission.label` is then "Update in progress" / "Update waiting for review" / "Changes requested for the update", and `submission.isUpdate` is true.
Schema and mapping: `server/src/lib/productForm.js`.

| Method | Path | Notes |
|---|---|---|
| GET | `/portal/products` | the owner's products → `{ items:[{ _id,name,slug,logo,tagline,status,maturity, submission:{ status ('not_started'…), label, note, updatedAt, submittedAt, reviewedAt } }] }` |
| GET | `/portal/products/:id` | `{ product, form, submission }`. `form` = the saved draft, or (none yet / approved) pre-filled from the product and its first featuresGrid / workflow / faq / gallery / cta sections. 403 for a product not linked to the user |
| PUT | `/portal/products/:id` | `{ data }` Save draft (empty list rows dropped; the live product is untouched). 409 while waiting for review |
| POST | `/portal/products/:id/submit` | `{ data, changeNote? }` (≤ 1000 chars, "what changed") → status `submitted`; needs name, tagline and complete list rows (400 with `errors` at e.g. `faq.0.answer`). Emails Settings → `leadNotifyEmails` (+ `LEAD_NOTIFY_TO`), or the Super Admins when empty |
| POST | `/portal/products/:id/withdraw` | take it back from review (status `draft`) so it can be edited |
| GET | `/reviews` | `products:read` → `{ count, items:[{ _id,name,slug,logo,status,submittedAt,by:{name,email} }] }` (status `submitted`) |
| GET | `/reviews/:id` | `products:read` → `{ product, current (form shape, from the live product), submitted, submission (+ changeNote, isUpdate), hasPageDraft, undo: { available, approvedAt?, by? } }` |
| POST | `/reviews/:id/approve` | `products:write`, `{ mode: 'live'\|'draft' }`. Sets name, tagline, description, websiteUrl, demoUrl, logo, coverImage, tags, maturity, cta (never status/slug/category). Sections: features → first `featuresGrid` (items), steps → `workflow`, faq → `faq`, screenshots → `gallery`, banner + cta → `cta`; the first section of each type is updated (heading/intro/style kept), otherwise one is inserted in the order hero, featuresGrid, gallery, workflow, faq, cta; empty lists leave the page alone. `live`: sections replaced like a publish, with versions before/after (and an existing builder draft gets the same changes). `draft`: written to the BuilderDraft → open `editUrl`. Emails the submitter → `{ ok, mode, changes:[{type,action}], emailSent, editUrl }` |
| POST | `/reviews/:id/request-changes` | `products:write`, `{ note }` → status `changes_requested`, emails the submitter |
| POST | `/reviews/:id/undo-approval` | `products:write`. Goes back to the restore point saved just before the last approval (a ContentVersion with `snapshot.beforeApproval`): the product's form fields, its live sections, the page-editor draft (or none) and the product team's own price plans / testimonials. A version of the current state is saved first (so it can be reversed from Versions), the restore point is marked used (`snapshot.undoneAt`), audit `undo_approval`. 409 when there is nothing to undo |

**Form parts → sections** (`server/src/lib/productForm.js`, `SLOTS`, in page order): problem → `textImage` (`style.anchor` `the-problem`; problem = intro, solution = body), audiences → `cards` (`who-its-for`), features → first `featuresGrid`, deepDives → `textImage` each (`deep-dive-1`…, image sides alternate when added), benefits → first `benefits`, differentiators → `cards` (`what-makes-it-different`, heading "Why <name>"), comparison → `table` (`comparison`), steps → first `workflow`, stats → first `stats`, screenshots → first `gallery`, integrations → `logos` when every tool has a logo, else `cards` (`works-with`), specs → first `specs`, pricing → `PricingPlan` records (`fromProductTeam: true`, published) + a `pricing` section, testimonials → `Testimonial` records (`fromProductTeam: true`, approved) + a `testimonials` section, video → first `video`, faq → first `faq`, banner + cta → first `cta`. Marked parts are found by their anchor so the admin's own sections of the same type are never touched; updated sections keep heading/intro/style; a second approval updates in place (deep dives beyond the number sent are removed); sections the admin added are never removed. Empty parts leave the page alone; pricing/testimonials replace only the `fromProductTeam` records.

Audit actions: `invite`, `resend_invite`, `cancel_invite`, `set_password`, `forgot_password`, `save_draft`, `submit_for_review`, `withdraw_from_review`, `approve_submission`, `request_changes`, `undo_approval`.

## Projects and "Connect with Claude" — `/api/admin/projects`, `/api/admin/portal/products/:id/claude`

A project = one product + its developer (a **Product owner**), stored in `Project { product (unique), developer, createdBy, startedAt, connectedAt, lastUsedAt }`.
Code: `server/src/routes/admin/projects.js`, `server/src/lib/projects.js`, model `server/src/models/projects.js`.

Status (worked out on every read, first match wins): `no_developer` (none, or they lost the product) → the product's form
status when it was touched after `startedAt` (`approved`, `changes_requested`, `submitted`, `draft`) → `connected` (`connectedAt`
set by the first `/api/mcp` call) → `signed_in` (invitation accepted) → `invited`. Labels: No developer, Invited, Signed in,
Connected to Claude, Draft saved, Waiting for review, Changes requested, Approved. `lastUsedAt` = latest of Claude use, sign-in and form saves.

| Method | Path | Notes |
|---|---|---|
| GET | `/projects` | `users:read` → `{ items:[{ _id, product:{_id,name,slug,status,logo,category}, developer:{_id,name,email,invitePending,active}\|null, status, statusLabel, step, steps, claude:{on,prefix,lastUsedAt}, connectedAt, claudeLastUsedAt, lastUsedAt, submission, startedAt }] }` |
| POST | `/projects` | `users:write` + `products:write`. `{ name, category?, product? (existing id; empty = new hidden product), developerName, developerEmail }`. New email → invited as Product owner (same invite as `/users/invite`; the email explains "Connect with Claude", never contains a key). Existing Product owner → the product is added to them (new invite link if still pending, otherwise a "you've been added" email). An email used by another access level → 409 `errors[developerEmail]`; a product whose project already has a developer → 409. → 201 `{ project, emailSent, reason, link? }` (`link` only when the email was not sent) |
| POST | `/projects/:id/resend-invite` | new set-password link (400 once they signed in) |
| POST | `/projects/:id/turn-off-claude` | revokes every key for the product → `{ ok, turnedOff, project }` |
| POST | `/projects/:id/remove-developer` | unlinks the product from the developer, revokes their keys, clears the Claude dates; a pending invitee left with no products is removed |
| GET | `/portal/products/:id/claude` | product owner, own product → `{ on, key:{prefix,createdAt,lastUsedAt}\|null, mcpUrl, command (with "<your key>") }` |
| POST | `/portal/products/:id/claude` | makes a key (any older key for this person + product is revoked) → 201 `{ on, key, secret (shown once), mcpUrl, command }` |
| DELETE | `/portal/products/:id/claude` | turns their key off |

Keys: `maac0_<43 random base64url chars>`, stored as `ClaudeKey { keyHash (SHA-256), prefix (first 12 chars), user, product, createdBy, lastUsedAt, revokedAt }`.
A key works only while: not revoked, the user exists, is active, has accepted the invite, is a Product owner and still has the product, and the product exists.
`mcpUrl` = `CLIENT_URL` (or the request origin, like invite links) + `/api/mcp`.
Command: `claude mcp add --transport http maac0 <mcpUrl> --header "Authorization: Bearer <key>"`.

Audit actions: `create` (resource `projects`), `turn_off_claude`, `remove_developer`, `create_claude_key`; tool calls write `save_draft`, `submit_for_review` and `upload` with "via Claude" in the summary.

## Remote MCP — `POST /api/mcp`

Streamable HTTP, **stateless** (a fresh MCP server per request, JSON responses, no session id; works on serverless).
`GET`/`DELETE` → 405. Auth: `Authorization: Bearer maac0_…` only (cookies ignored; no CSRF/`X-Requested-With` check). Wrong,
missing, revoked or no-longer-valid key → 401 JSON-RPC error with a plain message and `WWW-Authenticate: Bearer`. Rate limit 120
requests/minute per IP. Body limit 8 MB. Clients must send `Accept: application/json, text/event-stream`. Every request records
`lastUsedAt` on the key and the project (and `connectedAt` the first time).

Tools (all on the key's ONE product; there is no product argument):

| Tool | Input | Does |
|---|---|---|
| `maac0_project_info` | — | product name, website status, stage, review status (+ note), `canSaveDraft`, what MAAC0 needs, `guidance` (read the code; real customer copy; NEVER placeholder numbers/testimonials/prices; NEVER secrets/env values; show the developer and get their OK before saving; write a complete long page; never invent numbers/quotes/prices/competitor claims; leave parts empty and say why; for an update: start from currentForm, change only what changed, send a changeNote), `isUpdate`, `emptyParts`, `currentForm`, `portalLink` |
| `maac0_save_draft` | `{ form }` (portal form shape, validated by `productFormSchema`) | same as **Save draft**; refused while waiting for review |
| `maac0_upload_picture` | `{ filename, base64, alt? }` | png/jpg/webp/gif/avif/svg up to 5 MB, decoded and stored like a normal upload (folder `product-teams`, `uploadedBy` = the developer) → `{ url, width, height }` |
| `maac0_send_for_review` | `{ form?, changeNote? }` (omit `form` to send the saved draft; `changeNote` ≤ 1000 chars) | same as **Send for review** (checks required fields, emails reviewers) |

Tool errors come back as `isError: true` results with plain text (e.g. "Some fields need fixing … - tagline: …").
