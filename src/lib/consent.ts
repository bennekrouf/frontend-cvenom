// Whether the visitor has agreed to the one thing in this app that needs
// agreeing to: the Meta advertising pixel.
//
// Plausible, which does the rest of the measuring here, sets no cookie and
// collects no personal data, so it needs no consent and is deliberately not
// gated on this. Only the pixel is.
//
// Swiss nLPD and the GDPR both want prior, active consent before a tracker
// that sends personal data to a third country starts running — not a notice
// that it already is. So nothing here loads anything; it only records an
// answer, and `meta-pixel.ts` asks it before acting.
//
// There is deliberately no "legitimate interest" path and no pre-ticked
// anything. Refusing is one click, the same as accepting, and the refusal is
// stored so it is not asked again.
//
// The key is the studio's own. studio.cvenom.com and cvenom.com are separate
// origins and do not share localStorage, so someone who answers on the
// marketing site is asked again here. That is correct, not a bug: consent is
// per-controller-per-context, and the two sites load the pixel for different
// reasons. Do not try to carry the decision across in a URL parameter.

export type Consent = 'granted' | 'denied';

const STORAGE_KEY = 'cvenom.studio.consent.ads';

/**
 * Bumped when what we would load changes. An old `granted` then stops
 * counting and the banner asks again, because consent was given to a
 * different set of trackers than the one we now want to run.
 */
const VERSION = 1;

interface Stored {
  v: number;
  value: Consent;
  at: string;
}

/** `null` when they have not answered, or answered an older version. */
export function getConsent(): Consent | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    if (stored.v !== VERSION) return null;
    return stored.value === 'granted' || stored.value === 'denied' ? stored.value : null;
  } catch {
    // Private mode, disabled storage, or something else wrote the key.
    // Unanswered is the safe reading: it leads to asking, never to loading.
    return null;
  }
}

export function setConsent(value: Consent): void {
  if (typeof window === 'undefined') return;
  try {
    const stored: Stored = { v: VERSION, value, at: new Date().toISOString() };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  } catch {
    // Not storable: the choice holds for this page only. Still honoured,
    // because listeners below are told regardless.
  }
  notify(value);
}

/**
 * Forget the answer, so the banner asks again. Does not unload a pixel
 * already running — only a reload can do that.
 */
export function clearConsent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing stored to begin with.
  }
  notify(null);
}

/**
 * Let the visitor change their answer: forget it so the banner asks again.
 * After a "granted" the pixel is already running in this page and only a
 * reload removes it, so the page is reloaded; the banner then shows.
 */
export function reopenConsent(): void {
  if (typeof window === 'undefined') return;
  const wasGranted = getConsent() === 'granted';
  clearConsent();
  if (wasGranted) window.location.reload();
}

// ── Store, for useSyncExternalStore ───────────────────────────────────────
//
// An external store is exactly what this is: the answer lives in
// localStorage, not in React, and it changes from a click. Reading it in an
// effect and calling setState would make the first paint a lie and then
// correct it, which is both a cascading render and a visible flash.

type Listener = () => void;
const listeners = new Set<Listener>();

/** Cached so `getSnapshot` is cheap and returns a stable value between
 *  changes — React calls it on every render. `undefined` means "not read
 *  yet". */
let snapshot: Consent | null | undefined;

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The current answer, for a render on the client. */
export function getSnapshot(): Consent | null {
  if (snapshot === undefined) snapshot = getConsent();
  return snapshot;
}

/**
 * What the server renders with: unknown, because the server cannot see the
 * visitor's storage. The banner draws nothing for it, so the markup it sends
 * is the same for everyone and nothing flashes on the way to the truth.
 */
export function getServerSnapshot(): Consent | null | undefined {
  return undefined;
}

function notify(value: Consent | null): void {
  snapshot = value;
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // One bad listener must not stop the others, or the banner.
    }
  }
}

/**
 * The pixel id, or `undefined` when none is configured.
 *
 * Everything keys off this: with no id there is nothing to load, so no
 * consent is needed and the banner never appears. A site that shows a cookie
 * banner while setting no cookies is just a worse site.
 *
 * Note this is inlined at build time, not read at runtime — it has to be in
 * the environment when `next build` runs, not only when the server starts.
 */
export function adsPixelId(): string | undefined {
  const id = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim();
  return id ? id : undefined;
}
