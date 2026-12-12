import { SiteSettings, Navigation } from '../models/index.js';
import { withDefaults } from './siteDefaults.js';

/** Settings with defaults applied for every editable copy/design key. */
export async function getSettings() {
  const doc = (await SiteSettings.findOne({ key: 'site' }).lean()) || (await SiteSettings.create({ key: 'site' })).toObject();
  return withDefaults(doc);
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
