import { Linking, Platform } from 'react-native';

/**
 * Public pages the stores require the app to link to. They live on the
 * website (mobile/public/*.html is copied into the web build), so one
 * edit there updates every installed app.
 */
const LIVE_SITE_URL = 'https://carwash.villacode.site';

// While developing on the web (localhost), open the pages this dev server
// serves from public/, so a policy edit can be checked before it's deployed.
// Installed apps and the production website always use the live site.
export const SITE_URL =
  __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.origin
    : LIVE_SITE_URL;

export const LINKS = {
  privacy: `${SITE_URL}/privacy.html`,
  terms: `${SITE_URL}/terms.html`,
  support: `${SITE_URL}/support.html`,
  deleteAccount: `${SITE_URL}/delete-account.html`,
  refunds: `${SITE_URL}/refunds.html`,
  console: SITE_URL,
} as const;

/** Opens a page in the browser; on the website, in a new tab. */
export function openLink(url: string): void {
  if (Platform.OS === 'web') {
    window.open(url, '_blank', 'noopener');
    return;
  }
  Linking.openURL(url).catch(() => {});
}
