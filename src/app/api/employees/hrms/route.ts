// app/api/employees/hrms/route.ts — the HRMS employee list for the Employees directory and the
// meeting form, cleaned up by lib/hrmsEmployees (merged department spellings, tidy names).
// Read-only: employees are maintained in the HRMS. Signed-in users only; date of birth is never sent.
//   POST {}               → { employees, fetchedAt }
//   POST { fresh: true }  → skip the 5-minute cache (admins; at most once a minute)
// The HRMS list is one organisation's staff: with HRMS_ORG_ID (or MAIL_ORG_ID) set, only members of
// that organisation get it — everyone else gets an empty list.
import { NextRequest, NextResponse } from 'next/server';
import { orgOfRequest, requireUser } from '@/lib/serverAuth';
import { roleOf } from '@/lib/roles';
import { hrmsOrgId } from '@/lib/mailOrg';
import { mapHrmsEmployees, type EmployeeRecord, type HrmsEmployee } from '@/lib/hrmsEmployees';

export const runtime = 'nodejs';

const HRMS_URL = () => (process.env.HRMS_EMPLOYEES_URL || 'https://hrms.brihaspathi.in/api/locationtracking/employees').trim();
const CACHE_MS = 5 * 60_000;
const FRESH_MIN_MS = 60_000; // a forced refresh still waits at least this long between HRMS calls
let cache: { at: number; employees: EmployeeRecord[] } | null = null;

export async function POST(req: NextRequest) {
  const user = await requireUser(req, 'viewer');
  if (user instanceof NextResponse) return user;
  const owner = hrmsOrgId();
  if (owner && orgOfRequest(req, user) !== owner) {
    return NextResponse.json({ employees: [], fetchedAt: Date.now(), notYourOrg: true });
  }
  const { fresh: askedFresh = false } = await req.json().catch(() => ({}));
  // only admins may skip the cache, and never more than once a minute
  const fresh = !!askedFresh && roleOf(user) === 'admin' && !(cache && Date.now() - cache.at < FRESH_MIN_MS);

  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) {
    return NextResponse.json({ employees: cache.employees, fetchedAt: cache.at });
  }
  try {
    const res = await fetch(HRMS_URL(), { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    const body = await res.json().catch(() => null);
    if (!res.ok || !Array.isArray(body?.data)) throw new Error(`HRMS answered ${res.status}`);
    cache = { at: Date.now(), employees: mapHrmsEmployees(body.data as HrmsEmployee[]).records };
    return NextResponse.json({ employees: cache.employees, fetchedAt: cache.at });
  } catch (err: any) {
    console.error('[employees/hrms]', err?.message || err);
    // HRMS down — the last good list is better than nothing
    if (cache) return NextResponse.json({ employees: cache.employees, fetchedAt: cache.at, stale: true });
    return NextResponse.json({ error: 'Couldn’t load the employee list from HRMS right now — please try again later.' }, { status: 502 });
  }
}
