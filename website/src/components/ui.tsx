import { forwardRef, useEffect, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import clsx from 'clsx';
import { AlertCircle, Check, CheckCircle2, Info, Loader2 } from 'lucide-react';

// ---------- Button ----------
type Variant = 'primary' | 'accent' | 'outline' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';
const btnBase = 'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition duration-200 focus-visible:outline-none focus-visible:shadow-focus disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap';
const btnVariant: Record<Variant, string> = {
  primary: 'bg-navy text-white shadow-[0_8px_20px_-10px_rgba(34,52,111,0.7)] hover:-translate-y-px hover:bg-navy-2 hover:shadow-[0_14px_28px_-12px_rgba(34,52,111,0.75)] active:translate-y-0',
  accent: 'bg-gradient-to-r from-[#F3E9CF] via-[#D9BC78] to-[#B8913F] text-[#0B1433] shadow-[0_10px_24px_-10px_rgba(168,130,60,0.8)] hover:-translate-y-px hover:brightness-105 hover:shadow-[0_16px_30px_-12px_rgba(168,130,60,0.9)] active:translate-y-0',
  outline: 'bg-white text-ink border-[1.5px] border-line-strong hover:border-ink',
  ghost: 'text-ink hover:bg-surface-sunken',
  danger: 'bg-white text-danger border-[1.5px] border-danger/40 hover:bg-danger-soft',
};
const btnSize: Record<Size, string> = { sm: 'h-9 px-3.5 text-sm', md: 'h-11 px-5 text-[15px]', lg: 'h-[52px] px-7 text-base' };

export function buttonClass(variant: Variant = 'primary', size: Size = 'md', extra?: string) {
  return clsx(btnBase, btnVariant[variant], btnSize[size], extra);
}

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean }>(
  function Button({ variant = 'primary', size = 'md', loading, className, children, disabled, type = 'button', ...rest }, ref) {
    return (
      <button ref={ref} type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} {...rest}>
        {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);

export function ButtonLink({ variant = 'primary', size = 'md', className, ...rest }: LinkProps & { variant?: Variant; size?: Size }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

// ---------- Badge ----------
type Tone = 'neutral' | 'success' | 'warning' | 'danger' | 'gold' | 'navy';
const toneCls: Record<Tone, string> = {
  neutral: 'bg-surface-sunken text-ink-muted', success: 'bg-success-soft text-success', warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger', gold: 'bg-gradient-to-r from-[#FBF4E2] to-[#EBD6A4] text-[#5C4314] ring-1 ring-[#D9BC78]/60', navy: 'bg-navy text-white',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={clsx('inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold', toneCls[tone], className)}>{children}</span>;
}

export const STATUS_META: Record<string, { label: string; tone: Tone }> = {
  draft: { label: 'Draft', tone: 'neutral' }, pending: { label: 'Pending approval', tone: 'warning' },
  approved: { label: 'Live', tone: 'success' }, rejected: { label: 'Rejected', tone: 'danger' },
  paused: { label: 'Paused', tone: 'warning' }, sold: { label: 'Sold', tone: 'neutral' },
};

// ---------- Form fields ----------
const inputCls = 'h-11 w-full rounded-lg border border-line-strong bg-white px-3 text-[15px] text-ink placeholder:text-ink-muted/80 focus:outline-none focus:shadow-focus focus:border-navy aria-[invalid=true]:border-danger';

interface FieldShell { label: string; error?: string; hint?: string; required?: boolean; className?: string }

function Shell({ id, label, error, hint, required, className, children }: FieldShell & { id: string; children: ReactNode }) {
  return (
    <div className={clsx('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-sm font-semibold text-ink">
        {label}{required && <span className="text-danger" aria-hidden> *</span>}
      </label>
      {children}
      {error ? <p id={`${id}-err`} className="text-[13px] text-danger" role="alert">{error}</p>
        : hint ? <p id={`${id}-hint`} className="text-[13px] text-ink-muted">{hint}</p> : null}
    </div>
  );
}

export function Input({ label, error, hint, required, className, ...rest }: FieldShell & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <input id={id} className={inputCls} aria-invalid={!!error} aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined} required={required} {...rest} />
    </Shell>
  );
}

export function Select({ label, error, hint, required, className, children, ...rest }: FieldShell & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <select id={id} className={clsx(inputCls, 'pr-8')} aria-invalid={!!error} required={required} {...rest}>{children}</select>
    </Shell>
  );
}

export function Textarea({ label, error, hint, required, className, ...rest }: FieldShell & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Shell id={id} label={label} error={error} hint={hint} required={required} className={className}>
      <textarea id={id} className={clsx(inputCls, 'h-auto min-h-[120px] py-2.5')} aria-invalid={!!error} required={required} {...rest} />
    </Shell>
  );
}

// ---------- Chip ----------
export function Chip({ selected, onClick, children }: { selected?: boolean; onClick?: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={!!selected} onClick={onClick}
      className={clsx('h-9 rounded-full border px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:shadow-focus',
        selected ? 'border-navy bg-navy text-white' : 'border-line-strong bg-white text-ink hover:border-ink')}>
      {children}
    </button>
  );
}

// ---------- Stepper ----------
export function Stepper({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="flex gap-2 rounded-card border border-line bg-white p-4">
      {steps.map((s, i) => {
        const state = i < current ? 'done' : i === current ? 'now' : 'next';
        return (
          <li key={s} className={clsx('flex flex-1 items-center gap-2 text-[13px]', state === 'now' ? 'font-semibold text-ink' : 'text-ink-muted')} aria-current={state === 'now' ? 'step' : undefined}>
            <span className={clsx('grid h-7 w-7 flex-none place-items-center rounded-full border-[1.5px] text-[13px] font-bold',
              state === 'done' && 'border-navy bg-navy text-white', state === 'now' && 'border-gold bg-gold text-navy', state === 'next' && 'border-line-strong')}>
              {state === 'done' ? <Check className="h-4 w-4" aria-hidden /> : i + 1}
            </span>
            <span className="hidden sm:inline">{s}</span>
          </li>
        );
      })}
    </ol>
  );
}

// ---------- Feedback ----------
export function Spinner({ label = 'Loading' }: { label?: string }) {
  return <div className="flex items-center justify-center gap-2 py-16 text-ink-muted" role="status"><Loader2 className="h-5 w-5 animate-spin" aria-hidden />{label}…</div>;
}

export function Alert({ kind = 'info', title, children, className }: { kind?: 'info' | 'success' | 'warning' | 'error'; title?: string; children?: ReactNode; className?: string }) {
  const map = {
    info: ['bg-surface-sunken text-ink', Info], success: ['bg-success-soft text-success', CheckCircle2],
    warning: ['bg-warning-soft text-warning', AlertCircle], error: ['bg-danger-soft text-danger', AlertCircle],
  } as const;
  const [cls, Icon] = map[kind];
  return (
    <div className={clsx('flex gap-3 rounded-xl p-4 text-sm leading-relaxed', cls, className)} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon className="mt-0.5 h-5 w-5 flex-none" aria-hidden />
      <div>{title && <p className="font-semibold">{title}</p>}{children}</div>
    </div>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-card border border-dashed border-line-strong bg-white px-6 py-12 text-center">
      <h3 className="text-lg font-semibold">{title}</h3>
      {body && <p className="max-w-md text-[15px] text-ink-muted">{body}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('shimmer rounded-xl', className)} aria-hidden />;
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx('mx-auto w-full max-w-content px-4 sm:px-6', className)}>{children}</div>;
}

export function SectionHeading({ eyebrow, title, action }: { eyebrow?: string; title: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4" data-reveal>
      <div>
        {eyebrow && <p className="eyebrow-line mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#A8823C]"><span aria-hidden className="mr-1.5">✦</span>{eyebrow}</p>}
        <h2 className="text-[26px] font-extrabold tracking-tight sm:text-[34px] sm:leading-[1.15]">{title}</h2>
      </div>
      {action}
    </div>
  );
}

/** Sets <title> and meta description for SEO. */
export function useSeo(title: string, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} | THE DIVINE 9 CARS` : 'THE DIVINE 9 CARS — Buy & Sell Used Cars in India';
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [title, description]);
}
