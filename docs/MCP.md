# MAAC0 assistant connector (MCP)

This connector lets an AI assistant such as **Claude Code** or **Claude Desktop** add your team's projects to the
MAAC0 website as products. You ask in plain words, for example *"Add the project at https://taskpilot-demo.vercel.app
to MAAC0"*. The assistant reads the project, shows you what it found, and saves it to MAAC0 as a **hidden** product.
A person then reviews the product in the admin and makes it live.

It uses the Model Context Protocol (MCP), a standard way to give AI assistants tools. The code is in `mcp/`.

> **Safe by design**
> - New products are always **hidden** (draft). Nothing becomes visible to visitors until a person makes it live in the admin.
> - The connector **cannot delete** anything and **cannot make anything live**. It refuses if asked.
> - When it updates an existing product, new page sections go into the page editor as a **draft** for review.
> - It signs in as a normal MAAC0 team member, so the access level you choose for that account limits what it can do.

---

## 1. Create a MAAC0 account for the assistant

Use a separate team member account for the assistant, not your own and **never a Super Admin**.

1. In the MAAC0 admin, go to **Team → Access levels** and add one called **Content editor (assistant)** with only these permissions:
   | Area | Permission |
   |---|---|
   | Products | can change |
   | Categories | can see |
   | Page sections | can change |
   | Pictures & files | can change |
2. Go to **Team → Team members**, add a member such as `assistant@yourcompany.com` with a strong password, and give it
   the **Content editor (assistant)** access level.

The connector only edits products. With **Products: can change**, though, the account could still make products live
if someone signs in with it in a browser, so keep the password private. Don't use a *Product owner* account: those
accounts can only use the product portal.

## 2. Install (once)

You need [Node.js](https://nodejs.org) 20 or newer. In a terminal:

```bash
cd "D:/New folder (2)/onewebsite/mcp"
npm install
```

## 3. Connect your assistant

The connector reads three settings:

| Setting | What to put |
|---|---|
| `MAAC0_EMAIL` | the assistant account's email |
| `MAAC0_PASSWORD` | its password |
| `MAAC0_URL` | *(optional)* the website address. Default: `https://maac0-website.vercel.app`. For a local copy: `http://localhost:5000` |

### Claude Code

Run this once, using your own email and password:

```bash
claude mcp add --scope user maac0 -e MAAC0_EMAIL=assistant@yourcompany.com -e MAAC0_PASSWORD=your-password -- node "D:/New folder (2)/onewebsite/mcp/src/index.js"
```

- `--scope user` makes it available in every folder. Leave it out to add it only for the current project.
- Check it with `claude mcp list`, or type `/mcp` inside Claude Code. `maac0` should show as connected.
- To change the password later: `claude mcp remove maac0 --scope user`, then run the add command again.

### Claude Desktop

Open **Settings → Developer → Edit Config**. This opens `claude_desktop_config.json`, which on Windows is in
`%APPDATA%\Claude\`. Add the `maac0` entry, then fully quit and reopen Claude Desktop:

```json
{
  "mcpServers": {
    "maac0": {
      "command": "node",
      "args": ["D:/New folder (2)/onewebsite/mcp/src/index.js"],
      "env": {
        "MAAC0_URL": "https://maac0-website.vercel.app",
        "MAAC0_EMAIL": "assistant@yourcompany.com",
        "MAAC0_PASSWORD": "your-password"
      }
    }
  }
}
```

If the file already has an `"mcpServers"` section, add only the `"maac0": { ... }` part inside it.

Both tools keep the password in their settings file on your computer. That is one more reason to use a separate,
limited account.

## 4. What to ask

| You type | What happens |
|---|---|
| *Add the project at https://taskpilot-demo.vercel.app to MAAC0* | Reads the website, shows a draft, asks about anything missing, then creates a **hidden** product and gives you the admin link to review it. |
| *Read D:\projects\foo and add it as a product* | Reads the local folder (offline), uploads its logo and screenshot, and creates a hidden product. The product still needs its own website address. |
| *Update TaskPilot from its website* | Reads the website again and updates the existing product. New sections wait as a draft in the page editor. |
| *Only update the tagline and description of TaskPilot from its website* | Updates just those fields. |
| *Change the TaskPilot website link to https://…* | A small edit to one product. |
| *Which products are still hidden?* | Lists the hidden products. |
| *Show me everything about LedgerLite* | Shows the product's fields, page sections and any draft waiting for review. |

Afterwards, open the admin link the assistant gives you. Check the text and pictures, choose a category if none was
set, and switch the product to **Live on the website** when it is ready.

## 5. The tools

| Tool | What it does | Changes anything? |
|---|---|---|
| `maac0_list_products` `{ status?, search? }` | Lists products with their status (live / hidden / archived). `status`: `draft`, `published` or `archived`. | No |
| `maac0_get_product` `{ idOrSlug }` | One product: fields, page sections, and any page draft waiting for review. | No |
| `maac0_list_categories` | Lists the categories, so the assistant can pick one. | No |
| `maac0_read_website` `{ url }` | Reads a product website through the MAAC0 importer. It uses the site's `maac0.json` if there is one, otherwise the page itself. Returns a draft and things to check. | No |
| `maac0_read_project_folder` `{ path }` | Reads a project folder on your computer, offline (details below). Returns a draft in the same format, plus the raw text it found. | No |
| `maac0_import_product` `{ url?, source?, product, images?, sections?, productId?, include?, createAnyway? }` | Saves a draft to MAAC0. Without `productId` it creates a **hidden** product, but first checks that no product with that name or slug exists. With `productId` (an id, slug or name) it updates that product: only the fields in `include.fields`, and sections go to the page editor's draft. | Yes: creates a hidden product or updates one |
| `maac0_update_product_fields` `{ idOrSlug, fields }` | Small edits: name, slug, tagline, description, websiteUrl, demoUrl, maturity, tags, category, cta, seo, logo and coverImage. It **refuses** to change `status`. If the product is already live, the edit shows on the website immediately. | Yes: edits a product |

There is no tool that deletes something or makes it live.

### Reading a local folder

The connector looks at these files:

- `maac0.json` in the folder itself, or in `public/`, `static/`, `.well-known/` or `dist/`
- `package.json`: name, description, homepage and keywords
- the `README`
- `index.html`, or the one in `public/`, `dist/`, `src/`, `build/` or `out/`
- picture files whose names suggest a logo, a cover or a screenshot

Without a `maac0.json`, it recognises the *Features*, *How it works* and *FAQ* parts of a typical landing page.

What it never does:

- reads outside the folder you gave it (links that point elsewhere are skipped)
- opens `node_modules`, `.git` or other hidden or tool folders
- opens or lists `.env` files, keys, certificates, or anything named like a secret, password or token
- reads more than 256 KB of any file, or looks at more than 4,000 files and folders

Pictures from the folder are uploaded to the MAAC0 media library only when the product is saved. Only pictures inside
a folder read in the same session can be uploaded, and only real PNG, JPG, WebP, GIF, AVIF or SVG files up to 8 MB.

### Product file (`maac0.json`)

A project can describe itself in a `maac0.json` file at the root of its website or folder. It holds the name,
tagline, description, logo, cover picture, category, stage, tags, links, buttons, SEO text, features, steps, FAQ and a
closing banner. When the file exists, the importer prefers it to guessing from the page. The format is described in
[PRODUCT-MANIFEST.md](PRODUCT-MANIFEST.md). For an example, see `maac0.json` in the TaskPilot demo project.

## 6. When something goes wrong

The assistant passes on the connector's messages in plain words. The most common ones:

| Message | What to do |
|---|---|
| *Can't sign in to MAAC0 — check MAAC0_EMAIL / MAAC0_PASSWORD* | Fix the email or password in the assistant's settings (step 3), then restart the assistant. After 5 wrong tries the account is locked for 15 minutes. |
| *The MAAC0 account … is not allowed to do this (it needs the "media:write" permission)* | Add that permission to the assistant's access level (step 1). |
| *The MAAC0 website said: Please check the highlighted fields — tagline: Please keep this under 300 characters.* | Some text is too long or not valid. The assistant can usually shorten it and try again. |
| *MAAC0 needs the product's own website address* | Give the assistant the product's live address (https://…). |
| *a product like this already exists* | Ask the assistant to update the existing product instead, or to create a separate one anyway. |
| *refused the request as a security precaution (Origin not allowed)* | `MAAC0_URL` must be exactly the website's address, and that address must be in the server's `ALLOWED_ORIGINS` / `CLIENT_URL`. |
| *does not have the import feature yet* | The website is older than this connector. Deploy the latest MAAC0 website. |

## 7. Remote connection for product teams

Product teams don't install anything from this folder. They connect their own **Claude Code** straight to the MAAC0
website, and it works on **one product only**.

1. A Super Admin creates a project in **Products → Projects** and adds the developer's name and email. The developer gets
   an email to choose a password. (We never send keys by email.)
2. The developer signs in, opens their product and presses **Connect with Claude → Create my key**. The page shows, once,
   a command like this, with a **Copy** button:

   ```bash
   claude mcp add --transport http maac0 https://<your-maac0-site>/api/mcp --header "Authorization: Bearer maac0_…"
   ```

3. They open a terminal **in their project folder**, paste the command, start `claude`, and say
   *"Fill in my MAAC0 project from this code"*.
4. Claude reads the project (README, package.json, config, content, brand, pricing and FAQ files, docs), writes the
   form, shows it to the developer and saves a **draft** only after they say OK. The developer checks it on the
   product page (**Load what Claude saved**) and sends it for review. The MAAC0 team approves it as usual.

The tools are `maac0_project_info`, `maac0_save_draft`, `maac0_upload_picture` and `maac0_send_for_review`.

**What Claude is told** (from `maac0_project_info`, see `GUIDANCE` in `server/src/routes/mcp.js`):

- Write a **complete, long, persuasive** product page and fill every part the code honestly supports: the problem and
  how the product solves it, who it is for, features (about 6 to 9), closer looks at the main features (3 to 5), results
  for the customer, what makes it different (3 to 5 points), a comparison table, how it works, technical details &
  security, works with, video, and 8 to 12 questions.
- Dig into the code for real facts: integrations and services in package.json, SDKs and config; security practices
  (sign-in, roles, encryption, rate limits, validation, audit logs); the tech it runs on; real use cases from the README,
  docs, routes and screens.
- **Never invent** numbers, customer quotes, prices or claims about competitors. Compare with "the old way" or a generic
  alternative. Leave a part empty rather than make it up, and tell the developer which parts are empty and why.
  `maac0_project_info` and `maac0_save_draft` both return `emptyParts`.
- Never send secrets or environment values.

**Updates.** When the product was approved before or is live, `maac0_project_info` returns `isUpdate: true` and extra
guidance: start from `currentForm` (what is on the website now), change only what the code shows has changed, keep
wording a person edited, and send `changeNote` with `maac0_send_for_review`: a short summary of what changed (up to 1000
characters). The reviewer sees it at the top of the review and in the email, and the labels read **Update in progress** /
**Update waiting for review**.

**The key**: it starts with `maac0_`, works for one person and one product, and is stored only as a fingerprint (hash).
It stops working when the developer presses **Turn off** or makes a new key, when an admin uses **Turn off Claude** or
**Remove developer** in Projects, or when the person is switched off or loses the product. If Claude says the key does
not work, make a new key and run the new command (Claude Code replaces the old `maac0` entry; if it says the name
exists, run `claude mcp remove maac0` first).

Technical details: `server/API.md` → "Remote MCP". The endpoint is `POST /api/mcp` (Streamable HTTP, stateless).

## 8. For developers

- Code: `mcp/src/index.js` (MCP server, stdio), `tools.js` (tools), `client.js` (sign-in, CSRF headers, errors),
  `folder.js` (local folder reader), `images.js` (local picture checks). It is plain ESM with no build step, and its
  only dependencies are `@modelcontextprotocol/sdk` and `zod`.
- API used: `POST /api/auth/login`, and under `/api/admin`: `products` (list, get, `PUT`), `categories`,
  `builder/Product/:id` (sections and draft), `sections`, `media/upload`, `import/read` and `import/apply`. See
  `server/API.md`.
- Sign-in happens on the first tool call. The session cookie is kept in memory only, and the connector signs in again
  once if the session has expired. Every non-GET request sends `X-Requested-With: fetch` and `Origin: <MAAC0_URL>`.
  The password and cookie never appear in tool results or logs.
- `import/apply` only accepts picture web links and downloads them itself. So pictures from a local folder are first
  uploaded with `media/upload`, then set on the product with `PUT /api/admin/products/:id` right after the import.
- Tests: `cd mcp && npm test`. They run every tool against a fake API (`mcp/test/fake-api.mjs`), read the TaskPilot
  demo folder, and spawn the server to check the stdio handshake. They never contact the real website.
