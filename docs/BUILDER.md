# Website builder — shared contract

Every public page is built from **sections**. Pages (including the home page and directory pages), products,
solutions and categories are all edited in one **visual editor** (admin) that shows a live preview (public site
rendered in an iframe at `/__preview`).

## Data

- `Section` = `{ type, name, enabled, data }`. Valid `type`s and each type's `data` shape:
  `server/src/validators/schemas.js` → `sectionDataSchemas` (+ `builderSchemas`). Gallery metadata (labels,
  descriptions, `group`: content | media | catalog | module) and module list: `server/src/routes/admin/sections.js`
  (`SECTION_TYPE_INFO`, `MODULE_INFO`), served at `GET /api/admin/sections/types` → `{ types, modules }`.
- Every section `data` may also contain:
  - `eyebrow` (small label), `intro` (paragraph under heading)
  - `style: { tone: default|muted|mint|dark|accent, align: left|center, spacing: compact|normal|spacious, anchor: 'id-for-#links' }`
- `hero.data.variant`: `standard` (product-style hero with image), `home` (large home hero with `highlight` line and
  image in the device frame), `simple` (page header: eyebrow + heading + subheading, no image — used on directory pages).
- `Page` = `{ title, path ('/' | '/a' | '/a/b'), parent, system (null | home | products | demos | solutions |
  integrations | pricing | resources | caseStudies | contact), navLabel, summary, image, status, seo }`.
  Built-in (`system`) pages cannot be deleted and their path is fixed.
- Directory pages contain a `module` section: `data.module` ∈ productDirectory, demoCenter, solutionList,
  integrationDirectory, pricingTable, resourceLibrary, caseStudyList, contactForm. It renders the full interactive
  directory (search, filters, pagination / the contact form) **without** its own page header (the page's `hero`
  section is the header).
- `Category` now has `image` and can own sections (shown on `/categories/:slug` below the header, above/instead of
  the default product grid — see site notes).

## Public API

- `GET /api/public/page?path=/about/team[&preview=1]` → `{ page, sections (enabled only), children (published
  sub-pages: title,navLabel,path,summary,image), parent (title,navLabel,path) | null }`. 404 if not found/not
  published (admins with `preview=1` can see drafts).
- `GET /api/public/products?featured=true | ?categoryId=<id> | ?ids=<id>,<id> | ?limit=n` (existing endpoint;
  `ids` and `categoryId` are new) — used by `productGrid`.
- `GET /api/public/categories/:slug` → now also `sections`.
- Other grids use existing endpoints: `/api/public/home` (categories with counts, featured, etc. — read it),
  `/api/public/solutions`, `/api/public/demos`, `/api/public/integrations`, `/api/public/case-studies`,
  `/api/public/resources`; testimonials come from `/api/public/home` (`testimonials`). Read `server/src/routes/public.js`.

## Admin API (`/api/admin/builder`)

| Method | Path | Body / result |
|---|---|---|
| GET | `/:ownerType/:id` | → `{ ownerType, owner, sections, draft: {sections, fields, by, updatedAt} \| null, versions: n }` |
| PUT | `/:ownerType/:id/draft` | `{ sections, fields }` (autosave; light validation) |
| DELETE | `/:ownerType/:id/draft` | discard draft |
| POST | `/:ownerType/:id/publish` | `{ sections, fields, status? ('published' \| 'draft') }` → `{ owner, sections }`; 400 with Zod field errors at paths `sections.<i>.data.<field>` / `fields.<field>`; 409 if path taken |
| GET | `/:ownerType/:id/versions` | → `{ items: [{ _id, note, by, createdAt, sections }] }` |
| POST | `/:ownerType/:id/restore/:vid` | → `{ draft }` (snapshot loaded as draft; nothing goes live) |
| POST | `/pages` | `{ title, path, status?, summary?, sections }` → page (201; 409 if address taken) |
| POST | `/pages/:id/duplicate` | → new draft page (copy of sections) |

`ownerType` ∈ `Page | Product | Solution | Category`. `fields` is only used for `Page` (title, path, navLabel,
summary, image, seo). Page list/settings/delete still use `/api/admin/pages` (CRUD; filter `?parent=`, `?q=`,
sorted by path; delete refuses built-in pages and pages with sub-pages).

## Preview protocol (`window.postMessage`, same origin only — always check `e.origin === location.origin`)

The editor (parent window) loads `<iframe src="/__preview">`. `/__preview` is a route of the public site that
renders inside the normal site layout (header/footer) but does nothing unless `window.parent !== window`.

Preview → editor:
- `{ type: 'mb-ready' }` once mounted (editor then sends the draft).
- `{ type: 'mb-select', i }` a section was clicked.
- `{ type: 'mb-details', i }` "Edit details" pressed on a section bar (editor opens the section form).
- `{ type: 'mb-action', action: 'up' | 'down' | 'dup' | 'del' | 'hide', i }` section bar buttons.
- `{ type: 'mb-add', at }` "+ Add section here" pressed (insert position).
- `{ type: 'mb-edit', i, path: [..keys into section.data], value, done: boolean }` inline text edited.
- `{ type: 'mb-image', i, path: [...] }` an image was clicked (editor opens the media picker, then sets data at path).

Editor → preview:
- `{ type: 'mb-draft', ownerType, owner, sections, fields, remount?: i }` full current state (after every change;
  `remount: i` asks the preview to re-render section i from scratch after an inline edit finished).
- `{ type: 'mb-select', i }` highlight + scroll to section i.

Preview rendering rules:
- Render with the **real** site components: `ownerType === 'Page'` → the page layout (sections only, with
  `fields.title` etc.); `Product` → the product detail page layout using the live product data
  (`/api/public/products/:slug?preview=1`) but the draft `sections`; `Solution` / `Category` likewise.
- Wrap each section in `<div data-mb="i" class="mb-blk">`, show a toolbar (Section N · Move up · Move down ·
  Duplicate · Hide/Show · Remove · Edit details) on hover/selection, and a "+ Add section" button between sections
  (and one at the end, plus an empty-state button when there are no sections).
- Disabled sections (`enabled: false`) are shown dimmed with a "Hidden" badge (not removed), so they can be re-enabled.
- Inline editing: make leaf text elements that exactly display a string from `section.data` `contentEditable`
  (plaintext) and report edits with the data path (approach used in `D:\New folder (2)\zeal\frontend\src\pages\PreviewFrame.jsx`).
  Skip keys: type, url, image, images, icon, variant, style, module, source, category, products, product, demo,
  link (url part), columns, limit, width, overlay, height, size. Enter = finish; Escape = finish.
- Images rendered from `section.data` fields (`image`, `poster`, `items[n].image`, …) get a click handler that sends
  `mb-image` with the path; show an outline + "Click to change image" hint on hover. Empty image fields render a
  placeholder slot ("Click to add an image") in the preview only.
- Links inside the preview must not navigate.
