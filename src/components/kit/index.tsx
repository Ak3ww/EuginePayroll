import type { ReactNode } from "react";
import { formatIDR } from "@/lib/format";

export function BrandLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      className={
        fullScreen
          ? "flex min-h-screen w-full items-center justify-center bg-paper text-ink"
          : "flex min-h-[240px] w-full items-center justify-center text-muted"
      }
    >
      <div className="flex items-center gap-3">
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-rule border-t-accent" />
        <span className="font-mono text-sm tracking-tight">EuginePayroll…</span>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-3 border-b border-rule pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 max-w-[65ch] text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function StatTile({
  label,
  value,
  hint,
  accent = false,
}: {
  label: string;
  value: string | number;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <div className="wb-card gsap-stagger flex flex-col justify-between p-4 sm:p-5">
      <span className="text-xs font-medium uppercase tracking-wider text-muted">{label}</span>
      <div
        className={`mt-2 font-display text-2xl font-bold tabular-nums tracking-tight ${
          accent ? "text-accent" : "text-ink"
        }`}
      >
        {value}
      </div>
      {hint && <span className="mt-1.5 text-xs text-muted">{hint}</span>}
    </div>
  );
}

export function SectionCard({
  title,
  description,
  actions,
  children,
  className = "",
}: {
  title?: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`wb-card gsap-stagger overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-rule px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="font-display text-base font-semibold text-ink">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-[var(--color-ok-soft)] text-[var(--color-ok)]",
  paid: "bg-[var(--color-ok-soft)] text-[var(--color-ok)]",
  approved: "bg-[var(--color-ok-soft)] text-[var(--color-ok)]",
  present: "bg-[var(--color-ok-soft)] text-[var(--color-ok)]",
  finalized: "bg-[var(--color-accent-soft)] text-accent",
  draft: "bg-[var(--color-warn-soft)] text-[var(--color-warn)]",
  pending: "bg-[var(--color-warn-soft)] text-[var(--color-warn)]",
  late: "bg-[var(--color-warn-soft)] text-[var(--color-warn)]",
  rejected: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
  inactive: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
  absent: "bg-[var(--color-danger-soft)] text-[var(--color-danger)]",
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const cls = STATUS_STYLES[key] ?? "bg-paper-3 text-muted";
  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 font-mono text-xs font-medium uppercase ${cls}`}>
      {status}
    </span>
  );
}

export function Money({ amount, className = "" }: { amount: number | string | null | undefined; className?: string }) {
  return <span className={`font-mono tabular-nums ${className}`}>{formatIDR(amount)}</span>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <p className="font-display text-base font-semibold text-ink">{title}</p>
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function MonthPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input
      type="month"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="wb-input font-mono text-sm"
      aria-label="Select payroll period"
    />
  );
}
