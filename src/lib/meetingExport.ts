// lib/meetingExport.ts — meetings as a CSV file (opens in Excel) or a PDF (browser print → Save as PDF).
// Used by the Calendar's Export button for the meetings in the day / week / month / year on screen.
import { meetingParticipants } from './participants';

type Row = Record<string, string>;

const HEAD = ['Date', 'Time', 'Duration', 'Agenda', 'With', 'Location', 'City', 'Type', 'Priority', 'Status'] as const;

const dateOf = (m: any) => String(m.meeting_date || m.date || '').slice(0, 10);
const timeOf = (m: any) => {
  const t = String(m.meeting_time || m.time || '');
  return /^\d{1,2}:\d{2}/.test(t) ? t.slice(0, 5) : '';
};
const prettyDate = (iso: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  return new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
};
const minutesLabel = (v: unknown) => {
  const n = Number(v);
  if (!(n > 0)) return '';
  const h = Math.floor(n / 60), m = n % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ''}` : `${m} min`;
};

/** One row per meeting, sorted by date and time. */
export function meetingRows(meetings: any[]): Row[] {
  return [...meetings]
    .sort((a, b) => `${dateOf(a)} ${timeOf(a)}`.localeCompare(`${dateOf(b)} ${timeOf(b)}`))
    .map((m) => ({
      Date: prettyDate(dateOf(m)),
      Time: timeOf(m),
      Duration: minutesLabel(m.duration),
      Agenda: String(m.agenda || m.title || m.topic || 'Meeting'),
      With: meetingParticipants(m).map((p) => p.name).filter(Boolean).join(', ') || String(m.officer_name || ''),
      Location: String(m.location || m.venue || m.meeting_place || ''),
      City: String(m.city || ''),
      Type: String(m.meeting_type || ''),
      Priority: String(m.priority || ''),
      Status: String(m.status || 'Scheduled'),
    }));
}

function save(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Downloads a .csv (UTF-8 with BOM, so Excel shows ₹ / Hindi names correctly). Returns the number of meetings. */
export function downloadCsv(meetings: any[], filename: string): number {
  if (!meetings.length) return 0;
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = meetingRows(meetings);
  const text = [HEAD.map(esc).join(','), ...rows.map((r) => HEAD.map((h) => esc(r[h])).join(','))].join('\r\n');
  save(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }), filename);
  return rows.length;
}

const html = (v: string) => v.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** Opens the print dialog with a clean table — choose "Save as PDF" there. Returns the number of meetings. */
export function printPdf(meetings: any[], title: string): number {
  if (!meetings.length) return 0;
  const rows = meetingRows(meetings);
  const doc = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${html(title)}</title>
<style>
  @page { size: A4 landscape; margin: 12mm; }
  body { font: 11px/1.4 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 0; }
  h1 { font-size: 16px; margin: 0 0 2px; color: #07528B; }
  p.sub { margin: 0 0 12px; color: #64748b; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 10px; text-transform: uppercase; letter-spacing: .04em; color: #475569;
       background: #EFF5FA; border-bottom: 1px solid #B9D4E9; padding: 6px 8px; }
  td { padding: 6px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
  tr { page-break-inside: avoid; }
  td.nowrap { white-space: nowrap; }
</style></head><body>
<h1>${html(title)}</h1>
<p class="sub">${rows.length} meeting${rows.length > 1 ? 's' : ''} · printed ${html(new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }))}</p>
<table><thead><tr>${HEAD.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>
${rows.map((r) => `<tr>${HEAD.map((h) => `<td${h === 'Date' || h === 'Time' ? ' class="nowrap"' : ''}>${html(r[h])}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></body></html>`;

  /* a hidden frame, not a pop-up window — pop-up blockers leave it alone */
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(frame);
  const w = frame.contentWindow!;
  w.document.open();
  w.document.write(doc);
  w.document.close();
  setTimeout(() => {
    w.focus();
    w.print();
    setTimeout(() => frame.remove(), 1000);
  }, 150);
  return rows.length;
}
