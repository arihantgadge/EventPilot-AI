import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function cn(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "plum";
type Size = "sm" | "md" | "lg";

const variants: Record<Variant, string> = {
  primary: "bg-marigold-500 text-plum-950 hover:bg-marigold-400 shadow-sm",
  plum: "bg-plum-800 text-ivory-50 hover:bg-plum-700 shadow-sm",
  secondary: "bg-ivory-50 text-plum-900 border border-line hover:bg-ivory-200",
  ghost: "text-plum-800 hover:bg-plum-100",
  danger: "bg-bad text-white hover:bg-bad/90",
};
const sizes: Record<Size, string> = {
  sm: "px-3 py-2 button-sm rounded-lg gap-2",
  md: "px-3 py-2 button-md rounded-xl gap-2",
  lg: "px-6 py-3 button-lg rounded-xl gap-3",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", extra?: string) {
  return cn(
    "inline-flex items-center justify-center whitespace-nowrap transition-[background-color,transform,box-shadow,opacity] duration-300 ease-expo active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
    variants[variant],
    sizes[size],
    extra,
  );
}

export function Button({ variant = "primary", size = "md", className, loading, children, ...rest }: ComponentProps<"button"> & { variant?: Variant; size?: Size; loading?: boolean }) {
  return (
    <button className={buttonClass(variant, size, cn(loading && "animate-pulse", className))} disabled={loading || rest.disabled} aria-busy={loading || undefined} {...rest}>
      {children}
    </button>
  );
}

export function LinkButton({ href, variant = "primary", size = "md", className, children, ...rest }: ComponentProps<typeof Link> & { variant?: Variant; size?: Size }) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

export function Card({ className, children, ...rest }: ComponentProps<"div">) {
  return (
    <div className={cn("rounded-2xl border border-line bg-ivory-50 shadow-[0_1px_2px_rgba(42,22,56,0.04)]", className)} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className, flush }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; className?: string; flush?: boolean }) {
  return (
    <div className={cn("flex flex-wrap items-start justify-between gap-3", !flush && "px-6 pt-6", className)}>
      <div className="min-w-0">
        <h2 className="heading-6 text-plum-950">{title}</h2>
        {subtitle && <p className="body-6 mt-1 text-muted">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

type Tone = "neutral" | "plum" | "marigold" | "good" | "warn" | "bad";
const tones: Record<Tone, string> = {
  neutral: "bg-ivory-200 text-plum-900",
  plum: "bg-plum-100 text-plum-800",
  marigold: "bg-marigold-100 text-marigold-700",
  good: "bg-good-bg text-good",
  warn: "bg-warn-bg text-warn",
  bad: "bg-bad-bg text-bad",
};

export function Badge({ tone = "neutral", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 caption-3", tones[tone], className)}>{children}</span>;
}

export function Field({ label, hint, error, htmlFor, children, className }: { label: string; hint?: string; error?: string | null; htmlFor?: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={htmlFor} className="title-4 text-plum-900">{label}</label>
      {children}
      {error ? <p className="caption-4 text-bad" role="alert">{error}</p> : hint ? <p className="caption-5 text-muted">{hint}</p> : null}
    </div>
  );
}

const inputBase = "rounded-xl border px-3 py-2 body-6 transition-[border-color,box-shadow] duration-300 ease-expo focus:outline-none focus:ring-2 aria-[invalid=true]:border-bad";
const inputLight = "border-line bg-white text-ink placeholder:text-muted/70 focus:border-plum-400 focus:ring-plum-200";
const inputDark = "border-plum-700 bg-plum-950/60 text-ivory-50 placeholder:text-plum-400 focus:border-marigold-500 focus:ring-marigold-500/30";

// Full width unless the caller sets its own width (avoids conflicting w-* utilities).
const width = (className?: string) => (/(^|\s)(w-|min-w-0 flex-1|flex-1)/.test(className ?? "") ? "" : "w-full");

export function Input({ className, dark, ...rest }: ComponentProps<"input"> & { dark?: boolean }) {
  return <input className={cn(inputBase, width(className), dark ? inputDark : inputLight, className)} {...rest} />;
}
export function Textarea({ className, dark, ...rest }: ComponentProps<"textarea"> & { dark?: boolean }) {
  return <textarea className={cn(inputBase, width(className), dark ? inputDark : inputLight, "min-h-24 resize-y", className)} {...rest} />;
}
export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return <select className={cn(inputBase, width(className), inputLight, "pr-8", className)} {...rest}>{children}</select>;
}

export function Progress({ value, max = 100, tone = "plum", label }: { value: number; max?: number; tone?: "plum" | "marigold" | "bad" | "good"; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(max, 1)) * 100));
  const color = tone === "bad" ? "bg-bad" : tone === "good" ? "bg-good" : tone === "marigold" ? "bg-marigold-500" : "bg-plum-700";
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-ivory-300" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className={cn("h-full origin-left rounded-full transition-transform duration-500 ease-expo", color)} style={{ transform: `scaleX(${pct / 100})` }} />
    </div>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "good" | "bad" | "warn" }) {
  return (
    <Card className="p-6">
      <p className="caption-4 uppercase tracking-wide text-muted">{label}</p>
      <p className="heading-5 mt-2 text-plum-950 tabular">{value}</p>
      {hint && <p className={cn("caption-2 mt-1", tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "warn" ? "text-warn" : "text-muted")}>{hint}</p>}
    </Card>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-ivory-400 bg-ivory-50 px-6 py-12 text-center">
      {icon && <div className="flex size-12 items-center justify-center rounded-full bg-plum-100 text-plum-700">{icon}</div>}
      <h3 className="title-2 text-plum-950">{title}</h3>
      <p className="body-6 max-w-md text-muted">{body}</p>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-xl", className)} aria-hidden="true" />;
}

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        {eyebrow && <div className="caption-3 mb-2 uppercase tracking-wider text-plum-500">{eyebrow}</div>}
        <h1 className="heading-4 text-plum-950">{title}</h1>
        {subtitle && <p className="body-6 mt-2 text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Stars({ rating, size = "sm" }: { rating: number; size?: "sm" | "xs" }) {
  return (
    <span className={cn("inline-flex items-center gap-1 text-plum-900", size === "xs" ? "caption-3" : "body-5")} aria-label={`Rated ${rating} out of 5`}>
      <svg viewBox="0 0 20 20" className="size-4 fill-marigold-500" aria-hidden="true"><path d="M10 1.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.9L10 1.5z" /></svg>
      {rating.toFixed(1)}
    </span>
  );
}
