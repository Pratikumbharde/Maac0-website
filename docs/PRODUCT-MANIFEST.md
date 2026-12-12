# The product file (`maac0.json`)

Every product has its own website. If you put one small file called **`maac0.json`** on that website,
the MAAC0 admin can fill in the whole product from it: name, texts, logo, main picture, features,
steps, questions and the closing banner. Admins do this with **Products → Import from a website**
(and later **Update from website** on the product).

Without the file, MAAC0 still reads the web page itself, but it has to guess. With the file, it knows.

## Where to put it

Put `maac0.json` next to your home page, so it opens at `https://your-product.com/maac0.json`.

MAAC0 looks for it in this order:

1. a link in the `<head>` of the page you paste: `<link rel="maac0-manifest" href="maac0.json">` (use this if the file lives somewhere else);
2. next to the page you paste (for `https://site.com/product/` that is `https://site.com/product/maac0.json`);
3. at the root of the website: `https://site.com/maac0.json`.

Rules:

- The file must be **JSON** (check it with any JSON checker) and smaller than **256 KB**.
- Pictures must be **PNG, JPG, WebP, GIF, AVIF or SVG**, at most **8 MB** each.
- The website must be public (MAAC0 cannot read websites behind a login or on a private network).

## What to write in it

Only `name` is required. Leave out anything you don't have.

| Field | What it is | Example |
|---|---|---|
| `name` | Product name (required, up to 120 characters) | `"TaskPilot"` |
| `slug` | Last part of the product's link on MAAC0: small letters, numbers and dashes | `"taskpilot"` |
| `tagline` | One sentence that says what the product does (up to 300 characters) | `"Plan projects, assign tasks…"` |
| `description` | Full description. You can use `**bold**` and lines starting with `- ` for a list | |
| `logo` | Square logo. A link, or a path on your website such as `images/logo.png` | `"images/taskpilot-logo.png"` |
| `coverImage` | Main picture, wide (for example 1440 × 900), ideally a screenshot | `"images/taskpilot-cover.webp"` |
| `category` | Name or web address of an **existing** MAAC0 category. MAAC0 never creates categories | `"Productivity & Projects"` |
| `maturity` | Product stage: `live`, `beta`, `coming_soon` or `internal` | `"beta"` |
| `tags` | Keywords (up to 30) | `["tasks", "projects"]` |
| `websiteUrl` | Link to the product (app or website). Default: the website you import from | |
| `demoUrl` | Link to a demo | |
| `cta.primary`, `cta.secondary` | The two buttons at the top of the product page: `{ "label": "…", "url": "…" }` | |
| `seo.title`, `seo.description` | Title and description shown in Google (up to 120 and 320 characters) | |
| `features` | Feature cards: `{ "eyebrow", "heading", "intro", "items": [ { "icon", "title", "description" } ] }` (or just the list of items) | |
| `steps` | "How it works" steps: `{ "eyebrow", "heading", "intro", "items": [ { "title", "description" } ] }` (or just the list) | |
| `faq` | Questions & answers: `{ "eyebrow", "heading", "items": [ { "question", "answer" } ] }` (or just the list) | |
| `banner` | Closing "call to action" banner: `{ "heading", "body" }`. Its buttons are the `cta` buttons unless you give `primary` / `secondary` | |

About links:

- **Pictures** written as a path (`images/logo.png`) are read from your website, relative to where `maac0.json` is.
- **Button links** that start with `/` are pages on the **MAAC0 website**, for example
  `/contact?type=demo&product=taskpilot` opens the MAAC0 contact form with your product chosen.
  Links to other websites must start with `https://`.
- `icon` is a short symbol or emoji (1–4 characters), for example `"▦"` or `"⏱"`.

What MAAC0 makes from it:

| In the file | On the product page (page editor) |
|---|---|
| `features` | **Feature cards** section, named "Features (from website)" |
| `steps` | **Steps** section, named "Steps (from website)" |
| `faq` | **Questions & answers** section, named "Questions (from website)" |
| `banner` | **Call to action banner** section, named "Closing banner (from website)" |

When the product is updated from the website again, sections with these names are replaced, not added twice.
Sections you made yourself are kept.

## Full example (TaskPilot)

This is the real file of the TaskPilot demo product (https://taskpilot-demo.vercel.app/maac0.json).

```json
{
  "manifestVersion": 1,
  "name": "TaskPilot",
  "slug": "taskpilot",
  "tagline": "Plan projects, assign tasks and see progress at a glance.",
  "description": "TaskPilot keeps projects, tasks and deadlines in one simple board, so everyone knows what to do next and nothing slips.\n\n- Boards, lists and calendar views\n- Assign, comment and attach files\n- Progress reports in one click",
  "logo": "images/taskpilot-logo.png",
  "coverImage": "images/taskpilot-cover.webp",
  "category": "Productivity & Projects",
  "maturity": "beta",
  "tags": ["project management", "tasks", "team collaboration"],
  "websiteUrl": "https://taskpilot-demo.vercel.app",
  "demoUrl": "",
  "cta": {
    "primary": { "label": "Request a demo", "url": "/contact?type=demo&product=taskpilot" },
    "secondary": { "label": "Visit website", "url": "https://taskpilot-demo.vercel.app" }
  },
  "seo": {
    "title": "TaskPilot — project and task management",
    "description": "Plan projects, assign tasks and see progress at a glance. Boards, lists, calendar view, comments and one-click progress reports for small teams."
  },
  "features": {
    "eyebrow": "Features",
    "heading": "Everything a small team needs to deliver on time",
    "items": [
      { "icon": "▦", "title": "Boards & lists", "description": "Drag tasks between stages, or switch to a list or calendar view whenever you like." },
      { "icon": "◎", "title": "Clear ownership", "description": "Every task has one owner, a due date and a priority, so nobody wonders who's on it." },
      { "icon": "✎", "title": "Comments & files", "description": "Discuss work where it happens and keep files attached to the task they belong to." },
      { "icon": "⏱", "title": "Deadlines & reminders", "description": "Gentle reminders before things are due, and a weekly summary of what's coming up." },
      { "icon": "▤", "title": "Progress reports", "description": "See what's done, what's late and who's overloaded, then share a report in one click." },
      { "icon": "⇄", "title": "Works with MAAC0", "description": "Uses the same MAAC0 account and design as the other products in the ecosystem." }
    ]
  },
  "steps": {
    "eyebrow": "How it works",
    "heading": "Up and running in three steps",
    "items": [
      { "title": "Create a project", "description": "Name it, invite your team and pick a template: website, launch, or blank." },
      { "title": "Add and assign tasks", "description": "Break the work down, set owners and due dates, and drag tasks as they move." },
      { "title": "Track and report", "description": "Watch progress on the board and send a summary to stakeholders each week." }
    ]
  },
  "faq": {
    "eyebrow": "FAQ",
    "heading": "Questions",
    "items": [
      { "question": "Is TaskPilot a real product?", "answer": "No. TaskPilot is a demo product website used to test how products are presented and how enquiries flow in the MAAC0 ecosystem." },
      { "question": "What happens when I request a demo?", "answer": "You're taken to the MAAC0 contact form with TaskPilot pre-selected. Your enquiry goes straight to the MAAC0 team." },
      { "question": "Does it work on mobile?", "answer": "Yes. This page works on phones, tablets and desktops." }
    ]
  },
  "banner": {
    "heading": "See TaskPilot with your own projects",
    "body": "Book a short walkthrough with the MAAC0 team."
  }
}
```

And in the `<head>` of `index.html`:

```html
<link rel="maac0-manifest" href="maac0.json" />
```

## Without the file

MAAC0 then reads the page itself and only takes what it is sure about:

- **name** from the page title (the part before "—" or "|"), **short description** from the page's description,
  **full description** from the first paragraph under the main heading;
- **logo** from the largest app icon (`apple-touch-icon`), **main picture** from the sharing picture (`og:image`);
- **feature cards** from an area whose name or heading mentions "feature" (each small heading with its paragraph);
- **steps** from a numbered list in a "how it works" / "steps" area;
- **questions** from `<details><summary>` blocks (or `dt`/`dd`, or headings ending with "?");
- **buttons** from links whose text mentions a demo, signing up or contact.

Anything it can't find is listed as "Please check" in the admin, so the team knows what to add by hand.
The category and product stage are never guessed from a page.

## For developers

API: `POST /api/admin/import/read` and `POST /api/admin/import/apply` — see `server/API.md`.
Code: `server/src/lib/productImport.js` (reading and mapping), `server/src/lib/safeFetch.js` (safe fetching),
`server/src/routes/admin/import.js` (routes), `client/src/admin/ImportProduct.jsx` (admin screens).
