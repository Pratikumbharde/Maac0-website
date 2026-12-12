/**
 * Sample content for development. Run: npm run seed  (add --reset to wipe content first).
 * Users, roles and leads are never wiped. Content follows the research rules:
 * no invented testimonials, customer logos, case studies or statistics, and honest
 * maturity labels (review every status before launch).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import * as M from '../models/index.js';
import sharp from 'sharp';
import { ensureBaseline } from './bootstrap.js';
import { ensureSystemPages } from './systemPages.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const reset = process.argv.includes('--reset');

const CONTENT_MODELS = [M.Product, M.Category, M.Section, M.Demo, M.Solution, M.Integration, M.PricingPlan, M.Testimonial, M.CaseStudy, M.Page, M.BlogPost, M.Navigation, M.SiteSettings, M.BuilderDraft, M.ContentVersion];

async function run() {
  await connectDB();
  await ensureBaseline();

  if (reset) {
    for (const Model of CONTENT_MODELS) await Model.deleteMany({});
    console.log('Content collections cleared.');
  } else if ((await M.Product.exists({})) || (await M.Category.exists({}))) {
    console.log('Content already exists — skipping sample content. Use `npm run seed -- --reset` to replace everything with the samples.');
    return;
  }

  // Built-in pages created by ensureBaseline() on an empty database are rebuilt at the end from the
  // seeded homepage settings.
  const sysPages = await M.Page.find({ system: { $ne: null } }).select('_id').lean();
  await M.Section.deleteMany({ ownerType: 'Page', owner: { $in: sysPages.map((p) => p._id) } });
  await M.Page.deleteMany({ _id: { $in: sysPages.map((p) => p._id) } });

  // ---------- media ----------
  // The sample screenshot ships with the client build (client/public/images), so seeded content
  // works on any host — local, VPS or Vercel — without depending on where uploads are stored.
  const SHOT_URL = '/images/maa0-crm-dashboard.webp';
  const meta = await sharp(await fs.readFile(path.join(here, 'assets', 'maa0-crm-dashboard.webp'))).metadata();
  const dashboard =
    (await M.Media.findOne({ url: SHOT_URL })) ||
    (await M.Media.create({
      kind: 'image',
      url: SHOT_URL,
      filename: 'maa0-crm-dashboard.webp',
      originalName: 'maa0-crm-dashboard.webp',
      mimeType: 'image/webp',
      width: meta.width,
      height: meta.height,
      alt: 'MAAC0 CRM dashboard with KPI cards, sales activity chart, task health and recent leads (demo data)',
      folder: 'products',
    }));
  const shot = dashboard.url;

  // ---------- categories ----------
  const catData = [
    ['Sales & CRM', 'sales-crm', '◎', 'Manage customers, pipelines and sales activity.'],
    ['Communication & Telecalling', 'communication', '✉', 'Calling, follow-ups and customer conversations.'],
    ['Telecom Management', 'telecom-management', '▣', 'Manage SIM inventory, allocation and usage.'],
    ['Business Management', 'business-management', '▦', 'Run finance, inventory and operations from one system.'],
    ['Planning & Strategy', 'planning-strategy', '✦', 'Set goals, plan initiatives and track progress.'],
    ['Workforce & HR', 'workforce-hr', '♙', 'Verify, onboard and manage your workforce.'],
    ['Commerce & Creative', 'commerce-creative', '◇', 'Sell products and creative services online.'],
  ];
  const cats = {};
  for (const [i, [name, slug, icon, description]] of catData.entries()) {
    cats[slug] = await M.Category.create({ name, slug, icon, description, order: i });
  }

  // ---------- solutions (industries) ----------
  const solData = [
    {
      name: 'Healthcare', slug: 'healthcare', icon: '✚',
      summary: 'Coordinate patient enquiries, appointment follow-ups and staff verification without spreadsheets.',
      intro: 'Clinics, diagnostic centres and hospital groups handle a high volume of enquiries and must verify staff credentials carefully. Our products help front-office and HR teams keep that work organised and auditable.',
      challenges: [
        ['Missed patient call-backs', 'Enquiries arrive by phone, web and walk-in, and follow-ups depend on individual memory.'],
        ['Credential verification', 'Clinical and support staff need documented background and qualification checks before onboarding.'],
        ['Scattered records', 'Appointment, billing and inventory information sits in separate tools.'],
      ],
      useCases: [
        ['Appointment reminder calling', 'Telecalling teams work a prioritised list of reminder and follow-up calls.'],
        ['Staff onboarding checks', 'HR tracks verification status for every new hire in one place.'],
      ],
      features: [['Call queues and dispositions', ''], ['Verification case tracking', ''], ['Role-based access to records', '']],
      products: ['televalley', 'workforce-auth', 'maa0-crm'],
    },
    {
      name: 'Manufacturing', slug: 'manufacturing', icon: '⚙',
      summary: 'Connect sales orders, inventory and purchasing so production planning starts from accurate data.',
      intro: 'Manufacturers juggle dealer enquiries, raw-material purchasing and shop-floor inventory. A connected ERP and CRM reduce re-keying between sales and operations.',
      challenges: [
        ['Disconnected sales and production', 'Orders captured by sales are re-entered into production and inventory sheets.'],
        ['Stock visibility', 'Raw material and finished-goods levels are not visible to the people quoting delivery dates.'],
        ['Dealer follow-ups', 'Distributor and dealer enquiries are tracked informally.'],
      ],
      useCases: [
        ['Quote-to-order flow', 'Sales opportunities convert into orders that operations can plan against.'],
        ['Purchase planning', 'Inventory levels inform purchasing decisions.'],
      ],
      features: [['Inventory and purchasing modules', ''], ['Dealer pipeline management', ''], ['Operational dashboards', '']],
      products: ['erp-platform', 'maa0-crm'],
    },
    {
      name: 'Retail & Commerce', slug: 'retail', icon: '🛍',
      summary: 'Run customer follow-ups, promotions and online creative services for growing retail brands.',
      intro: 'Retailers and D2C brands need to respond quickly to customer enquiries and keep a steady flow of campaign creative. Our tools support customer engagement and online commerce.',
      challenges: [
        ['Slow enquiry response', 'Customer questions from multiple channels wait too long for an answer.'],
        ['Campaign creative bottlenecks', 'Promotional content takes too long to brief, produce and approve.'],
      ],
      useCases: [
        ['Outbound promotions', 'Telecalling teams run structured campaigns for offers and re-engagement.'],
        ['Creative ordering', 'Order and track creative assets for campaigns online.'],
      ],
      features: [['Campaign call lists', ''], ['Customer history in CRM', ''], ['Online creative service catalogue', '']],
      products: ['televalley', 'creative-corner', 'maa0-crm'],
    },
    {
      name: 'Education', slug: 'education', icon: '✎',
      summary: 'Manage admission enquiries and counsellor follow-ups across every intake cycle.',
      intro: 'Schools, colleges and training institutes receive large numbers of admission enquiries in short windows. Counsellors need a clear queue of who to call next and what was discussed.',
      challenges: [
        ['Seasonal enquiry spikes', 'Admission season creates more enquiries than counsellors can track manually.'],
        ['Lost context between calls', 'Notes from previous conversations are hard to find.'],
      ],
      useCases: [
        ['Admission counselling', 'Counsellors work assigned enquiry lists with notes and next steps.'],
        ['Intake planning', 'Leadership sets admission goals and tracks progress.'],
      ],
      features: [['Lead assignment', ''], ['Call notes and follow-up dates', ''], ['Goal tracking', '']],
      products: ['televalley', 'maa0-crm', 'visionboard'],
    },
    {
      name: 'Telecommunications', slug: 'telecommunications', icon: '☏',
      summary: 'Track SIM inventory, allocation and field distribution with a clear audit trail.',
      intro: 'Telecom distributors and enterprises issuing connections to staff must know where every SIM is, who holds it and its status.',
      challenges: [
        ['Inventory leakage', 'SIM cards move between warehouses, distributors and users without reliable tracking.'],
        ['Allocation records', 'It is hard to prove which employee or customer holds a given connection.'],
      ],
      useCases: [
        ['Distributor stock management', 'Track stock received, issued and returned per distributor.'],
        ['Employee connection management', 'Record which employee holds which connection.'],
      ],
      features: [['SIM lifecycle tracking', ''], ['Allocation history', ''], ['Status reporting', '']],
      products: ['simtrackr', 'televalley'],
    },
    {
      name: 'Technology & Professional Services', slug: 'technology', icon: '⌘',
      summary: 'Plan initiatives, manage client pipelines and verify contractors for service businesses.',
      intro: 'Agencies, consultancies and IT service firms grow through client relationships and dependable people. Planning, CRM and workforce verification help them scale without losing control.',
      challenges: [
        ['Pipeline visibility', 'Partners and account managers track opportunities in personal spreadsheets.'],
        ['Contractor onboarding', 'Contractors and new hires need verification before they access client systems.'],
        ['Strategy drift', 'Quarterly goals are set but not tracked against delivery.'],
      ],
      useCases: [
        ['Client pipeline management', 'Shared pipeline with stages and activities.'],
        ['Quarterly planning', 'Set objectives and review progress with the team.'],
      ],
      features: [['Shared pipelines', ''], ['Verification workflows', ''], ['Goal boards', '']],
      products: ['maa0-crm', 'visionboard', 'workforce-auth', 'erp-platform'],
    },
  ];
  const sols = {};
  for (const [i, s] of solData.entries()) {
    sols[s.slug] = await M.Solution.create({
      ...s,
      products: [],
      challenges: s.challenges.map(([title, description]) => ({ title, description })),
      useCases: s.useCases.map(([title, description]) => ({ title, description })),
      features: s.features.map(([title, description]) => ({ title, description })),
      status: 'published',
      order: i,
    });
  }

  // ---------- integrations (all planned — list only what is genuinely supported once built) ----------
  const intData = [
    ['Email (SMTP)', 'email-smtp', 'Communication', 'native', 'available', 'Outbound: enquiry and notification emails', 'Send notification emails through your own SMTP server.'],
    ['WhatsApp Business', 'whatsapp-business', 'Communication', 'planned', 'planned', 'Planned: two-way message history', 'Planned connection for customer conversations.'],
    ['Google Workspace', 'google-workspace', 'Productivity', 'planned', 'planned', 'Planned: calendar and contact sync', 'Planned calendar and contacts connection.'],
    ['Microsoft 365', 'microsoft-365', 'Productivity', 'planned', 'planned', 'Planned: calendar and contact sync', 'Planned Outlook calendar and contacts connection.'],
    ['Razorpay', 'razorpay', 'Payments', 'planned', 'planned', 'Planned: payment status into ERP', 'Planned payment collection status sync.'],
    ['REST API & Webhooks', 'rest-api', 'Developer', 'api', 'planned', 'Planned: read/write API and event webhooks', 'Planned developer API for custom connections.'],
  ];
  const ints = {};
  for (const [i, [name, slug, category, kind, availability, dataFlow, summary]] of intData.entries()) {
    ints[slug] = await M.Integration.create({
      name, slug, category, kind, availability, dataFlow, summary, order: i, status: 'published',
      description: `${summary}\n\nAvailability: **${availability}**. Scope and setup documentation will be published when the integration is released.`,
    });
  }

  // ---------- products ----------
  const prodData = [
    {
      name: 'MAAC0 CRM', slug: 'maa0-crm', cat: 'sales-crm', maturity: 'beta', featured: true, coverImage: shot,
      tagline: 'Manage leads, pipelines and customer activity in one connected workspace.',
      description: 'MAAC0 CRM brings leads, contacts, companies, deals and tasks together so sales teams can see what needs attention today.\n\nIt is the flagship of the MAAC0 ecosystem and is designed to connect with telecalling, ERP and planning products.',
      tags: ['crm', 'sales', 'pipeline', 'leads'], industries: ['healthcare', 'manufacturing', 'retail', 'education', 'technology'],
      integrations: ['email-smtp', 'google-workspace', 'microsoft-365', 'rest-api'],
    },
    {
      name: 'Televalley', slug: 'televalley', cat: 'communication', maturity: 'beta', featured: true,
      tagline: 'Organise telecalling teams with call queues, dispositions and follow-ups.',
      description: 'Televalley helps telecalling teams work through prioritised call lists, record outcomes and schedule follow-ups so no enquiry is forgotten.',
      tags: ['telecalling', 'calls', 'follow-up'], industries: ['healthcare', 'retail', 'education', 'telecommunications'],
      integrations: ['whatsapp-business'],
    },
    {
      name: 'SIMTrackr', slug: 'simtrackr', cat: 'telecom-management', maturity: 'coming_soon', featured: true,
      tagline: 'Track SIM inventory, allocation and status from warehouse to end user.',
      description: 'SIMTrackr records every SIM card through its lifecycle — received, allocated, active, returned — with a clear history of who held it.',
      tags: ['sim', 'telecom', 'inventory'], industries: ['telecommunications'], integrations: [],
    },
    {
      name: 'ERP Platform', slug: 'erp-platform', cat: 'business-management', maturity: 'coming_soon', featured: true,
      tagline: 'Run inventory, purchasing, sales orders and finance from one system.',
      description: 'A modular ERP for growing businesses. Modules and scope are being confirmed; contact us to discuss your requirements.',
      tags: ['erp', 'inventory', 'finance'], industries: ['manufacturing', 'technology'], integrations: ['razorpay', 'rest-api'],
    },
    {
      name: 'Visionboard', slug: 'visionboard', cat: 'planning-strategy', maturity: 'coming_soon', featured: false,
      tagline: 'Set goals, plan initiatives and review progress with your team.',
      description: 'Visionboard turns business goals into visible boards of initiatives and milestones that teams review together.',
      tags: ['planning', 'goals', 'okr'], industries: ['education', 'technology'], integrations: ['google-workspace'],
    },
    {
      name: 'Workforce Auth', slug: 'workforce-auth', cat: 'workforce-hr', maturity: 'coming_soon', featured: false,
      tagline: 'Manage background verification cases for new hires and contractors.',
      description: 'Workforce Auth tracks background and credential verification cases from request to completion. Legal, privacy and operational requirements are being reviewed before launch.',
      tags: ['bgv', 'verification', 'hr'], industries: ['healthcare', 'technology'], integrations: [],
    },
    {
      name: 'Creative Corner', slug: 'creative-corner', cat: 'commerce-creative', maturity: 'coming_soon', featured: false,
      tagline: 'Order and track creative services for campaigns online.',
      description: 'Creative Corner is a storefront for ordering design and creative services, with order tracking from brief to delivery.',
      tags: ['creative', 'commerce', 'design'], industries: ['retail'], integrations: [],
    },
  ];
  const prods = {};
  for (const [i, p] of prodData.entries()) {
    prods[p.slug] = await M.Product.create({
      name: p.name, slug: p.slug, tagline: p.tagline, description: p.description, tags: p.tags,
      category: cats[p.cat]._id, maturity: p.maturity, featured: p.featured, coverImage: p.coverImage || '',
      industries: p.industries.map((s) => sols[s]._id),
      integrations: p.integrations.map((s) => ints[s]._id),
      status: 'published', order: i,
      cta: { primary: { label: 'Request a demo', url: `/contact?type=demo&product=${p.slug}` }, secondary: { label: 'Talk to sales', url: `/contact?type=sales&product=${p.slug}` } },
      seo: { description: p.tagline },
    });
  }
  prods['maa0-crm'].relatedProducts = [prods.televalley._id, prods['erp-platform']._id, prods.visionboard._id];
  await prods['maa0-crm'].save();
  for (const s of solData) await M.Solution.updateOne({ slug: s.slug }, { products: s.products.map((x) => prods[x]._id) });
  for (const [slug, prodSlugs] of Object.entries({ 'email-smtp': ['maa0-crm'], 'google-workspace': ['maa0-crm', 'visionboard'], 'microsoft-365': ['maa0-crm'], 'rest-api': ['maa0-crm', 'erp-platform'], 'whatsapp-business': ['televalley'], razorpay: ['erp-platform'] })) {
    await M.Integration.updateOne({ slug }, { products: prodSlugs.map((x) => prods[x]._id) });
  }

  // ---------- demo (guided walkthrough with sample data) ----------
  const crmDemo = await M.Demo.create({
    title: 'MAAC0 CRM guided tour', slug: 'maa0-crm-guided-tour', product: prods['maa0-crm']._id, type: 'walkthrough',
    summary: 'A five-step walkthrough of the CRM dashboard using sample data from a fictional company.', duration: '3 min',
    featured: true, status: 'published', poster: shot,
    steps: [
      { title: 'Workspace overview', description: 'The dashboard opens on a demo workspace with fictional data. Nothing here is a real customer record.', image: shot, hotspot: { x: 25, y: 13 } },
      { title: 'Key figures at a glance', description: 'KPI cards summarise total leads, open pipeline, outstanding invoices and open tasks.', image: shot, hotspot: { x: 29, y: 26 } },
      { title: 'Sales activity', description: 'The activity chart shows lead and deal activity over the selected period.', image: shot, hotspot: { x: 44, y: 55 } },
      { title: 'Task health', description: 'See how many tasks are completed, in progress or still open.', image: shot, hotspot: { x: 85, y: 47 } },
      { title: 'Recent leads', description: 'The latest leads appear with their source and qualification status, ready for follow-up.', image: shot, hotspot: { x: 44, y: 84 } },
    ],
  });

  // ---------- product sections ----------
  const sec = (owner, type, data, extra = {}) => ({ ownerType: 'Product', owner, type, data, ...extra });
  const crm = prods['maa0-crm']._id;
  const crmSections = [
    sec(crm, 'hero', { eyebrow: 'MAAC0 CRM · Beta', heading: 'Make every customer connection count.', subheading: 'Leads, contacts, deals and tasks in one workspace — so your team always knows what to do next.', image: shot, imageAlt: dashboard.alt, primaryCta: { label: 'Take the guided tour', url: '/demo/maa0-crm-guided-tour' }, secondaryCta: { label: 'Request a demo', url: '/contact?type=demo&product=maa0-crm' } }),
    sec(crm, 'featuresGrid', { heading: 'Key capabilities', intro: 'Everything a sales team needs to move from first enquiry to closed deal.', items: [
      { icon: '◎', title: 'Lead management', description: 'Capture leads from forms and imports, assign owners and track qualification.' },
      { icon: '◇', title: 'Deals & pipelines', description: 'Visual pipelines with stages that match your sales process.' },
      { icon: '✓', title: 'Tasks & follow-ups', description: 'Never miss a follow-up with due dates and reminders.' },
      { icon: '▤', title: 'Accounts & contacts', description: 'One record per company with all related people and activity.' },
      { icon: '$', title: 'Quotations & invoices', description: 'Prepare quotations and track outstanding invoices.' },
      { icon: '↗', title: 'Dashboards', description: 'See pipeline, activity and task health at a glance.' },
    ] }),
    sec(crm, 'gallery', { heading: 'See the product', intro: 'Screenshots from the current beta, shown with fictional demo data.', items: [{ image: shot, alt: dashboard.alt, caption: 'Dashboard — KPIs, sales activity, task health and recent leads', device: 'desktop' }] }),
    sec(crm, 'interactiveDemo', { heading: 'Try the guided tour', intro: 'Walk through the dashboard step by step with sample data.', demo: String(crmDemo._id) }),
    sec(crm, 'workflow', { heading: 'How it works', intro: 'From first contact to closed deal.', steps: [
      { title: 'Capture', description: 'Leads arrive from website forms, imports or manual entry.' },
      { title: 'Qualify', description: 'Assign an owner, log calls and set the qualification status.' },
      { title: 'Convert', description: 'Create a deal, move it through pipeline stages and send a quotation.' },
      { title: 'Follow up', description: 'Tasks and reminders keep every opportunity moving.' },
    ] }),
    sec(crm, 'benefits', { heading: 'Why teams choose it', items: [
      { title: 'One source of truth', description: 'Customer history lives in one place instead of personal spreadsheets.' },
      { title: 'Clear priorities', description: 'The dashboard highlights what needs attention today.' },
      { title: 'Connected ecosystem', description: 'Designed to connect with Televalley, ERP and Visionboard as they launch.' },
    ] }),
    sec(crm, 'integrations', { heading: 'Integrations', intro: 'Current and planned connections. Availability is shown on each integration.' }),
    sec(crm, 'specs', { heading: 'Technical & security information', intro: 'Details are confirmed for the beta and will be expanded before general availability.', items: [
      { label: 'Deployment', value: 'Cloud-hosted web application' },
      { label: 'Access control', value: 'Role-based permissions per workspace' },
      { label: 'Browsers', value: 'Current versions of Chrome, Edge, Firefox and Safari' },
      { label: 'Data', value: 'Demo environments use fictional sample data only' },
    ] }),
    sec(crm, 'pricing', { heading: 'Pricing', intro: 'Pricing for the beta is shared on request.' }),
    sec(crm, 'faq', { heading: 'Frequently asked questions', items: [
      { question: 'Is MAAC0 CRM available now?', answer: 'MAAC0 CRM is in beta with selected users. Request a demo to discuss access.' },
      { question: 'Can I import my existing leads?', answer: 'Yes — leads can be imported from spreadsheets. Our team can help with the first import.' },
      { question: 'Does the demo use real customer data?', answer: 'No. The guided tour and screenshots use a fictional demo organisation and sample data only.' },
    ] }),
    sec(crm, 'cta', { heading: 'See MAAC0 CRM with your own workflow', body: 'Book a session and we will walk through the product around your sales process.', primaryCta: { label: 'Request a demo', url: '/contact?type=demo&product=maa0-crm' }, secondaryCta: { label: 'Talk to sales', url: '/contact?type=sales&product=maa0-crm' } }),
  ];
  const others = prodData.filter((p) => p.slug !== 'maa0-crm').flatMap((p) => {
    const id = prods[p.slug]._id;
    return [
      sec(id, 'richText', { heading: 'Overview', body: p.description }),
      sec(id, 'workflow', { heading: 'How it works', steps: [
        { title: 'Set up', description: `Configure ${p.name} for your team and import existing records.` },
        { title: 'Work', description: 'Your team works from shared lists with clear owners and statuses.' },
        { title: 'Review', description: 'Dashboards and history show progress and what needs attention.' },
      ] }),
      sec(id, 'faq', { heading: 'Frequently asked questions', items: [
        { question: `When will ${p.name} be available?`, answer: p.maturity === 'beta' ? `${p.name} is in beta with selected users. Contact us to discuss access.` : `${p.name} is coming soon. Register your interest and we will contact you when it is ready.` },
      ] }),
      sec(id, 'cta', { heading: `Interested in ${p.name}?`, body: 'Tell us about your requirements and our team will get in touch.', primaryCta: { label: p.maturity === 'beta' ? 'Request a demo' : 'Register interest', url: `/contact?type=${p.maturity === 'beta' ? 'demo' : 'sales'}&product=${p.slug}` } }),
    ];
  });
  const all = [...crmSections, ...others];
  const counters = {};
  await M.Section.insertMany(all.map((s) => ({ ...s, order: (counters[s.owner] = (counters[s.owner] ?? -1) + 1) })));

  // ---------- resources ----------
  await M.BlogPost.create([
    {
      title: 'Introducing the MAAC0 product ecosystem', slug: 'introducing-maa0-ecosystem', type: 'announcement', status: 'published', author: 'MAAC0 Team',
      excerpt: 'One home for every MAAC0 product — explore what is in beta, what is coming soon and how the products connect.',
      body: '## One place to discover every product\n\nThis website is the central place to explore MAAC0 products, watch demos and talk to our team.\n\n## Honest status labels\n\nEvery product shows its current status:\n\n- **Live** — available to customers\n- **Beta** — available to selected users\n- **Coming soon** — in development\n\n## What is next\n\nWe will publish guides, product updates and verified customer stories here as products launch. [Explore all products](/products).',
      tags: ['announcement'], products: [prods['maa0-crm']._id],
    },
    {
      title: 'How to choose the right product for your team', slug: 'choosing-the-right-product', type: 'guide', status: 'published', author: 'MAAC0 Team',
      excerpt: 'A short guide to matching your business problem with the right MAAC0 product.',
      body: '## Start with the problem\n\nWrite down the job your team struggles with today — missed follow-ups, unclear stock levels, slow verification.\n\n## Match it to a category\n\n- Customer follow-ups → **MAAC0 CRM** and **Televalley**\n- Stock and orders → **ERP Platform**\n- SIM inventory → **SIMTrackr**\n- Goals and initiatives → **Visionboard**\n\n## See it working\n\nUse the [demo centre](/demos) or [request a demo](/contact?type=demo).',
      tags: ['guide'],
    },
  ]);

  // ---------- CMS pages ----------
  await M.Page.create([
    { title: 'About MAAC0', slug: 'about', status: 'published', summary: 'MAAC0 is a software ecosystem developed by MAAC AI PRIVATE LIMITED.', body: '## Who we are\n\nMAAC0 is a family of business software products developed by MAAC AI PRIVATE LIMITED. Each product solves a specific business problem and is designed to connect with the others.\n\n## How we work\n\n- We label every product honestly: Live, Beta or Coming soon.\n- Demos use fictional sample data only.\n- We publish customer stories only after they are verified.\n\n[Contact us](/contact) to talk to the team.' },
    { title: 'Privacy policy', slug: 'privacy', status: 'published', summary: 'How we handle information submitted through this website.', body: '> **Draft for legal review.** Replace this text with your approved privacy policy before launch.\n\n## Information we collect\n\nWhen you submit a form we collect the details you provide (such as name, work email, company and message) to respond to your enquiry.\n\n## How we use it\n\nWe use enquiry details only to respond and to follow up about the products you asked about.\n\n## Analytics\n\nWe count page views per page per day. We do not store IP addresses or use advertising cookies for this.\n\n## Contact\n\nTo access or delete your information, [contact us](/contact).' },
    { title: 'Terms of use', slug: 'terms', status: 'published', summary: 'Terms for using this website.', body: '> **Draft for legal review.** Replace with approved terms before launch.\n\nThis website provides information about MAAC0 products. Product availability, features and pricing may change.' },
  ]);

  // ---------- navigation ----------
  await M.Navigation.create({
    key: 'main',
    header: [
      { label: 'Products', url: '/products', mega: 'products' },
      { label: 'Solutions', url: '/solutions', mega: 'solutions' },
      { label: 'Demos', url: '/demos' },
      { label: 'Integrations', url: '/integrations' },
      { label: 'Pricing', url: '/pricing' },
      { label: 'Resources', url: '/resources', children: [
        { label: 'Blog & announcements', url: '/resources?type=blog', description: 'News and product updates' },
        { label: 'Guides', url: '/resources?type=guide', description: 'Choose and adopt the right product' },
        { label: 'Case studies', url: '/case-studies', description: 'Verified customer stories' },
      ] },
      { label: 'Company', url: '/about' },
    ],
    headerCta: { label: 'Book a demo', url: '/contact?type=demo' },
    footer: [
      { title: 'Products', links: [{ label: 'All products', url: '/products' }, { label: 'MAAC0 CRM', url: '/products/maa0-crm' }, { label: 'Televalley', url: '/products/televalley' }, { label: 'ERP Platform', url: '/products/erp-platform' }] },
      { title: 'Explore', links: [{ label: 'Solutions', url: '/solutions' }, { label: 'Demo centre', url: '/demos' }, { label: 'Integrations', url: '/integrations' }, { label: 'Pricing', url: '/pricing' }] },
      { title: 'Resources', links: [{ label: 'Blog', url: '/resources?type=blog' }, { label: 'Guides', url: '/resources?type=guide' }, { label: 'Case studies', url: '/case-studies' }] },
      { title: 'Company', links: [{ label: 'About', url: '/about' }, { label: 'Contact', url: '/contact' }, { label: 'Book a demo', url: '/contact?type=demo' }] },
      { title: 'Legal', links: [{ label: 'Privacy', url: '/privacy' }, { label: 'Terms', url: '/terms' }] },
    ],
  });

  // ---------- settings ----------
  await M.SiteSettings.create({
    key: 'site',
    siteName: 'MAAC0',
    tagline: 'One workspace. Infinite possibilities.',
    companyName: 'MAAC AI PRIVATE LIMITED',
    logo: '/logo.svg',
    favicon: '/favicon.png',
    contact: { email: '', salesEmail: '', supportEmail: '', phone: '', address: '' },
    social: [],
    announcement: { enabled: true, text: 'Discover the MAAC0 product ecosystem', url: '/products' },
    home: {
      heroEyebrow: 'MAAC0 · Unified business ecosystem',
      heroTitle: 'Everything your business needs.',
      heroHighlight: 'One intelligent ecosystem.',
      heroSubtitle: 'Discover connected products for sales, communication, operations and planning — and see exactly how each one works before you talk to us.',
      heroImage: shot,
      heroImageAlt: dashboard.alt,
      primaryCta: { label: 'Explore all products', url: '/products' },
      secondaryCta: { label: 'Book a demo', url: '/contact?type=demo' },
      ecosystemTitle: 'Products that work better together.',
      ecosystemBody: 'Each MAAC0 product solves one job well. Shared accounts, consistent design and planned integrations let them connect as your business grows.',
      advantages: [
        { title: 'Honest product status', description: 'Every product is labelled Live, Beta or Coming soon — no surprises.' },
        { title: 'See before you buy', description: 'Real screenshots and guided demos with sample data, not stock imagery.' },
        { title: 'Built to connect', description: 'Products share design and are planned to share data with your permission.' },
        { title: 'Talk to the builders', description: 'Enquiries go straight to the team that builds the products.' },
      ],
      finalCtaTitle: 'Build your business without boundaries.',
      finalCtaBody: 'Tell us what you need and we will show you the products that fit.',
    },
    seo: {
      defaultTitle: 'MAAC0 — One workspace. Infinite possibilities.',
      titleTemplate: '%s | MAAC0',
      defaultDescription: 'Discover the MAAC0 software ecosystem: CRM, telecalling, ERP, planning and more — with real screenshots, guided demos and honest product status.',
      ogImage: shot,
    },
    leadNotifyEmails: [],
    privacyNotice: 'We use your details only to respond to this enquiry. See our privacy policy.',
  });

  await ensureSystemPages(); // home + directory pages built from the settings seeded above
  console.log(`Seeded: ${Object.keys(cats).length} categories, ${Object.keys(prods).length} products, ${all.length} sections, ${Object.keys(sols).length} solutions, ${Object.keys(ints).length} integrations, 1 demo, 2 resources, 3 pages.`);
}

run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
