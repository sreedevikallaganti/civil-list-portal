'use client';

/* Small pieces shared by the directory tables (Officers, Employees):
   search highlighting, the "⋯" row menu and sortable column headings. */

import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal, Pencil, Trash2, ArrowUp, ArrowDown, ChevronsUpDown } from 'lucide-react';

export type SortDir = 'asc' | 'desc';

/** A column heading you can click to sort by it (click again to reverse). */
export function SortHead<K extends string>({ label, field, sortKey, sortDir, onSort, help, className = '' }: {
  label: string; field: K; sortKey: K; sortDir: SortDir; onSort: (k: K) => void; help?: string; className?: string;
}) {
  const active = sortKey === field;
  const Icon = !active ? ChevronsUpDown : sortDir === 'asc' ? ArrowUp : ArrowDown;
  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => onSort(field)}
        title={`${help ? `${help} ` : ''}Click to sort${active ? ' the other way' : ''}.`}
        aria-label={`Sort by ${label}${active ? (sortDir === 'asc' ? ', ascending' : ', descending') : ''}`}
        className={`inline-flex items-center gap-1 font-bold uppercase tracking-wider transition-colors hover:text-slate-700 ${active ? 'text-royal-700' : ''}`}
      >
        {label}
        <Icon className={`h-3 w-3 ${active ? '' : 'opacity-50'}`} />
      </button>
    </div>
  );
}

/** Marks the searched text inside a cell. */
export function Highlight({ text, query }: { text: unknown; query: string }) {
  const s = String(text ?? '');
  const q = query.trim();
  if (!q || !s) return <>{s}</>;
  const parts = s.split(new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'ig'));
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? <mark key={i} className="rounded-sm bg-gold-200 px-0.5 text-inherit">{p}</mark> : p,
      )}
    </>
  );
}

/** "⋯" menu holding the less-used row actions (Edit, Delete). */
export function RowMenu({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc, true);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc, true); };
  }, [open]);
  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={`More actions for ${name || 'this record'}`}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Edit or delete"
        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-all hover:bg-slate-100 hover:text-slate-700 focus:opacity-100 ${
          open ? 'bg-slate-100 text-slate-700 opacity-100' : 'md:opacity-0 md:group-hover:opacity-100'
        }`}
      >
        <MoreHorizontal className="h-4 w-4" />
      </button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 text-left shadow-lg shadow-slate-900/10">
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onEdit(); }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
            <Pencil className="h-3.5 w-3.5 text-slate-400" /> Edit details
          </button>
          <div className="my-1 border-t border-slate-100" />
          <button type="button" role="menuitem" onClick={() => { setOpen(false); onDelete(); }}
            className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-rose-600 hover:bg-rose-50">
            <Trash2 className="h-3.5 w-3.5" /> Delete…
          </button>
        </div>
      )}
    </div>
  );
}
