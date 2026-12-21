/* lib/legal.ts — the details shown on the public Privacy Policy (/privacy) and Terms of Service (/terms) pages.

   Fill in the CONTACT values before publishing the application (Google's app review also checks them).
   Each one can instead be set in .env.local, e.g.  NEXT_PUBLIC_LEGAL_EMAIL=privacy@yourcompany.com
   (NEXT_PUBLIC_* values are built into the app — rebuild after changing them). */

const env = (key: string, fallback: string) => (process.env[key] || '').trim() || fallback;

export const LEGAL = {
  appName: 'Brihaspathi Meetings',
  appDescription: 'Brihaspathi Meetings Meetings Application',
  company: env('NEXT_PUBLIC_LEGAL_COMPANY', 'Brihaspathi Technologies'),
  /** the public address of the application, e.g. https://meetings.yourcompany.in */
  appUrl: env('NEXT_PUBLIC_APP_URL', ''),

  /** the date these documents take effect — change it whenever their content changes */
  effectiveDate: '19 November 2026',

  /* ── CONTACT — fill these in ─────────────────────────────────────────────────────── */
  grievanceOfficer: env('NEXT_PUBLIC_LEGAL_OFFICER', '[Grievance Officer name]'),
  email: env('NEXT_PUBLIC_LEGAL_EMAIL', '[privacy contact email]'),
  phone: env('NEXT_PUBLIC_LEGAL_PHONE', '[contact number]'),
  address: env('NEXT_PUBLIC_LEGAL_ADDRESS', '[registered office address]'),
  /** the city whose courts handle disputes (Terms, Section 13) */
  jurisdiction: env('NEXT_PUBLIC_LEGAL_JURISDICTION', '[city], India'),
};

/** True while any contact detail above is still a placeholder (shown as a notice on the pages). */
export const legalPlaceholders = () => Object.values(LEGAL).some((v) => typeof v === 'string' && /^\[.*\]$|\[city\]/.test(v));
