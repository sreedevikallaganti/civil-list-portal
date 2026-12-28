import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const MAIN = 'http://10.0.0.1:8091';
const FALLBACK = 'https://pb.example.in';

/* fresh module state per test (the chosen address is cached inside it) */
async function load(up: Record<string, boolean>) {
  vi.resetModules();
  vi.stubGlobal('fetch', vi.fn(async (u: string) => {
    const base = Object.keys(up).find((b) => u.startsWith(b));
    if (!base || !up[base]) throw new TypeError('fetch failed');
    return new Response('{}', { status: 200 });
  }));
  return import('../pbTarget');
}

describe('pbTarget', () => {
  beforeEach(() => {
    process.env.NEXT_PUBLIC_POCKETBASE_URL = MAIN;
    process.env.POCKETBASE_FALLBACK_URL = FALLBACK + '/';
    delete process.env.POCKETBASE_URL;
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('uses the main address while it is reachable', async () => {
    const m = await load({ [MAIN]: true, [FALLBACK]: true });
    expect(await m.resolvePbURL()).toBe(MAIN);
  });

  it('uses the fallback while the main address is down', async () => {
    const m = await load({ [MAIN]: false, [FALLBACK]: true });
    expect(await m.resolvePbURL()).toBe(FALLBACK);
    expect(m.currentPbURL()).toBe(FALLBACK);
  });

  it('stays on the main address when both are down', async () => {
    const m = await load({ [MAIN]: false, [FALLBACK]: false });
    expect(await m.resolvePbURL()).toBe(MAIN);
  });

  it('goes back to the main address once it is reachable again', async () => {
    const up = { [MAIN]: false, [FALLBACK]: true };
    const m = await load(up);
    expect(await m.resolvePbURL()).toBe(FALLBACK);
    up[MAIN] = true;
    m.reportPbUnreachable(FALLBACK); // forces the next request to check again
    expect(await m.resolvePbURL()).toBe(MAIN);
  });

  it('never probes without a fallback configured', async () => {
    delete process.env.POCKETBASE_FALLBACK_URL;
    const m = await load({});
    expect(await m.resolvePbURL()).toBe(MAIN);
    expect(fetch).not.toHaveBeenCalled();
    expect(m.otherPbURL(MAIN)).toBe('');
  });

  it('offers the other address for a retry', async () => {
    const m = await load({ [MAIN]: true, [FALLBACK]: true });
    expect(m.otherPbURL(MAIN)).toBe(FALLBACK);
    expect(m.otherPbURL(FALLBACK)).toBe(MAIN);
  });
});
