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
  - `style: { tone: default|muted|mint|dark|accent, align: left|center, spacing: compact|normal|spacious, anchor: 'id-for-#links',
    buttonSize: small|medium|large, imageSize: 25–100 (integer %), imageCorners: square|rounded|round,
    textSize: small|normal|large, contentWidth: narrow|normal|wide|full }` — all optional; an unset option keeps the
    default look (no class is added). Rendered centrally by `Frame` (`client/src/site/sections/shared.jsx` → `lookOf`)
    as classes on the section wrapper (`sec-btn-*`, `sec-imgsize` + CSS variable `--sec-img`, `sec-corners-*`,
    `sec-text-*`, `sec-w-*`; CSS in `client/src/index.css` → "Section look options"):
    - `buttonSize`: every `.btn` inside the section.
    - `imageSize` / `imageCorners`: the section's main picture or media, marked with class `sec-media` in the section
      component (hero standard/home, textImage, image, video, interactiveDemo, showcase). `imageSize` is the width
      within its slot, centred, applied from 640px up (full width on small phones). `imageCorners` also rounds gallery
      thumbnails. A new section type with a main picture should put `sec-media` on the picture's wrapper.
    - `textSize`: scales headings and text (CSS `zoom` 0.9 / 1.13 on the outermost text elements); `normal` = default.
    - `contentWidth`: `narrow` 780px, `normal` 1120px, `wide` = default page width, `full` = edge to edge of the screen.
    The server stores `imageSize` as a number (text like `"75"` is converted); other values are rejected with 400.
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
- `{ type: 'mb-edit', i, path: [..keys into section.data], value, done: boolean }` inline text edited. Also used by
  the picture resize handle with `path: ['style', 'imageSize'], value: <25–100, number>, done: true` (the editor only
  accepts style paths it knows — see `STYLE_EDITABLE` in VisualEditor.jsx — and keeps the number; no remount).
- `{ type: 'mb-move', from, to }` a section was dragged by its "Drag" handle and dropped elsewhere (`to` = its new
  index after the move, like the outline's drag-to-reorder).
- `{ type: 'mb-image', i, path: [...] }` an image was clicked (editor opens the media picker, then sets data at path).

Editor → preview:
- `{ type: 'mb-draft', ownerType, owner, sections, fields, remount?: i }` full current state (after every change;
  `remount: i` asks the preview to re-render section i from scratch after an inline edit finished).
- `{ type: 'mb-select', i }` highlight + scroll to section i.

Preview rendering rules:
- Render with the **real** site components: `ownerType === 'Page'` → the page layout (sections only, with
  `fields.title` etc.); `Product` → the product detail page layout using the live product data
  (`/api/public/products/:slug?preview=1`) but the draft `sections`; `Solution` / `Category` likewise.
- Wrap each section in `<div data-mb="i" class="mb-blk">`, show a toolbar (Section N · ⠿ Drag · Move up · Move down ·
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

## Product themes (a look per product page)

- `Product.theme` (Mixed, optional) stores **only overrides** of the website theme (Settings `theme`):
  `{ light?: {colourKey: hex}, dark?: {…}, fontFamily?, headingFont?, fontSize?, headingWeight?, radius?, buttonRadius?, shadow? }`.
  No `defaultMode` (site-wide). Unset = the page follows the website theme, including later changes to it.
- `PUT /api/admin/products/:id/theme` `{ theme: {...} | null }` (permission `products:write`, audited). Validated by
  `productThemeSchema` (same rules as the site theme; unknown colour keys → 400). Empty colour sets are dropped;
  `{}`/`null` clears it → `{ theme: null }`. The product form's normal `PUT /api/admin/products/:id` never changes it
  (`productSchema` strips `theme`). `GET /api/public/products/:slug` returns it as `product.theme`.
- Client: `client/src/site/theme.js` → `mergeThemeOverrides(siteTheme, overrides)`, `themeOverrides(theme, siteTheme)`.
  `ProductView` calls `usePageTheme(product.theme)` (`site/context.jsx`): the site stylesheet is rebuilt from website
  theme + overrides in a layout effect while the page is mounted and restored on unmount. The `.dark` block carries
  the dark overrides, so the dark-mode toggle keeps working. The visual editor preview renders `ProductView`, so it
  shows the product's saved look too.
- Admin: `/admin/theme?product=<id>` ("Change the look of:" selector at the top of the Theme builder / Colours & fonts). Starts from website theme +
  overrides, marks values "Changed for this product", ↺ / "Use the website’s look" per value and "Use the website’s look again"
  for all; saves `themeOverrides(...)`; preview iframe = `/products/<slug>?preview=1&themePreview=1`.
- Drag to move: pressing the toolbar's "⠿ Drag" (`data-act="drag"`) and moving the pointer shows a blue drop line
  between sections (the page scrolls near the top/bottom edge; Escape cancels); dropping sends `mb-move`.
  Move up / Move down stay for keyboard users.
- Drag to resize: when a section is selected and has a `.sec-media` element (and the preview is at least 640px
  wide), a round handle sits on its bottom-right corner. Dragging changes `--sec-img` live in 5 % steps (25–100 %),
  shows "Picture size: N %", and on release sends `mb-edit` with path `['style','imageSize']`.
