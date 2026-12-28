// app/pb/[...path]/route.ts — the browser's way to PocketBase (same origin, so no CORS).
//
// Used to be a plain rewrite in next.config.ts; a rewrite can only ever go to one address,
// so this forwards to the main PocketBase and, when it can't be reached, to
// POCKETBASE_FALLBACK_URL (lib/pbTarget). Responses — including the realtime event
// stream — are passed through as they come.
import type { NextRequest } from 'next/server';
import { otherPbURL, reportPbUnreachable, resolvePbURL } from '@/lib/pbTarget';

export const dynamic = 'force-dynamic';

/* headers that belong to this hop only */
const HOP = ['host', 'connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'proxy-connection', 'te', 'trailer'];

async function forward(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const target = `/${path.map(encodeURIComponent).join('/')}${req.nextUrl.search}`;

  const headers = new Headers(req.headers);
  for (const h of HOP) headers.delete(h);
  headers.delete('accept-encoding'); // let fetch handle compression; the body is passed on decoded

  /* the body is read once, so a request that couldn't connect can be sent to the other address */
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const body = hasBody ? await req.arrayBuffer() : undefined;

  const send = (base: string) => fetch(`${base}${target}`, {
    method: req.method,
    headers,
    body,
    redirect: 'manual',
    cache: 'no-store',
    signal: req.signal,
  });

  let base = await resolvePbURL();
  if (!base) return Response.json({ message: 'POCKETBASE_URL is not set in .env.local' }, { status: 500 });
  let res: Response;
  try {
    res = await send(base);
  } catch (err) {
    if (req.signal.aborted) throw err; // the browser went away (e.g. closed the realtime stream)
    reportPbUnreachable(base);
    const other = otherPbURL(base);
    if (!other) {
      return Response.json({
        message: `Cannot reach PocketBase at ${base}${process.env.POCKETBASE_FALLBACK_URL ? '' : ' (no POCKETBASE_FALLBACK_URL set — restart the server after adding it to .env.local)'}.`,
      }, { status: 502 });
    }
    base = other;
    try {
      res = await send(base);
    } catch {
      reportPbUnreachable(base);
      return Response.json({ message: `Cannot reach PocketBase at either address (${other} or ${otherPbURL(other)}).` }, { status: 502 });
    }
  }

  const out = new Headers(res.headers);
  out.delete('content-encoding'); // fetch already decoded the body
  out.delete('content-length');
  for (const h of HOP) out.delete(h);
  if ((out.get('content-type') || '').includes('text/event-stream')) {
    out.set('Cache-Control', 'no-cache, no-transform'); // keep the realtime stream unbuffered
    out.set('X-Accel-Buffering', 'no');
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}

export { forward as GET, forward as POST, forward as PUT, forward as PATCH, forward as DELETE, forward as HEAD, forward as OPTIONS };
