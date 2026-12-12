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
