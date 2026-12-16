// The Meta advertising pixel, loaded only after the visitor has agreed.
//
// This is an authenticated app holding people's CVs, so the rules here are
// stricter than on the marketing site:
//
//   1. Nothing is injected, and no `fbq` call is queued, before `getConsent()`
//      says 'granted'. The snippet Meta hands out creates `window.fbq` and
//      buffers calls *before* the script arrives, so queueing early and
//      loading late would still send everything the moment it does.
//   2. No event carries personal data. No CV content, no name, email, phone,
//      job title, employer, profile id, document id or filename goes into
//      any parameter. `Purchase` carries `value` and `currency` and nothing
//      else; `CompleteRegistration` carries nothing at all.
//   3. **Every event ships the current URL.** fbevents reads
//      `document.location` itself and sends it as `dl` on every call — there
//      is no parameter that overrides it. So sanitising what *we* pass is
//      not enough; the guard has to be on sending at all. See `sendable()`.
//
// Rule 3 is the one that bites. `/editor?profile=<name>` puts a person's
// name in the URL (FileEditor writes it there with router.replace so a
// refresh restores the profile), and `/lab/preview?key=<secret>` puts an
// access key there. A plain `fbq('track', 'PageView')` on either page hands
// that to Meta. Nothing is sent from a URL we have not cleared.

import { adsPixelId, getConsent } from './consent';

type Fbq = {
  (...args: unknown[]): void;
  queue?: unknown[];
  loaded?: boolean;
  version?: string;
  push?: unknown;
  callMethod?: (...args: unknown[]) => void;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const SCRIPT_ID = 'meta-pixel';

// ── The URL guard ─────────────────────────────────────────────────────────

/**
 * Path prefixes (locale stripped) nothing is ever sent from.
 *
 * `/lab` is gated by `?key=<secret>`; `/admin` and `/bd` are internal pages
 * whose paths and parameters are nobody's business but ours. These are
 * blocked on the path alone, before the query is even looked at.
 */
const BLOCKED_PREFIXES = ['/lab', '/admin', '/bd'];

/**
 * Query parameters known to hold nothing personal.
 *
 * Anything else — `profile`, `key`, `ref`, or whatever gets added next year
 * — blocks the send. An allowlist is the only safe direction here: a
 * blocklist silently fails open the day someone adds a parameter.
 */
const ALLOWED_QUERY_KEYS = new Set(['subscribed']);

/** Strip a leading `/en`, `/fr` or `/de` so prefixes can be matched once. */
function withoutLocale(pathname: string): string {
  const stripped = pathname.replace(/^\/(en|fr|de)(?=\/|$)/, '');
  return stripped === '' ? '/' : stripped;
}

/**
 * Whether the current URL is safe to hand to Meta.
 *
 * Exported so it can be tested and so a caller can see why its event went
 * nowhere.
 */
export function sendable(url: URL = new URL(window.location.href)): boolean {
  const path = withoutLocale(url.pathname);
  if (BLOCKED_PREFIXES.some((p) => path === p || path.startsWith(p + '/'))) return false;
  for (const key of url.searchParams.keys()) {
    if (!ALLOWED_QUERY_KEYS.has(key)) return false;
  }
  return true;
}

/** Whether `load` has already run to completion in this page. */
function alreadyLoaded(): boolean {
  return typeof document !== 'undefined' && !!document.getElementById(SCRIPT_ID);
}

/** The four conditions every event shares. Keeps each `track*` honest. */
function ready(): boolean {
  if (typeof window === 'undefined') return false;
  if (getConsent() !== 'granted') return false;
  if (!alreadyLoaded()) return false;
  return sendable();
}

/**
 * Inject the pixel. Sends nothing itself: the first PageView is `pageView()`.
 *
 * Safe to call repeatedly: the second call does nothing. Does nothing at all
 * without consent or without a configured id, so callers do not have to
 * check. The script is injected even on a blocked URL — it sends nothing by
 * itself, only what we ask it to.
 */
export function load(): void {
  if (typeof window === 'undefined') return;
  const id = adsPixelId();
  if (!id) return;
  if (getConsent() !== 'granted') return;
  if (alreadyLoaded()) return;

  // Meta's standard snippet, written out rather than eval'd from a string so
  // it is reviewable and so no inline script is needed in the CSP.
  const fbq: Fbq = function (...args: unknown[]) {
    const f = window.fbq as Fbq;
    if (f.callMethod) {
      f.callMethod(...args);
    } else {
      f.queue?.push(args);
    }
  } as Fbq;
  fbq.queue = [];
  fbq.loaded = true;
  fbq.version = '2.0';
  window.fbq = window.fbq ?? fbq;
  window._fbq = window._fbq ?? window.fbq;

  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);

  // `init` alone sends nothing. The PageView goes through the same guard as
  // everything else.
  // Meta's script sends events of its own by default: it listens for clicks
  // and reports the button text, and it reads page metadata. Every one of
  // them carries the page URL, so `sendable()` cannot gate them — they must
  // be off before `init`. Only the events this file sends are wanted.
  // (Automatic advanced matching of form fields is a setting of the pixel in
  // Events Manager, not of this snippet: keep it off there too.)
  window.fbq('set', 'autoConfig', false, id);
  window.fbq('init', id);
  // No PageView here: the banner sends it through `pageView()` right after,
  // so a returning visitor, an acceptance and a navigation each count once.
}

/**
 * A page view for a client-side navigation. The app router does not reload
 * the document, so without this every visit counts as one page. Withheld on
 * a URL that carries anything of the user's.
 */
export function pageView(): void {
  if (!ready()) return;
  window.fbq?.('track', 'PageView');
}

/**
 * A completed signup. Standard `CompleteRegistration`, with no parameters —
 * not the method, not the provider, and certainly not who it was.
 *
 * Fired by `signInWithGoogle` itself on a genuinely new account only, so
 * every place that offers sign-in counts it once, and a returning user
 * signing in again is not counted as a registration.
 */
export function trackSignup(): void {
  if (!ready()) return;
  window.fbq?.('track', 'CompleteRegistration');
}

/**
 * A completed credit purchase, with the amount actually charged.
 *
 * Called after the server has confirmed the payment, not when the button is
 * pressed — a card that is declined after `confirmPayment` must not show up
 * as revenue. `value` and `currency` are the only parameters: no order id,
 * no transaction id, no credit balance, nothing identifying the buyer.
 */
export function trackPurchase(value: number, currency: string): void {
  if (!ready()) return;
  if (!Number.isFinite(value) || value <= 0) return;
  window.fbq?.('track', 'Purchase', {
    value,
    currency: currency.toUpperCase(),
  });
}
