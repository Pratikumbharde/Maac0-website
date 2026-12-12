// Remote MCP for product teams: POST /api/mcp (Streamable HTTP, stateless, JSON responses — works on serverless).
//
// A developer connects their own Claude (Claude Code) with:
//   claude mcp add --transport http maac0 <PUBLIC_URL>/api/mcp --header "Authorization: Bearer maac0_…"
// The key comes from "Connect with Claude" on their product in the product portal. It is the ONLY way in: no
// cookies, so this route sits outside the cookie/CSRF checks. Every tool works on the key's ONE product.
import express, { Router } from 'express';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Media } from '../models/index.js';
import { mcpLimiter } from '../middleware/rateLimits.js';
import { authenticateClaudeKey } from '../lib/projects.js';
import { appUrl } from '../lib/accountTokens.js';
import { storeImage } from '../lib/storage.js';
import { audit } from '../lib/audit.js';
import { productFormSchema, emptyParts, PART_LABELS } from '../lib/productForm.js';
import { formFor, saveDraft, sendForReview, submissionOut, isUpdate } from './admin/portal.js';

const r = Router();
const VIA = ' via Claude';
const MAX_PICTURE_MB = 5;
const PICTURE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml' };
const STATUS_WORDS = { draft: 'Hidden (draft): not on the website yet', published: 'Live on the website', archived: 'Archived (hidden)' };

const rpcError = (res, status, message) => res.status(status).json({ jsonrpc: '2.0', error: { code: -32001, message }, id: null });

/* ---------------- key check (Bearer only) ---------------- */
async function requireKey(req, res, next) {
  const m = /^Bearer\s+(\S+)\s*$/i.exec(req.get('authorization') || '');
  const ctx = m ? await authenticateClaudeKey(m[1]) : null;
  if (!ctx) {
    res.set('WWW-Authenticate', 'Bearer realm="maac0"');
    return rpcError(res, 401, 'This MAAC0 key does not work. It may have been turned off or replaced. Open your product in MAAC0, use “Connect with Claude” to make a new key, and run the new command.');
  }
  req.user = ctx.user;
  req.claude = ctx;
  next();
}

r.use(mcpLimiter, requireKey, express.json({ limit: '8mb' }), (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

/* ---------------- what Claude is told ---------------- */
export const GUIDANCE = [
  'Read the code in the current folder first: README, package.json, config, content, brand, pricing and FAQ files, and any docs folder. Use what the project really says.',
  'Write a COMPLETE, long, persuasive product page, not a short summary. Fill as many parts of the form as the code honestly supports: the problem and how the product solves it, who it is for, features, feature deep dives, results for the customer, what makes it different, a comparison, how it works, technical details & security, works with, video and FAQ.',
  'Aim for about 6 to 9 features, 3 to 5 feature deep dives, 3 to 5 "what makes it different" points, a comparison table, and 8 to 12 questions in the FAQ.',
  'Dig into the code for real facts: integrations and services in package.json, SDKs, API clients and config (works with); security practices such as sign-in, roles, encryption, rate limits, validation and audit logs (technical details & security); the tech it runs on; and real use cases from the README, docs, routes and screens (who it is for).',
  'Write real customer-facing copy in plain words: what the product does, who it is for and why it helps. Not developer notes, not technical jargon.',
  'NEVER send placeholder numbers, testimonials or prices. If a number, price, statistic or customer quote is not real and confirmed in the project, leave it out.',
  'NEVER invent numbers, customer quotes, prices or claims about competitors. In the comparison, compare with "the old way" (spreadsheets, email, doing it by hand) or a generic alternative; never name a competitor with a claim you cannot prove.',
  'Leave a part empty rather than make it up. When you show the draft, tell the developer which parts you left empty and why (for example: "Pricing: no prices in the code").',
  'NEVER send secrets or environment values: no API keys, passwords, tokens, .env contents, database addresses or internal-only links.',
  'Show the draft to the developer and get their OK before saving it with maac0_save_draft. Ask again before maac0_send_for_review.',
  'Pictures: only real screenshots or the real logo from the project. Upload each with maac0_upload_picture and use the url it returns.',
  'Links must be full links starting with https:// (or a page on the MAAC0 website starting with /).',
];
/** Extra guidance when the product already had an approved form or is live: this is an update. */
export const UPDATE_GUIDANCE = [
  'This is an UPDATE of a product that is already on the website. Start from currentForm (what is on the website now).',
  'Change only what the code shows has changed (new features, removed features, new integrations, changed steps). Keep everything else exactly as it is.',
  'Keep wording a person has edited: if a text in currentForm reads differently from what you would write, leave it, unless the code shows it is now wrong.',
  'When sending for review, pass changeNote: a short summary of what changed and why, in plain words (for example: "Added the new Reports feature and two questions about exports. Removed the old Import step.").',
];
const NEEDS = [
  'name: the product name',
  'tagline: one sentence (about 10 to 20 words) saying what it does — required before sending for review',
  'description: a few short paragraphs (markdown) — who it is for, the problem it solves, why it is better',
  'maturity: "live" (customers can use it today), "beta", "coming_soon" or "internal"',
  'websiteUrl and demoUrl: full https:// links, if they exist',
  'logo and coverImage: picture urls from maac0_upload_picture',
  'screenshots: [{ image, caption }] — 3 to 6 real screenshots',
  'features: [{ icon (one emoji, optional), title, description }] — 3 to 6 main features',
  'steps: [{ title, description }] — how it works, 3 to 5 steps',
  'faq: [{ question, answer }] — common questions customers ask',
  'banner: { heading, body } and cta: { primary: { label, url }, secondary: { label, url } } — the closing call to action',
  'tags: a few search keywords',
  'Optional parts for a long, rich page (fill what the code honestly supports; leave the rest empty):',
  'problem: { heading, problem (one paragraph: the pain before the product), solution (how the product solves it, markdown), image, imageAlt }',
  'audiences: [{ icon, title, description }] — who it is for: types of customers or use cases, 3 to 6',
  'deepDives: [{ heading, body (a paragraph), bullets (up to 5 short points), image, imageAlt }] — 3 to 5 closer looks at the main features; pictures alternate sides',
  'benefits: [{ title, description }] — results for the customer (outcomes such as "Less time on admin", not features), 3 to 8',
  'differentiators: [{ icon, title, description }] — what makes it different, 3 to 6 points (shown as "Why <product>")',
  'comparison: { heading, intro, columns: ["", "The old way", "<Product>"], rows: [["Works on phones", "No", "Yes"], …] } — the first column holds what is compared; use Yes / No or a few words. No competitor names with claims you cannot prove',
  'stats: [{ value, label, source }] — ONLY real, checkable numbers with their source; otherwise leave empty',
  'integrations: [{ name, description, logo, url }] — tools and services it works with (from package.json, SDKs, config)',
  'specs: [{ label, value }] — technical details & security, e.g. { label: "Sign-in", value: "Email and password, with sessions that expire" }',
  'pricing: [{ name, price, period, description, features[], highlighted }] — ONLY real prices from the project; otherwise leave empty',
  'testimonials: [{ quote, author, role, company }] — ONLY real quotes the customer agreed to share; otherwise leave empty',
  'video: { url, caption } — a link to a real product video (YouTube, Vimeo or a video file)',
];

const text = (obj) => ({ content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2) }] });
const fail = (message) => ({ content: [{ type: 'text', text: message }], isError: true });

/** Plain message for any error a tool hits. */
function explain(err) {
  if (err instanceof z.ZodError) {
    const lines = err.issues.map((i) => `- ${i.path.join('.') || 'form'}: ${i.message}`);
    return `Some fields need fixing before this can be saved:\n${lines.join('\n')}`;
  }
  if (err?.statusCode && err.statusCode < 500) return err.message;
  console.error('[mcp] tool failed:', err?.message);
  return 'Something went wrong on the MAAC0 website. Please try again in a minute.';
}
const safely = (fn) => async (args) => {
  try {
    return await fn(args || {});
  } catch (err) {
    return fail(explain(err));
  }
};

/* ---------------- the tools (all on the key's one product) ---------------- */
function buildServer(req) {
  const { product } = req.claude;
  const portalLink = `${appUrl(req)}/admin/my-products/${product._id}`;
  const server = new McpServer(
    { name: 'maac0', version: '1.0.0' },
    {
      instructions:
        `You are connected to the MAAC0 website for ONE product: ${product.name}. Start with maac0_project_info. Read the project in the ` +
        'current folder and write a complete, long, persuasive product page with real customer-facing copy: fill every part the code ' +
        'honestly supports, and leave a part empty rather than make it up. Upload real pictures with maac0_upload_picture, show the draft ' +
        'to the developer (say which parts are empty and why) and save it with maac0_save_draft only after they say OK. Never invent ' +
        'numbers, customer quotes, prices or competitor claims, and never send secrets or environment values. For an update, change only ' +
        'what the code shows has changed and explain it in changeNote. Nothing goes on the website until the MAAC0 team approves it.',
    },
  );

  server.registerTool(
    'maac0_project_info',
    {
      title: 'About this MAAC0 project',
      description: `Start here. Shows the product this connection is for (${product.name}), its review status, what MAAC0 needs, the form as it is now, and how to fill it in well.`,
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    safely(async () => {
      const s = submissionOut(product.submission, product);
      const update = isUpdate(product);
      const currentForm = await formFor(product);
      return text({
        product: { name: product.name, onTheWebsite: STATUS_WORDS[product.status] || product.status, stage: product.maturity },
        isUpdate: update,
        reviewStatus: s.label,
        ...(s.note && { changesRequested: s.note }),
        canSaveDraft: s.status !== 'submitted',
        ...(s.status === 'submitted' && { locked: 'This is waiting for review. Ask the developer to use “Take back to make changes” in MAAC0 before saving again.' }),
        whatMaac0Needs: NEEDS,
        guidance: update ? [...UPDATE_GUIDANCE, ...GUIDANCE] : GUIDANCE,
        emptyParts: emptyParts(currentForm).map((k) => PART_LABELS[k]),
        currentForm,
        nextSteps: update
          ? [
              'Read the project and compare it with currentForm. Change only what the code shows has changed; keep the rest and any wording a person edited.',
              'Fill empty parts (emptyParts) only where the code gives real facts.',
              'Show the developer what you changed and which parts stay empty and why, and ask for their OK.',
              'maac0_save_draft with the full form.',
              'When the developer is happy: maac0_send_for_review with a short changeNote saying what changed.',
            ]
          : [
              'Read the project, then write the whole form: a complete, long page (start from currentForm and keep what is still right).',
              'Show it to the developer, say which parts you left empty and why, and ask for their OK.',
              'maac0_save_draft with the full form.',
              'When the developer is happy: maac0_send_for_review (a short changeNote is welcome).',
            ],
        portalLink,
      });
    }),
  );

  server.registerTool(
    'maac0_save_draft',
    {
      title: 'Save the draft',
      description:
        `Saves the whole form for ${product.name} as a draft, the same as “Save draft” in MAAC0. Nothing on the website changes. ` +
        'Send the full form every time (fields left out become empty). Only save after the developer has seen the draft and said OK. ' +
        'No placeholder numbers, testimonials or prices; no secrets or environment values.',
      inputSchema: { form: productFormSchema },
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    safely(async ({ form }) => {
      const res = await saveDraft(req, product, form, VIA);
      const f = res.form;
      return text({
        message: `Draft saved for ${product.name}. Nothing on the website changes yet. The developer can check it here: ${portalLink}. When they are happy, use maac0_send_for_review.`,
        reviewStatus: res.submission.label,
        saved: {
          features: f.features.length, deepDives: f.deepDives.length, differentiators: f.differentiators.length, audiences: f.audiences.length, benefits: f.benefits.length,
          comparisonRows: f.comparison.rows.length, steps: f.steps.length, faq: f.faq.length, screenshots: f.screenshots.length, integrations: f.integrations.length, specs: f.specs.length,
        },
        emptyParts: emptyParts(f).map((k) => PART_LABELS[k]),
        reminder: 'Tell the developer which parts are still empty and why.',
      });
    }),
  );

  server.registerTool(
    'maac0_upload_picture',
    {
      title: 'Upload a picture',
      description: `Uploads one real picture (screenshot or logo) from the project for ${product.name}. Send the file as base64. PNG, JPG, WebP, GIF, AVIF or SVG, up to ${MAX_PICTURE_MB} MB. Returns a url to put in the form (logo, coverImage or screenshots).`,
      inputSchema: {
        filename: z.string().trim().min(1).max(200).describe('File name with its extension, e.g. dashboard.png'),
        base64: z.string().min(1).describe('The file contents, base64-encoded'),
        alt: z.string().max(300).optional().describe('A short description of the picture'),
      },
    },
    safely(async ({ filename, base64, alt }) => {
      const ext = String(filename).toLowerCase().split('.').pop();
      if (!PICTURE_TYPES[ext]) return fail('Only pictures can be uploaded: PNG, JPG, WebP, GIF, AVIF or SVG.');
      const data = String(base64).replace(/^data:[^,]*,/, '').replace(/\s+/g, '');
      const buffer = Buffer.from(data, 'base64');
      if (!buffer.length) return fail('The picture is empty. Please send the file contents as base64.');
      if (buffer.length > MAX_PICTURE_MB * 1024 * 1024) return fail(`This picture is larger than ${MAX_PICTURE_MB} MB. Please use a smaller one.`);
      const stored = await storeImage({ buffer, originalname: filename, mimetype: PICTURE_TYPES[ext] });
      const doc = await Media.create({ ...stored, kind: 'image', originalName: filename.slice(0, 200), alt: String(alt || '').slice(0, 300), folder: 'product-teams', uploadedBy: req.user._id });
      await audit(req, 'upload', 'media', doc._id, `1 file to product-teams (${product.name}${VIA})`);
      return text({ url: doc.url, width: doc.width, height: doc.height, message: 'Uploaded. Use this url in the form.' });
    }),
  );

  server.registerTool(
    'maac0_send_for_review',
    {
      title: 'Send for review',
      description:
        `Sends ${product.name} to the MAAC0 team for review, the same as “Send for review” in MAAC0, and emails them. The form is then locked until they reply. ` +
        'Only do this when the developer says so. Leave out `form` to send the saved draft. Add `changeNote`: a short summary of what changed, in plain words (always for an update).',
      inputSchema: {
        form: productFormSchema.optional(),
        changeNote: z.string().max(1000).optional().describe('What changed, in a few plain sentences, for the reviewer. Up to 1000 characters.'),
      },
      annotations: { destructiveHint: false },
    },
    safely(async ({ form, changeNote }) => {
      const res = await sendForReview(req, product, form ?? (await formFor(product)), VIA, changeNote);
      return text({
        message: `${product.name} was sent for review. The MAAC0 team ${res.emailSent ? 'got an email' : 'will see it on their review list'}. The developer gets an email when it is approved or if something needs changing.`,
        reviewStatus: res.submission.label,
        portalLink,
      });
    }),
  );

  return server;
}

/* ---------------- HTTP: one fresh server + transport per request (stateless) ---------------- */
r.post('/', async (req, res) => {
  const server = buildServer(req);
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    transport.close();
    server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

// No server-to-client stream and no sessions in stateless mode.
r.all('/', (req, res) => {
  res.set('Allow', 'POST');
  rpcError(res, 405, 'Method not allowed.');
});

export default r;
