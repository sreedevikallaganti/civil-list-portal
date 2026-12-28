// lib/mailOrg.ts — which organisation the automatic emails (lib/alertsRunner, lib/participantMailRunner)
// and the HRMS employee list (app/api/employees/hrms) belong to.
//
// The mail accounts in .env.local (SMTP_*, SENDER_*), ORG_NAME and the HRMS are ONE organisation's.
// With several organisations in PocketBase, set MAIL_ORG_ID to that organisation's id (Organisations
// page) — the background emails then only cover its meetings, so no other organisation's people get
// emails from this mailbox, signed with this organisation's name. HRMS_ORG_ID defaults to it.
// Not set = everything the background login can read (a single organisation: exactly as before).

const isOrgId = (v: string) => /^[a-z0-9]{15}$/i.test(v);
const env = (k: string) => (process.env[k] || '').trim();

export function mailOrgId(): string {
  const id = env('MAIL_ORG_ID');
  return isOrgId(id) ? id : '';
}

export function hrmsOrgId(): string {
  const id = env('HRMS_ORG_ID') || env('MAIL_ORG_ID');
  return isOrgId(id) ? id : '';
}

/** ` && org = "<id>"` for a PocketBase filter, or '' when MAIL_ORG_ID isn't set */
export function mailOrgFilter(): string {
  const id = mailOrgId();
  return id ? ` && org = "${id}"` : '';
}

let warned = false;
/** Says once (per server start) when the emails would cover more than one organisation. */
export function warnIfManyOrgs(rows: { org?: unknown }[]) {
  if (warned || mailOrgId()) return;
  const orgs = new Set(rows.map((r) => String(r?.org || '')).filter(Boolean));
  if (orgs.size > 1) {
    warned = true;
    console.warn(`[mail] meetings of ${orgs.size} organisations are being emailed from this server's mail account with ORG_NAME — set MAIL_ORG_ID in .env.local to the organisation that owns it`);
  }
}
