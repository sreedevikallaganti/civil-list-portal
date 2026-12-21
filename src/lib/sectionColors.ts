/* Section colours — one colour per kind of person, used the same way on every page:
   a small dot, a tinted label (chip) and a ring around the person's initials.

     IAS  sapphire blue   IPS  crimson     IFS  forest green   IRS  amber
     Contact  slate       Employee  teal   Associate  plum

   The colour scales (ias-*, ips-*, …) are defined in app/globals.css. Class names are written out in
   full here so Tailwind finds them. */

export type Section = 'IAS' | 'IPS' | 'IFS' | 'IRS' | 'Contact' | 'Employee' | 'Associate';

export interface SectionStyle {
  label: string;
  /** small round dot */
  dot: string;
  /** tinted label: background + text */
  chip: string;
  /** initials avatar: tint + coloured ring */
  avatar: string;
  /** colour-filled summary tile: background + text */
  tile: string;
  /** text in the section colour */
  text: string;
}

export const SECTION_STYLES: Record<Section, SectionStyle> = {
  IAS: {
    label: 'IAS', dot: 'bg-ias-500', chip: 'bg-ias-50 text-ias-700 ring-1 ring-inset ring-ias-600/15',
    avatar: 'bg-ias-50 text-ias-700 ring-2 ring-inset ring-ias-500', tile: 'bg-ias-50 text-ias-800', text: 'text-ias-700',
  },
  IPS: {
    label: 'IPS', dot: 'bg-ips-600', chip: 'bg-ips-50 text-ips-800 ring-1 ring-inset ring-ips-600/15',
    avatar: 'bg-ips-50 text-ips-800 ring-2 ring-inset ring-ips-600', tile: 'bg-ips-50 text-ips-800', text: 'text-ips-700',
  },
  IFS: {
    label: 'IFS', dot: 'bg-ifs-600', chip: 'bg-ifs-50 text-ifs-800 ring-1 ring-inset ring-ifs-600/15',
    avatar: 'bg-ifs-50 text-ifs-800 ring-2 ring-inset ring-ifs-600', tile: 'bg-ifs-50 text-ifs-800', text: 'text-ifs-700',
  },
  IRS: {
    label: 'IRS', dot: 'bg-irs-500', chip: 'bg-irs-50 text-irs-800 ring-1 ring-inset ring-irs-600/20',
    avatar: 'bg-irs-50 text-irs-800 ring-2 ring-inset ring-irs-500', tile: 'bg-irs-50 text-irs-800', text: 'text-irs-700',
  },
  Contact: {
    label: 'Contact', dot: 'bg-contact-500', chip: 'bg-contact-100 text-contact-700 ring-1 ring-inset ring-contact-500/15',
    avatar: 'bg-contact-100 text-contact-700 ring-2 ring-inset ring-contact-500', tile: 'bg-contact-100 text-contact-800', text: 'text-contact-700',
  },
  Employee: {
    label: 'Employee', dot: 'bg-emp-600', chip: 'bg-emp-50 text-emp-800 ring-1 ring-inset ring-emp-600/15',
    avatar: 'bg-emp-50 text-emp-800 ring-2 ring-inset ring-emp-600', tile: 'bg-emp-50 text-emp-800', text: 'text-emp-700',
  },
  Associate: {
    label: 'Associate', dot: 'bg-assoc-600', chip: 'bg-assoc-50 text-assoc-800 ring-1 ring-inset ring-assoc-600/15',
    avatar: 'bg-assoc-50 text-assoc-800 ring-2 ring-inset ring-assoc-600', tile: 'bg-assoc-50 text-assoc-800', text: 'text-assoc-700',
  },
};

/** "IAS" / "ips" / "Other" / "Employee" / "Associate" / "" → its section ("Other" and unknown = Contact) */
export function sectionOf(type: unknown): Section {
  const t = String(type ?? '').trim().toLowerCase();
  if (t === 'ias') return 'IAS';
  if (t === 'ips') return 'IPS';
  if (t === 'ifs') return 'IFS';
  if (t === 'irs') return 'IRS';
  if (t.startsWith('employee') || t === 'internal') return 'Employee';
  if (t.startsWith('associate')) return 'Associate';
  return 'Contact';
}

export const sectionStyle = (type: unknown) => SECTION_STYLES[sectionOf(type)];

/** everyone in a meeting — the main person and the added participants — as [section, person key].
    Employees are saved as "Other" with an HRMS id ("hrms-…"). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function peopleInMeeting(m: Record<string, any>): [Section, string][] {
  const out: [Section, string][] = [];
  const key = (id: unknown, name: unknown) => String(id || '').trim() || String(name || '').trim().toLowerCase();
  if (m.officer_name || m.officer_id) {
    const sec = /^hrms-/.test(String(m.officer_id || '')) ? 'Employee' : sectionOf(m.officer_type);
    out.push([sec, key(m.officer_id, m.officer_name)]);
  }
  let extra: unknown = m.participants;
  if (typeof extra === 'string') { try { extra = JSON.parse(extra); } catch { extra = []; } }
  if (Array.isArray(extra)) for (const p of extra) if (p?.name) out.push([sectionOf(p.type), key(p.id, p.name)]);
  return out.filter(([, k]) => k);
}

/** true when anyone in the meeting belongs to that section */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const meetingHasSection = (m: Record<string, any>, section: Section) =>
  peopleInMeeting(m).some(([s]) => s === section);

const SECTION_KEYS: Section[] = ['IAS', 'IPS', 'IFS', 'IRS', 'Contact', 'Employee', 'Associate'];
/** "ias" / "Employee" … from a URL → the Section, or null */
export const parseSection = (v: unknown): Section | null =>
  SECTION_KEYS.find((k) => k.toLowerCase() === String(v ?? '').trim().toLowerCase()) ?? null;
