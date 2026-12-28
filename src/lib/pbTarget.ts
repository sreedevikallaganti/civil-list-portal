// lib/pbTarget.ts — which PocketBase address the server talks to (server only).
//
// POCKETBASE_URL (or NEXT_PUBLIC_POCKETBASE_URL) is the main address, e.g. the office network one.
// POCKETBASE_FALLBACK_URL is used while the main one can't be reached, e.g. the public
// https://civillist-api.brihaspathi.in — both must point at the SAME PocketBase (same data).
// Every 30 s at most, /api/health of the main address is checked again, so the app goes
// back to it on its own once it's reachable.

const clean = (u?: string) => (u || '').trim().replace(/\/+$/, '');
const primaryURL = () => clean(process.env.POCKETBASE_URL || process.env.NEXT_PUBLIC_POCKETBASE_URL);
const fallbackURL = () => clean(process.env.POCKETBASE_FALLBACK_URL);

const RECHECK_MS = 30_000;
const PROBE_TIMEOUT_MS = 2_500;

let active = '';
let checkedAt = 0;
let pending: Promise<string> | null = null;

async function reachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(`${url}/api/health`, { cache: 'no-store', signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
    return res.ok;
  } catch {
    return false;
  }
}

/** The address to use right now — checks reachability at most every 30 s. */
export async function resolvePbURL(): Promise<string> {
  const primary = primaryURL();
  const fallback = fallbackURL();
  if (!fallback || fallback === primary) return primary; // no fallback set up — nothing to choose
  if (active && Date.now() - checkedAt < RECHECK_MS) return active;
  pending ??= (async () => {
    let next = primary;
    if (!(await reachable(primary)) && (await reachable(fallback))) next = fallback;
    if (next !== active && active) console.warn(`[pocketbase] switching to ${next === primary ? 'the main' : 'the fallback'} address: ${next}`);
    active = next;
    checkedAt = Date.now();
    return next;
  })().finally(() => { pending = null; });
  return pending;
}

/** The last chosen address, without waiting (starts a background check when one is due). */
export function currentPbURL(): string {
  void resolvePbURL();
  return active || primaryURL();
}

/** A request to `url` failed to connect — check again on the next request instead of in 30 s. */
export function reportPbUnreachable(url: string) {
  if (url === active) checkedAt = 0;
}

/** The other address, for retrying a request that couldn't connect ('' when there is none). */
export function otherPbURL(url: string): string {
  const primary = primaryURL();
  const fallback = fallbackURL();
  if (!fallback || fallback === primary) return '';
  return url === primary ? fallback : primary;
}
