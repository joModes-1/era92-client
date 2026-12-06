import { Linking, Platform } from 'react-native';

/**
 * Opening a payment page (when Flutterwave asks for one) so the customer
 * comes back to the app. Most mobile-money payments need no page at all:
 * the customer approves a prompt on their phone.
 *
 * It used to open in the phone's browser with nothing to bring the person
 * back: they finished paying and were left on a web page. Now it opens in
 * an in-app browser session that waits for our own link (carwash92://…).
 * The server's payment return page redirects to that link, which closes the
 * browser and resolves here, so the screen can check the payment at once.
 *
 * expo-web-browser is a native module. A phone running a build from before
 * it was added (reached by an over-the-air update) doesn't have it, so it is
 * loaded defensively and those phones keep the old open-in-browser
 * behaviour instead of crashing.
 */
let WebBrowser: typeof import('expo-web-browser') | null = null;
try {
  if (Platform.OS !== 'web') WebBrowser = require('expo-web-browser');
} catch {
  WebBrowser = null;
}

/** The link the server sends the customer back to (see app.json `scheme`). */
export const PAYMENT_RETURN_URL = 'carwash92://payment-return';

/** Whether this device can be brought back automatically. */
export function canReturnToApp(): boolean {
  return WebBrowser !== null;
}

/**
 * Opens the checkout. Resolves when the customer is back in the app —
 * 'returned' when the server's return page sent them, 'closed' when they shut
 * the browser themselves, 'opened' where we can't tell (web, older builds).
 * Rejects only if the page could not be opened at all.
 */
export async function openPaymentPage(url: string): Promise<'returned' | 'closed' | 'opened'> {
  if (!WebBrowser) {
    await Linking.openURL(url);
    return 'opened';
  }
  // Ephemeral: no shared browser cookies, and on iOS it skips the
  // "wants to use … to sign in" prompt, which reads wrong for a payment.
  const r = await WebBrowser.openAuthSessionAsync(url, PAYMENT_RETURN_URL, { preferEphemeralSession: true });
  return r.type === 'success' ? 'returned' : 'closed';
}
