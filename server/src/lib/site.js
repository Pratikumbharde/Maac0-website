import { SiteSettings, Navigation } from '../models/index.js';

export async function getSettings() {
  return (await SiteSettings.findOne({ key: 'site' }).lean()) || (await SiteSettings.create({ key: 'site' })).toObject();
}

export async function getNavigation() {
  return (await Navigation.findOne({ key: 'main' }).lean()) || { header: [], headerCta: {}, footer: [] };
}

/** Public-safe settings (internal notification addresses stripped). */
export function publicSettings(s) {
  // eslint-disable-next-line no-unused-vars
  const { leadNotifyEmails, __v, ...rest } = s;
  return rest;
}
