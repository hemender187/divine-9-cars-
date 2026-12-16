import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { AlertTriangle, ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { Button } from '@/components/ui';
import { friendlyError } from '@/lib/supabase';
import { ADMIN_PAGE_SIZE } from '@/api/admin';
import type { EnquiryStatus } from '@/lib/types';

/** Load data with loading / error state and a reload function. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(() => {
    const n = ++seq.current;
    setLoading(true); setError('');
    run().then((d) => { if (n === seq.current) setData(d); })
      .catch((e) => { if (n === seq.current) setError(friendlyError(e)); })
      .finally(() => { if (n === seq.current) setLoading(false); });
  }, [run]);
  useEffect(() => { reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

/** Debounced value for search boxes. */
export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{title}</h1>
        {sub && <p className="mt-1 text-sm text-ink-muted">{sub}</p>}
      </div>
      {action && <div className="flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: string; action?: ReactNode }) {
  return (
    <section className={clsx('rounded-card border border-line bg-white p-5', className)}>
      {(title || action) && <div className="mb-4 flex items-center justify-between gap-3">{title && <h2 className="text-base font-bold">{title}</h2>}{action}</div>}
      {children}
    </section>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border border-line-strong bg-white px-3 focus-within:shadow-focus sm:max-w-sm">
      <Search className="h-4 w-4 flex-none text-ink-muted" aria-hidden />
      <span className="sr-only">{placeholder}</span>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="min-w-0 flex-1 bg-transparent text-sm focus:outline-none" />
      {value && <button type="button" aria-label="Clear search" onClick={() => onChange('')} className="text-ink-muted hover:text-ink"><X className="h-4 w-4" /></button>}
    </label>
  );
}

export const selCls = 'h-10 rounded-lg border border-line-strong bg-white px-2.5 text-sm focus:outline-none focus:shadow-focus';

export function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="flex flex-col"><span className="sr-only">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={selCls}>{children}</select>
    </label>
  );
}

export function Pagination({ page, total, onPage, pageSize = ADMIN_PAGE_SIZE }: { page: number; total: number; onPage: (p: number) => void; pageSize?: number }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-muted">
      <span>{from}–{Math.min(page * pageSize, total)} of {total.toLocaleString('en-IN')}</span>
      <div className="flex items-center gap-1">
        <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></Button>
        <span className="px-2 text-ink">Page {page} of {pages}</span>
        <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

export function TableShell({ children, minWidth = 760 }: { children: ReactNode; minWidth?: number }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" style={{ minWidth }}>{children}</table>
    </div>
  );
}
export const th = 'px-4 py-3 text-left text-[12px] font-semibold uppercase tracking-wide text-ink-muted';
export const td = 'px-4 py-3 align-middle';

export function LoadingRows({ cols, rows = 5 }: { cols: number; rows?: number }) {
  return <>{Array.from({ length: rows }, (_, i) => (
    <tr key={i} className="border-t border-line">{Array.from({ length: cols }, (_, j) => <td key={j} className={td}><div className="h-4 animate-pulse rounded bg-surface-sunken" /></td>)}</tr>
  ))}</>;
}

/** Accessible confirmation dialog for destructive actions. */
export function ConfirmDialog({ open, title, body, confirmLabel = 'Delete', tone = 'danger', busy, onConfirm, onClose, children }: {
  open: boolean; title: string; body?: ReactNode; confirmLabel?: string; tone?: 'danger' | 'primary'; busy?: boolean;
  onConfirm: () => void; onClose: () => void; children?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { if (busy) e.preventDefault(); }}
      className="w-[min(92vw,440px)] rounded-card p-0 shadow-pop backdrop:bg-navy/50">
      <div className="flex flex-col gap-4 p-6">
        <div className="flex gap-3">
          {tone === 'danger' && <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-danger-soft text-danger"><AlertTriangle className="h-5 w-5" aria-hidden /></span>}
          <div><h2 className="text-lg font-bold">{title}</h2>{body && <div className="mt-1 text-sm text-ink-muted">{body}</div>}</div>
        </div>
        {children}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </dialog>
  );
}

/** Side panel for details (customer profile, enquiry). */
export function Drawer({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current; if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} onClose={onClose}
      className="m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl rounded-none p-0 shadow-pop backdrop:bg-navy/40 sm:rounded-l-card">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-white px-5 py-4">
        <h2 className="text-lg font-bold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-lg hover:bg-surface-sunken"><X className="h-5 w-5" /></button>
      </div>
      <div className="flex flex-col gap-5 p-5">{open && children}</div>
    </dialog>
  );
}

export const ENQ_STATUS: { value: EnquiryStatus; label: string; tone: 'warning' | 'navy' | 'gold' | 'neutral' }[] = [
  { value: 'new', label: 'New', tone: 'warning' },
  { value: 'contacted', label: 'Contacted', tone: 'navy' },
  { value: 'in_progress', label: 'In progress', tone: 'gold' },
  { value: 'closed', label: 'Closed', tone: 'neutral' },
];

export function StatCard({ label, value, hint, to, tone = 'default' }: { label: string; value: number | string; hint?: string; to?: string; tone?: 'default' | 'alert' }) {
  const inner = (
    <>
      <p className="text-[13px] font-medium text-ink-muted">{label}</p>
      <p className={clsx('mt-1 text-3xl font-extrabold tracking-tight', tone === 'alert' && Number(value) > 0 ? 'text-warning' : 'text-ink')}>
        {typeof value === 'number' ? value.toLocaleString('en-IN') : value}
      </p>
      {hint && <p className="mt-1 text-xs text-ink-muted">{hint}</p>}
    </>
  );
  const cls = 'block rounded-card border border-line bg-white p-5 transition';
  return to ? <Link to={to} className={clsx(cls, 'hover:shadow-card-hover focus-visible:shadow-focus focus-visible:outline-none')}>{inner}</Link> : <div className={cls}>{inner}</div>;
}
