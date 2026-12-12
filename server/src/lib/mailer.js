import nodemailer from 'nodemailer';
import env from '../config/env.js';

let transport;
function getTransport() {
  if (transport) return transport;
  transport = env.smtp.host
    ? nodemailer.createTransport({
        host: env.smtp.host,
        port: env.smtp.port,
        secure: env.smtp.secure,
        auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
      })
    : nodemailer.createTransport({ jsonTransport: true }); // dev fallback: nothing is sent
  return transport;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export async function sendLeadNotification(lead, { recipients, productName, siteName, adminUrl }) {
  const to = [...new Set(recipients.filter(Boolean))];
  if (!to.length) return { skipped: true };
  const rows = [
    ['Name', lead.name],
    ['Email', lead.email],
    ['Phone', lead.phone],
    ['Company', lead.company],
    ['Designation', lead.designation],
    ['Product', productName],
    ['Enquiry type', lead.enquiryType],
    ['Source page', lead.sourcePage],
    ['Message', lead.message],
  ].filter(([, v]) => v);
  const info = await getTransport().sendMail({
    from: env.smtp.from,
    to,
    replyTo: lead.email,
    subject: `[${siteName}] New ${lead.enquiryType} enquiry from ${lead.name}`.replace(/[\r\n]/g, ' '),
    text: rows.map(([k, v]) => `${k}: ${v}`).join('\n') + `\n\nOpen in admin: ${adminUrl}`,
    html: `<table cellpadding="6">${rows
      .map(([k, v]) => `<tr><td><b>${esc(k)}</b></td><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`)
      .join('')}</table><p><a href="${esc(adminUrl)}">Open in admin</a></p>`,
  });
  if (!env.smtp.host && !env.isTest) console.log(`[mail:dev] SMTP not configured; lead notification for ${to.length} recipient(s) not sent.`);
  return info;
}

/* ------------------------------------------------------------------------------------------------
 * Account and product-portal emails. sendMail never throws: it answers { sent, reason } so callers can
 * show the link on screen when email is not set up or fails.
 * Under NODE_ENV=test every message is also kept in `outbox` (tests read it; nothing leaves the machine).
 * ---------------------------------------------------------------------------------------------- */
export const outbox = [];
export const mailConfigured = () => !!env.smtp.host;

export async function sendMail({ to, subject, text, html, replyTo }) {
  const list = [...new Set((Array.isArray(to) ? to : [to]).filter(Boolean))];
  if (!list.length) return { sent: false, reason: 'no_recipients' };
  const msg = { from: env.smtp.from, to: list, subject: String(subject).replace(/[\r\n]+/g, ' '), text, html, ...(replyTo && { replyTo }) };
  if (env.isTest) outbox.push({ ...msg, at: new Date() });
  if (!mailConfigured()) {
    if (!env.isTest) console.log(`[mail] SMTP not configured; "${msg.subject}" was not sent to ${list.length} recipient(s).`);
    return { sent: false, reason: 'not_configured' };
  }
  try {
    await getTransport().sendMail(msg);
    return { sent: true };
  } catch (e) {
    console.error('[mail] sending failed:', e.message);
    return { sent: false, reason: 'failed' };
  }
}

/** Plain, friendly email layout: a heading, paragraphs and one big button. */
function layout({ siteName, heading, paragraphs, button, footer }) {
  const p = (t) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:#2b302d">${t}</p>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f1f4ef;font-family:Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f4ef;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;padding:32px">
<tr><td>
<p style="margin:0 0 18px;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#5d6b62;font-weight:600">${esc(siteName)}</p>
<h1 style="margin:0 0 18px;font-size:22px;line-height:1.3;color:#202522">${esc(heading)}</h1>
${paragraphs.map((t) => p(esc(t).replace(/\n/g, '<br>'))).join('\n')}
${button ? `<p style="margin:24px 0"><a href="${esc(button.url)}" style="display:inline-block;background:#202522;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 24px;border-radius:999px">${esc(button.label)}</a></p>
<p style="margin:0 0 14px;font-size:12px;line-height:1.5;color:#5d6b62">If the button does not work, copy this link into your browser:<br><a href="${esc(button.url)}" style="color:#3d5c12;word-break:break-all">${esc(button.url)}</a></p>` : ''}
${footer ? `<p style="margin:22px 0 0;padding-top:16px;border-top:1px solid #e3e8e1;font-size:12px;line-height:1.5;color:#5d6b62">${esc(footer)}</p>` : ''}
</td></tr></table></td></tr></table></body></html>`;
  const text = [heading, '', ...paragraphs.flatMap((t) => [t, '']), ...(button ? [`${button.label}: ${button.url}`, ''] : []), ...(footer ? [footer] : [])].join('\n');
  return { html, text };
}

/** "TaskPilot", "TaskPilot and Ledgerly", "TaskPilot, Ledgerly and Shiftly". */
export const joinNames = (names = []) => (names.length <= 1 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

/** Extra lines for developers invited to a project: how to let their own Claude fill in the form. Never contains a key. */
const claudeSteps = (siteName, products) => [
  `After you choose your password, open ${products} and use “Connect with Claude”. It gives you one command to paste in a terminal in your project folder. Your own Claude (Claude Code) then reads your project and fills in the form for you. You check it and send it for review.`,
  `For your safety, we never send connection keys by email. You create your key yourself, inside ${siteName}, after signing in.`,
];

export function inviteEmail({ siteName, name, invitedBy, productNames = [], link, days = 7, claude = false }) {
  const products = joinNames(productNames);
  const subject = products ? `You've been invited to add ${products} to the ${siteName} website — Set your password` : `You've been invited to the ${siteName} website admin — Set your password`;
  return {
    subject,
    ...layout({
      siteName,
      heading: products ? `Add ${products} to the ${siteName} website` : `Welcome to the ${siteName} website admin`,
      paragraphs: [
        `Hello ${name},`,
        products
          ? `${invitedBy || 'Our team'} has invited you to tell us about ${products}. You fill in one simple form (what the product does, its main features, a few pictures and common questions) and send it to us. We check it and put it on the website.`
          : `${invitedBy || 'Our team'} has invited you to help manage the ${siteName} website.`,
        `First, choose your password with the button below. This link works once and for ${days} days.`,
        ...(claude && products ? claudeSteps(siteName, products) : []),
      ],
      button: { label: 'Set your password', url: link },
      footer: `If you did not expect this email, you can ignore it. Nobody can use your account until a password is chosen with this link.`,
    }),
  };
}

/** A developer who already has an account was added to a project. */
export function projectAddedEmail({ siteName, name, invitedBy, productName, link }) {
  return {
    subject: `You've been added to ${productName} on the ${siteName} website`,
    ...layout({
      siteName,
      heading: `Add ${productName} to the ${siteName} website`,
      paragraphs: [
        `Hello ${name},`,
        `${invitedBy || 'Our team'} has asked you to tell us about ${productName}. You fill in one simple form and send it to us. We check it and put it on the website.`,
        ...claudeSteps(siteName, productName).map((t) => t.replace('After you choose your password, open', 'Sign in, open')),
      ],
      button: { label: `Open ${productName}`, url: link },
    }),
  };
}

export function resetEmail({ siteName, name, link }) {
  return {
    subject: `Choose a new password for the ${siteName} website`,
    ...layout({
      siteName,
      heading: 'Choose a new password',
      paragraphs: [`Hello ${name},`, 'Someone (hopefully you) asked to choose a new password for your account. Use the button below. The link works once and for 1 hour.'],
      button: { label: 'Choose a new password', url: link },
      footer: 'If you did not ask for this, you can ignore this email. Your password stays the same.',
    }),
  };
}

export function submittedEmail({ siteName, productName, byName, link, isUpdate = false, changeNote = '' }) {
  return {
    subject: isUpdate ? `${productName}: an update is waiting for your review` : `${productName}: new details are waiting for your review`,
    ...layout({
      siteName,
      heading: isUpdate ? `An update to ${productName} is waiting for review` : `${productName} is waiting for review`,
      paragraphs: [
        isUpdate ? `${byName} from the ${productName} team has sent an update for the product page.` : `${byName} from the ${productName} team has sent new details for the product page.`,
        ...(changeNote ? [`What changed, in their words: ${changeNote}`] : []),
        'Open the review to compare them with what is on the website now, then approve them or ask for changes.',
      ],
      button: { label: 'Open the review', url: link },
    }),
  };
}

export function approvedEmail({ siteName, productName, name, link, live }) {
  return {
    subject: `Your changes to ${productName} were approved`,
    ...layout({
      siteName,
      heading: `Your changes to ${productName} were approved`,
      paragraphs: [
        `Hello ${name},`,
        live ? `Thank you! We approved your changes and they are now on the ${productName} page.` : `Thank you! We approved your changes. We are giving the ${productName} page a final check before it changes on the website.`,
        'You can send more changes at any time from your product page.',
      ],
      button: { label: 'Open my products', url: link },
    }),
  };
}

export function changesRequestedEmail({ siteName, productName, name, note, link }) {
  return {
    subject: `${productName}: please make a few changes`,
    ...layout({
      siteName,
      heading: `A few changes are needed for ${productName}`,
      paragraphs: [`Hello ${name},`, 'Thank you for sending your product details. Before we can put them on the website, please look at this note from our team:', note, 'Open your product, make the changes and send it for review again.'],
      button: { label: 'Open my product', url: link },
    }),
  };
}
