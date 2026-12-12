# MAAC0 website — guide for the team

This guide explains how the MAAC0 website works and how to change it yourself, without a developer.
It uses one real example all the way through: adding the product **TaskPilot**.

---

## 1. What is this website?

The MAAC0 website is the shop window for all MAAC0 products. Visitors can:

- see all products, grouped in categories,
- open a page for each product,
- watch demos and read articles,
- send an enquiry ("Request a demo", "Talk to sales").

Behind the website there is an **admin area**. That is where you change everything: texts, pictures, products, menus, colours.
You never need to touch code. When you save something in the admin and put it live, the website changes straight away.

| What | Address |
|---|---|
| The website | https://maac0-website.vercel.app |
| The admin area | https://maac0-website.vercel.app/admin |

> **Sign in** with the email and password you were given. Never share your password; ask the owner to add you as a team member instead (see section 12).

---

## 2. Words you will see

| Word | What it means |
|---|---|
| **Hidden (draft)** | Saved, but visitors can't see it yet. Safe to work on. |
| **Live on the website** | Visitors can see it. |
| **Section** | One block of a page, for example a banner, a row of feature cards, or questions & answers. A page is a stack of sections. |
| **Web address** | The last part of a page's link. For TaskPilot it is `taskpilot`, so the page is `/products/taskpilot`. Small letters, numbers and dashes only. |
| **Button** | A clickable button with a text ("Request a demo") and a link (where it goes). |
| **Picture description** | A short sentence describing a picture. It helps blind visitors and Google. |
| **Google & sharing** | The title and short text Google shows in search results, and the picture shown when someone shares the page on WhatsApp or Facebook. |
| **Enquiry** | A message a visitor sent through a form on the website. |

---

## 3. A tour of the admin menu

The menu on the left is grouped. You can change its order: point at a group or a link and click the small **▲ ▼** arrows on the right. **Reset menu order** at the bottom brings back the standard order. (The order is remembered in your own browser.)

| Group | Link | What you do there |
|---|---|---|
| **Website** | Pages | All pages of the website (Home, About, Contact…). Add new pages. |
| | Menus | The top menu and the footer links. |
| | Pictures & files | Every picture you uploaded. |
| | Colours & fonts | The look of the whole website, or of one product. |
| | Settings | Website name, logo, contact details, message bar, Google texts. |
| **Overview** | Dashboard | A summary: website visits, most visited pages, latest enquiries, products changed recently. |
| **Products** | Products | Add and change products. |
| | Projects | Invite a product's developer so their own Claude fills in the product form (see section 12). |
| | Categories | Groups of products, e.g. "Productivity & Projects". |
| | Demos | Videos and guided tours of products. |
| | Pricing | Price plans per product. |
| | Integrations | Other tools that products work with. |
| **Content** | Solutions | Pages per industry (e.g. Retail, Education). |
| | Testimonials | Customer quotes. |
| | Case studies | Customer stories. |
| | Resources & blog | Articles and guides. |
| **Customers & Google** | Enquiries | Every message sent through the website. |
| | Google & sharing | Checks pages for missing Google titles or descriptions, with a "Fix this" link. |
| **Team** | Team members | Who can sign in, and what they may change. |
| | Activity history | Who changed what, and when. |

---

## 4. Example: adding a new product (TaskPilot), step by step

TaskPilot is a demo product. Its own website is https://taskpilot-demo.vercel.app.
We added it to MAAC0 like this. Do the same for any new product.

### Step 1 — Prepare your pictures

| Picture | Best size | TaskPilot example |
|---|---|---|
| Logo | square, 512 × 512 | a blue square with a tick |
| Main picture | wide, 1440 × 900 | a screenshot of the product |
| Category picture | wide, 1600 × 1000 | an illustration of the category |

Tip: a screenshot of the product's own website makes a good main picture.

### Step 2 — Make sure there is a category

1. **Products → Categories → + Add**.
2. **Name**: `Productivity & Projects`.
3. **Description**: `Plan projects, organise tasks and keep teams on schedule.`
4. **Picture**: upload the category picture.
5. **Save**.

Skip this step if a fitting category already exists.

### Step 3 — Add the product

**Products → Products → + Add**, then fill in the **Details** tab:

| Field | TaskPilot example |
|---|---|
| Product name | TaskPilot |
| Web address | `taskpilot` |
| Short description | Plan projects, assign tasks and see progress at a glance. |
| Full description | TaskPilot keeps projects, tasks and deadlines in one simple board… |
| Logo | upload the logo |
| Main picture | upload the screenshot |
| Category | Productivity & Projects |
| Product stage | Early version (beta) |
| Keywords | project management, tasks, team collaboration (press Enter after each) |
| Link to the product (app or website) | https://taskpilot-demo.vercel.app |
| Main button | text `Request a demo`, link `/contact?type=demo&product=taskpilot` |
| Second button | text `Visit website`, link `https://taskpilot-demo.vercel.app` |
| Visible on the website? | **Hidden (draft)** for now |
| Show on the home page | On |

Then the **Google & sharing** tab:

| Field | TaskPilot example |
|---|---|
| Title shown in Google | TaskPilot — project and task management |
| Description shown in Google | Plan projects, assign tasks and see progress at a glance. Boards, lists, calendar view, comments and one-click progress reports for small teams. |

Click **Save**.

> **Links inside the website** start with `/` (for example `/contact`). **Links to other websites** start with `https://`.

### Step 4 — Build the product page

Click **Edit page** at the top of the product. The page editor opens (see section 5 for all its tools).
For TaskPilot we added these sections with **+ Add section**:

1. **Feature cards** — "Everything a small team needs", six cards (Boards & lists, Clear ownership, Comments & files, Deadlines & reminders, Progress reports, Works with MAAC0).
2. **Steps** — "Up and running in three steps" (Create a project → Add and assign tasks → Track and report).
3. **Questions & answers** — three common questions.
4. **Call to action banner** — "See TaskPilot with your own projects", with the buttons Request a demo and Visit website.

Then click **Publish** in the editor.

> The top of a product page (name, short description, buttons, main picture) and a **contact form** at the bottom are added automatically. You don't need to build them.

### Step 5 — Put the product live

Back in **Products → TaskPilot**, set **Visible on the website?** to **Live on the website** and **Save**.
Open the page in a private browser window to check what visitors see: https://maac0-website.vercel.app/products/taskpilot

### Step 6 — Test an enquiry

1. On the product page, scroll down to the form, fill it in and send it.
2. Open **Enquiries** in the admin. Your test enquiry is there, marked TaskPilot.

### Adding a product from its website (the quick way)

If the product already has its own website, MAAC0 can read it and fill in most of the steps above for you.

1. **Products → Products → Import from a website**.
2. Paste the link of the product's website, for example `https://taskpilot-demo.vercel.app`, and click **Read website**.
3. MAAC0 shows what it found:
   - the **name**, **short description** and **product stage** (you can change them here);
   - the **category** — pick one from the list if it isn't chosen already;
   - the **logo** and **main picture** (tick the ones you want to copy into Pictures & files);
   - the **buttons**;
   - the **page sections** it found, such as Feature cards, Steps, Questions & answers and a closing banner (untick any you don't want);
   - a yellow **Please check** box listing what it could not find, for example "No main picture found — add one before putting the product live."
4. Click **Create hidden product**. The product is created **hidden**: visitors cannot see it yet.
5. The product opens with a green message telling you what to check next: read the details, click **Edit the page**
   to look at the sections, then **Save and put live** when it all looks right.

**Update from website.** When the product's website changes, open the product and click **Update from website**.
MAAC0 reads the website again and shows a table: what is in MAAC0 **now**, and what is **on the website**.
Tick only the parts you want to update (the pictures and the sections have their own ticks) and click **Update**.
New sections are put into the page editor as a **draft** — open **Edit page** to review them and click **Publish**.
Updating never makes a product live or hides it.

> **Tip for product teams:** add a small file called `maac0.json` to the product's website. Then MAAC0 doesn't have to
> guess: it gets the exact texts, pictures, category and stage. TaskPilot has one — see `docs/PRODUCT-MANIFEST.md`.

---

## 5. The page editor

You get here with **Edit page** on a product, or **Pages → a page → Edit page**.
The left side shows the real page; the right side shows the settings of the section you clicked.

| You want to… | Do this |
|---|---|
| Add a block | **+ Add section**, pick a type from the gallery (it shows a small drawing of each). |
| Change a text | Click the text in the page and type, or use the boxes on the right. |
| Change a picture | Click the picture and choose one from **Pictures & files**, or upload a new one. |
| Move a section | Point at it and drag **⠿ Drag** to a new place (a blue line shows where it will land). Or use **Move up / Move down**. |
| Make a picture bigger or smaller | Click the section, then drag the round handle on the picture's corner. The size is shown while you drag. |
| Reorder cards, questions or steps | In the right panel, drag the **⠿** handle of an item, or use ↑ ↓. |
| Change the look of one section | Right panel → **Appearance** (see below). |
| Hide a section for a while | **Hide** (it stays in the editor, visitors don't see it). |
| See how it looks on a phone | **Computer / Tablet / Phone** at the top. |
| Undo a mistake | **Undo** (↶) at the top. |

**Appearance** options for every section:

| Option | Choices |
|---|---|
| Background | Default · Soft grey · Mint · Dark · Accent (lime) |
| Text alignment | Left · Centered |
| Section width | Narrow · Medium · Page width · Edge to edge |
| Text size | Small · Normal · Large |
| Button size | Small · Medium · Large |
| Picture size | a slider from 25 % to 100 % |
| Picture corners | Square · Rounded · Very round |
| Space above and below | Less · Normal · More |

**Saving and going live**

- Your work is saved automatically as a **draft** ("Saved as a draft — not live yet"). Visitors don't see it.
- Click **Publish** to put it live.
- **Discard draft** throws your unpublished changes away.
- **Version history** keeps the last 30 published versions. **Restore** brings an old version back into the editor (it only goes live when you publish).

---

## 6. Pages (About, Contact, new pages)

**Website → Pages** lists every page by its address.

- **Built-in pages** (Home, Products, Demos, Solutions, Integrations, Pricing, Resources, Case studies, Contact) can be edited but not deleted.
- **Add a page**: click **Add a page**, give it a title and web address (e.g. `/careers`), and pick a **Starting layout**: Blank, Standard, Image-rich, Cards, Questions & answers or Contact. Then build it in the page editor and **Publish**.
- A new page is not in the menu automatically. Add it in **Menus** (next section).

---

## 7. Menus (top menu and footer)

**Website → Menus**

**Top menu**
- Each item has a **Text shown in the menu** and a link.
- **Big drop-down menu**: choose "Yes, list all products by category" for the Products item — the products appear in it automatically.
- **Drop-down links**: a small list of links under an item, each with an optional short description.
- **Highlighted button** (e.g. "Book a demo"): text and link of the green button on the right.
- **Contact button**: switch it on or off, change its text and link.

**Footer links**: up to four columns, each with a title and links. Until you add your own columns the website shows standard columns.

Drag items or use ↑ ↓ to change the order. **Save** when done.

---

## 8. Colours & fonts

### The whole website

**Website → Colours & fonts**, with "Change the look of: **The whole website**".

1. **Ready-made looks** — a full colour scheme in one click (MAAC0 Original, Ocean blue, Sunset, Graphite mono, Forest, Royal purple).
2. **Colours** — click any colour box to change it. Switch between **Light** and **Dark** to set both versions.
3. **Fonts**, **text size**, **corner roundness of boxes**, **button shape**, **depth / shadow**.
4. The preview on the right shows real pages (Home, Products, Pricing, Contact) on computer, tablet or phone.
5. **Save** — the website changes immediately.

Before big changes, use **Back up / restore** to copy the current look somewhere safe. **Reset to default** brings back the original MAAC0 look.

### One product only

Example: give TaskPilot its own blue buttons.

1. Open **Products → TaskPilot** and click **Change this product's look** (or choose TaskPilot in "Change the look of:").
2. Change what you like, e.g. **Brand → main accent colour** to `#3b5bdb`. Changed values are marked **"Changed for this product"**.
3. **Save for this product**.

Only TaskPilot's page changes; the rest of the website keeps its look. **Use the website's look again** removes the product's own look.

---

## 9. Settings

**Website → Settings**

| Tab | What you change |
|---|---|
| General | Website name, official company name, short slogan, logo, small browser-tab icon, the **message bar** at the top of the website. |
| Contact details & social media | Emails, phone number, address (shown in the footer), social media links. |
| Labels & text | Small fixed texts, such as button texts, "Product ecosystem" in the menu, and the copyright line. Leave a box empty to use the standard text. |
| Colours & fonts | Opens the colours page (section 8). |
| Google & sharing | Default Google title and description, the page title pattern (`%s | MAAC0` means "page name, then MAAC0"), and the picture used when pages are shared. |
| Enquiries & privacy | Who gets an email for each new enquiry, and the privacy note under forms. |

---

## 10. Pictures & files

- Upload pictures in **Pictures & files**, or directly from any picture box.
- Always give a **picture description**.
- Big pictures are made smaller automatically, so the website stays fast.
- **Always upload on the live admin** (https://maac0-website.vercel.app/admin). Pictures uploaded on a developer's own computer ("localhost") don't appear on the live website.

---

## 11. Enquiries

Every form on the website ("Request a demo", contact form, product page form) arrives in **Customers & Google → Enquiries**.

- Each enquiry shows the person, their message, the product and the type (demo, sales…).
- Move it through the stages: **New → Contacted → Interested → Became a customer**, or **Not interested**.
- **Download as a spreadsheet** to work with them in Excel.
- The people listed in **Settings → Enquiries & privacy** get an email for each new enquiry.

---

## 12. Team members

**Team → Team members**: add colleagues and choose their **access level**. Each access level says what a person **can see** and **can change**. Give people only the access they need.
**Activity history** shows who changed what.

### Inviting a product team

Each product is made by a project team. They know their product best, so they can fill in its details themselves. Example: Asha from the TaskPilot team.

1. Go to **Team → Team members** and press **+ Invite someone**.
2. Type her **name** and **email**, choose the access level **Product owner**, and under **Their product(s)** choose **TaskPilot**. (One person can look after several products.)
3. Press **Send invitation**. Asha gets an email: *"You've been invited to add TaskPilot to the MAAC0 website — Set your password"*. The link in it works **once**, for **7 days**.
4. In the list she shows as **Invited** until she has chosen a password. You can press **Send invite again** (the old link stops working) or **Cancel invite**.

> **No email arrived, or "Send this link yourself" appeared?** If the website cannot send emails yet, you see the link on screen. Press **Copy link** and send it to Asha yourself, for example by email or chat. Only send it to her: anyone with the link can choose the password.

**Forgot password?** Anyone can use **Forgot password?** on the sign-in page. They get an email with a link that works once, for 1 hour. Choosing a new password signs them out everywhere else.

### What the product team sees

After choosing her password, Asha sees only **My products**: a simple page with TaskPilot and its state (**Not started**, **Draft saved**, **Waiting for review**, **Changes requested**, **Approved**). Once TaskPilot has been approved before (or is live), a new form is an **update**, and the states read **Update in progress** and **Update waiting for review**. She cannot open any other part of the admin.

She opens TaskPilot and fills in **one form**, with examples in every part:

1. **The basics**: name, one-sentence description, full description, whether customers can use it yet, keywords.
2. **Pictures**: logo, main picture and more screenshots (she uploads them from her computer).
3. **The problem and how you solve it** *(optional)*: a short "before" and "after", with a picture if she has one.
4. **Who it's for** *(optional)*: the kinds of customers it suits, one card each.
5. **What it can do**: feature cards.
6. **A closer look at the main features** *(optional)*: a heading, a paragraph, up to 5 short points and a picture for each of her best features.
7. **Results for your customers** *(optional)*: what customers get out of it.
8. **What makes it different** *(optional)*: 3 to 6 reasons to choose it, shown as "Why TaskPilot".
9. **Comparison table** *(optional)*: TaskPilot next to "the old way" (never another company with a claim she can't prove).
10. **How it works**: the steps.
11. **Numbers** *(optional)*: only real numbers, with where they come from.
12. **Works with** *(optional)*: tools it connects to, with logos if she has them.
13. **Technical details & security** *(optional)*: facts IT teams look for.
14. **Pricing** *(optional)*: only real prices. Plans your team added yourself stay as they are.
15. **Customer quotes** *(optional)*: only real quotes customers agreed to share.
16. **Video** *(optional)*: a link to a product video.
17. **Questions people ask**: questions and answers.
18. **Links and buttons**: product website, demo, and the buttons.
19. **Closing banner**: the message at the bottom of the page.

The optional parts make the product page longer and more convincing. Anything left empty simply doesn't appear.

The form starts with what is on the website now. **Save draft** keeps her work; nothing changes on the website. Next to **Send for review** there is a small box, **What changed?**, for a short note to you (for example *"Added the Reports feature"*). **Send for review** sends it to you. While it waits, her form is **locked**: she can read it, but to change something she must press **Take back to make changes**, which takes it off your review list until she sends it again.

### Reviewing and approving

When a form is sent, the people listed in **Settings → "Who gets an email for each new enquiry"** get an email (if nobody is listed, the Super Admins do). You also see **Waiting for review** with a number in the menu, a notice on the dashboard, and a **Waiting for review** button on the product.

1. Open **Products → Waiting for review** and choose TaskPilot. An update says **Update waiting for review**, and the email says *"TaskPilot: an update is waiting for your review"*. If Asha wrote a note about what changed, you see it at the top of the review and in the email.
2. Each line shows **Now on the website** on the left and **Sent by the product team** on the right, with pictures as small previews. Tick or untick **Only show what changed**.
3. Then either:
   - **Ask for changes**: write a short note (for example *"Please add two more screenshots"*). Asha sees it on her form and gets an email. Nothing changes on the website.
   - **Approve**, choosing one of:
     - **Approve and put the page changes live**: everything changes now.
     - **Approve, I'll check the page first**: the product details change now, but the page sections wait in the page editor. It opens straight away; press **Publish** when you are happy.

Approving fills in the product details (name, descriptions, pictures, links, buttons, stage and keywords) and the product page:

| Part of the form | Section on the page |
|---|---|
| The problem and how you solve it | **Text and picture** |
| Who it's for | **Cards** |
| What it can do | **Feature cards** |
| A closer look at the main features | one **Text and picture** each, pictures on alternating sides |
| Results for your customers | **Benefits** |
| What makes it different | **Cards** ("Why TaskPilot") |
| Comparison table | **Table** |
| How it works | **Steps** |
| Numbers | **Numbers** |
| More screenshots | **Picture gallery** |
| Works with | **Logos** (when every tool has a logo) or **Cards** |
| Technical details & security | **Details list** |
| Pricing | price plans, shown by **This product's prices** |
| Customer quotes | customer quotes, shown by **This product's customer quotes** |
| Video | **Video** |
| Questions people ask | **Questions & answers** |
| Closing banner | **Call to action banner** |

New sections are added in a sensible order (problem → who it's for → features → closer looks → results → what makes it different → comparison → how it works → numbers → screenshots → works with → details → pricing → quotes → video → questions → banner). If the section is already there, it is updated and keeps the heading and look you chose. Sections you added yourself are never changed or removed. The form recognises its own **Cards**, **Table** and **Text and picture** sections by their **Link name** (in **Appearance**), such as `who-its-for` or `deep-dive-2`: if you change that name, the form treats the section as yours and adds a new one next time. An empty part leaves the page as it is.

Approving **never** puts a hidden product live or hides a live one. Asha gets an email: *"Your changes to TaskPilot were approved"*.

**Changed your mind?** On the review page, or on the product (**Products → TaskPilot**), press **Go back to the version before the last approval**. After you confirm, the product details, page sections, price plans and customer quotes go back to how they were just before that approval. Changes made to the page after that approval are undone too. You can only go back once per approval; to bring the newer version back, use **Versions** in the page editor.

Only people who can **change products** can approve or ask for changes.

### Projects: let the developer's Claude fill in the form

Sometimes the people who know a product best are its developers, and they already use **Claude** (Claude Code) on
their computer. With **Projects**, their Claude reads the product's code and fills in the form for them. You still check
everything before it goes on the website. You need to be a **Super Admin** (or have access to team members and
products) to create projects.

**Example: the Nexora marketing website**

1. Open **Products → Projects** and press **+ New project**.
2. Choose **A new product (hidden until you make it live)**, type **Nexora**, choose a category if you like, and add the
   developer: **Dana**, **dana@nexora.com**. Press **Create and invite**.
   *(Choose **A product already on MAAC0** instead if the product is already in the admin.)*
3. Dana gets an email: *"Add Nexora to the MAAC0 website"*. It asks her to choose a password and then use
   **Connect with Claude**. If the website can't send emails yet, you see the link on screen: copy it and send it to her.
4. Dana signs in, opens Nexora and presses **Connect with Claude → Create my key**. She copies the command shown (it is
   shown only once), opens a terminal in her Nexora project folder, pastes it, types `claude` and says
   *"Fill in my MAAC0 project from this code"*.
5. Her Claude reads the project, writes a long, complete product page (features, closer looks, what makes it
   different, a comparison, technical details, 8 to 12 questions…), adds real screenshots and the logo, and shows her the
   draft, saying which parts it left empty and why. When she says OK, it saves a draft. Claude is told to leave a part
   empty rather than make up numbers, customer quotes, prices or claims about other companies, and never to send
   passwords or other secrets.
   *Later updates*: she asks *"Update my MAAC0 project"*. Claude starts from what is on the website, changes only what the
   code shows has changed, keeps wording someone edited, and writes a short **What changed** note for you.
6. Dana checks the form, changes what she wants, and presses **Send for review**. You get an email and review it as usual
   (see *Reviewing and approving* below).

**The list** shows each project with how far it has got:

| Status | Means |
|---|---|
| Invited | The email was sent; the developer has not chosen a password yet. |
| Signed in | They chose a password and can open the product. |
| Connected to Claude | Their Claude has connected at least once. |
| Draft saved | A draft is saved (by Claude or by hand). Nothing is on the website yet. |
| Update in progress | Same as Draft saved, for a product that was approved before or is live. |
| Waiting for review | They sent it to you. Open **Open review**. |
| Update waiting for review | They sent an update to a product that was approved before or is live. |
| Changes requested | You asked for changes; it is back with them. |
| Approved | You approved it. |

**Last used** shows when the developer or their Claude last did something. The options on each line:

- **Open review**: compare what they sent with the website.
- **Resend invitation**: a new email link, if they lost the first one (the old link stops working).
- **Turn off Claude**: their Claude can no longer change the product. They can make a new key later.
- **Remove developer**: they can no longer see the product, and their Claude stops working. The product stays.

Making the product live is still your choice: approving never puts a hidden product live.

---

## 13. Something is not right?

| Problem | What to check |
|---|---|
| My change doesn't show on the website | Did you **Publish** (page editor) or set **Live on the website** (product)? Then refresh the website page. |
| A product page says "We couldn't find that page" | The product is still **Hidden (draft)**, or the web address is spelled differently. |
| A picture shows as broken on the live website | It was uploaded on a developer's computer. Upload it again on the live admin. |
| The form says "Please check the highlighted fields" | Scroll up: the fields with a problem are marked in red with a short explanation. |
| "This web address is already used" | Another product or page has that address. Choose a different one. |
| The website is slow the very first time after a quiet period | Normal: the server wakes up. The next pages are fast. |

**What still needs a developer**

- A new kind of section that doesn't exist in the gallery yet.
- Changing how a built-in page works (not just its texts and pictures).
- Customer accounts / logins (customers log in inside each product, not on this website).
- Replacing the logo file used in the admin's own sidebar.
