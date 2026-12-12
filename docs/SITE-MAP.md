# Site map: what each page is and where it's edited

Use this for the page-by-page walkthrough. "Built-in" pages can be edited and hidden but not deleted, and their
address is fixed. Every page is edited in **Admin → Pages → Edit** (visual editor).

## Builder pages

| Address | Page | Type | Sections (top to bottom) |
|---|---|---|---|
| `/` | Home | built-in | Hero · Product marquee · Featured products · Categories · Ecosystem band · Product showcase · Industry solutions · Demos · Integrations · Testimonials* · Case studies* · Why MAAC0 (benefits) · Latest resources · Call to action |
| `/products` | Products | built-in | Page header · **Product directory** (search, category/industry/status filters, sort, pagination) |
| `/demos` | Demos | built-in | Page header · **Demo center** (filters) |
| `/solutions` | Solutions | built-in | Page header · **Industry solutions list** |
| `/integrations` | Integrations | built-in | Page header · **Integration directory** (filters) |
| `/pricing` | Pricing | built-in | Page header · **Pricing plans by product** |
| `/resources` | Resources | built-in | Page header · **Resource library** (type filter) |
| `/case-studies` | Case studies | built-in | Page header · **Case study list*** |
| `/contact` | Contact | built-in | Page header · **Contact form** (enquiry types; goes to Admin → Leads) |
| `/about` | About MAAC0 | custom | Text |
| `/privacy` | Privacy policy | custom (draft legal text) | Text |
| `/terms` | Terms of use | custom (draft legal text) | Text |

\* Shown only when there is approved or verified content; none yet.

## Detail pages (one per catalog item)

| Address | Content | Edited in |
|---|---|---|
| `/products/:slug` (7: maa0-crm, televalley, simtrackr, erp-platform, visionboard, workforce-auth, creative-corner) | Product header from the product's fields, then its sections | Admin → Products (fields) + **Visual editor** (sections) |
| `/categories/:slug` (7) | Category header and image, then its sections (default: its products) | Admin → Categories + Visual editor |
| `/solutions/:slug` (6 industries) | Solution header, then its sections and products | Admin → Solutions + Visual editor |
| `/demo/:slug` (1: CRM guided tour) | Video / step-by-step walkthrough | Admin → Demos |
| `/integrations/:slug` (6) | Integration details and availability | Admin → Integrations |
| `/resources/:slug` (2) | Article | Admin → Resources & blog |
| `/case-studies/:slug` (0) | Verified customer story | Admin → Case studies |

## On every page

| Part | Edited in |
|---|---|
| Announcement bar, logo, site name, contact details, social links | Admin → Settings → General / Contact |
| Header menu, mega menus, header button, footer link groups | Admin → Navigation |
| Colours (light and dark), fonts, sizes, corners, shadows | Admin → Theme (theme builder with live preview) |
| Button, form and badge wording | Admin → Settings → Labels & text |
| Search titles and descriptions per page | Visual editor → Page settings; defaults in Settings → SEO |

## Admin panel

Website: Pages, Navigation, Media library, Theme, Settings · Catalog: Products, Categories, Demos, Pricing,
Integrations · Content: Solutions, Testimonials, Case studies, Resources · Growth: Leads, SEO · System: Users &
roles, Audit log · Dashboard.
