/* The public legal pages (/privacy, /terms): readable without signing in — Google's app review and anyone
   invited to a meeting can open them. Server component: plain HTML, no scripts needed to read it. */

import type { ReactNode } from 'react';
import Link from 'next/link';
import { CalendarClock } from 'lucide-react';
import { LEGAL, legalPlaceholders } from '@/lib/legal';

export type LegalSection = { id: string; title: string; body: ReactNode };

export default function LegalPage({ kind, title, intro, sections }: {
  kind: 'privacy' | 'terms';
  title: string;
  intro: ReactNode;
  sections: LegalSection[];
}) {
  const other = kind === 'privacy'
    ? { href: '/terms', label: 'Terms of Service' }
    : { href: '/privacy', label: 'Privacy Policy' };

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-violet-50 to-purple-100 px-3 py-6 sm:px-6 sm:py-10">
      <div className="mx-auto max-w-4xl overflow-hidden rounded-[1.75rem] bg-white shadow-xl shadow-violet-200/50 ring-1 ring-white/70">
        {/* header */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-8">
          <Link href="/login" className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <CalendarClock className="h-4 w-4" />
            </span>
            <span>
              <span className="block text-sm font-bold text-slate-900">{LEGAL.appName}</span>
              <span className="block text-[11px] text-slate-400">Meeting Management</span>
            </span>
          </Link>
          <nav className="flex flex-wrap gap-2 text-sm" aria-label="Legal">
            <Link href={other.href} className="rounded-full border border-slate-200 px-4 py-2 font-semibold text-slate-700 hover:bg-slate-50">{other.label}</Link>
            <Link href="/login" className="rounded-full bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800">Sign in</Link>
          </nav>
        </header>

        <main className="px-5 py-8 sm:px-10 sm:py-10">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-violet-600">{LEGAL.appDescription}</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-slate-500">Effective {LEGAL.effectiveDate} · {LEGAL.company}</p>

          {legalPlaceholders() && (
            <p className="mt-5 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-200">
              Draft: the contact details in square brackets still need to be filled in (src/lib/legal.ts) before publishing.
            </p>
          )}

          <div className="mt-6 space-y-3 text-[15px] leading-relaxed text-slate-700">{intro}</div>

          {/* contents */}
          <nav aria-label="Contents" className="mt-8 rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-100">
            <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">Contents</p>
            <ol className="grid gap-1.5 text-sm sm:grid-cols-2">
              {sections.map((s, i) => (
                <li key={s.id}><a href={`#${s.id}`} className="text-slate-700 hover:text-violet-700">{i + 1}. {s.title}</a></li>
              ))}
            </ol>
          </nav>

          <div className="mt-10 space-y-10">
            {sections.map((s, i) => (
              <section key={s.id} id={s.id} className="scroll-mt-6">
                <h2 className="text-xl font-bold text-slate-900">{i + 1}. {s.title}</h2>
                <div className="legal-body mt-3 space-y-3 text-[15px] leading-relaxed text-slate-700">{s.body}</div>
              </section>
            ))}
          </div>
        </main>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-xs text-slate-500 sm:px-8">
          <span>© {new Date().getFullYear()} {LEGAL.company}. All rights reserved.</span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-slate-800">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-slate-800">Terms of Service</Link>
          </span>
        </footer>
      </div>
    </div>
  );
}

/* small building blocks for the documents */

export function Ul({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1.5 pl-5 marker:text-slate-400">{children}</ul>;
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto rounded-2xl ring-1 ring-slate-200">
      <table className="w-full min-w-[34rem] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
          <tr>{head.map((h) => <th key={h} className="px-4 py-3">{h}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-slate-100 align-top">
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={`px-4 py-3 ${j === 0 ? 'font-semibold text-slate-900' : ''}`}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function Contact() {
  return (
    <Table head={['Contact', 'Details']} rows={[
      ['Grievance Officer', LEGAL.grievanceOfficer],
      ['Organisation', LEGAL.company],
      ['Email', LEGAL.email.includes('@') ? <a href={`mailto:${LEGAL.email}`} className="text-violet-700 hover:underline">{LEGAL.email}</a> : LEGAL.email],
      ['Phone', LEGAL.phone],
      ['Address', LEGAL.address],
    ]} />
  );
}
