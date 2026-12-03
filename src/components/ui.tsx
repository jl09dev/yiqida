"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSyncExternalStore, type ReactNode, type ButtonHTMLAttributes } from "react";
import { TRIP_STATUS } from "@/lib/format";
import type { TripStatus } from "@/lib/data/types";

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  variant = "primary",
  block,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; block?: boolean }) {
  return (
    <button
      {...props}
      className={cx(
        "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-[15px] font-medium transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40",
        variant === "primary" && "bg-brand text-white hover:bg-brand-dark",
        variant === "secondary" && "border border-line bg-white text-ink hover:bg-zinc-50",
        variant === "ghost" && "text-brand hover:bg-brand-soft",
        variant === "danger" && "border border-zinc-400 bg-white font-medium text-ink hover:bg-zinc-100",
        block && "w-full",
        className,
      )}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("rounded-2xl border border-line bg-white p-4", className)}>{children}</div>;
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cx("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", className ?? "bg-zinc-100 text-zinc-600")}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: TripStatus }) {
  const s = TRIP_STATUS[status];
  return <Badge className={s.tone}>{s.label}</Badge>;
}

export function VerifiedBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink">
      <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor" aria-hidden>
        <path d="M8 1.5 2.5 3.8v3.6c0 3.3 2.3 6.1 5.5 7.1 3.2-1 5.5-3.8 5.5-7.1V3.8L8 1.5Zm-1 9.3L4.6 8.4l1-1L7 8.8l3.4-3.4 1 1L7 10.8Z" />
      </svg>
      已驗證政大信箱
    </span>
  );
}


export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const tone = "bg-zinc-200 text-zinc-700";
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-medium",
        size === "sm" ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm",
        tone,
      )}
    >
      {name.slice(0, 1) || "?"}
    </span>
  );
}

export function TopBar({ title, back, right }: { title: ReactNode; back?: string | true; right?: ReactNode }) {
  const router = useRouter();
  return (
    <header className="sticky top-(--banner-h) z-20 flex h-12 items-center gap-2 border-b border-line bg-white/95 px-2 backdrop-blur">
      {back ? (
        typeof back === "string" ? (
          <Link href={back} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-zinc-100" aria-label="返回">
            <BackIcon />
          </Link>
        ) : (
          <button onClick={() => router.back()} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-zinc-100" aria-label="返回">
            <BackIcon />
          </button>
        )
      ) : (
        <span className="w-2" />
      )}
      <h1 className="min-w-0 flex-1 truncate text-[17px] font-semibold">{title}</h1>
      {right}
    </header>
  );
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
      <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Chip({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "shrink-0 rounded-full border px-3 py-1.5 text-sm transition",
        active ? "border-brand bg-brand text-white" : "border-line bg-white text-ink hover:bg-zinc-50",
      )}
    >
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border border-line bg-white px-3 py-2.5 text-[15px] outline-none transition placeholder:text-zinc-400 focus:border-brand focus:ring-2 focus:ring-brand/15";

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center" role="dialog" aria-modal>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative max-h-[88dvh] w-full max-w-[480px] overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 shadow-xl">
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-zinc-200" />
        <h2 className="mb-3 text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center text-sm text-muted">{children}</div>;
}

export function Splash() {
  return <div className="flex flex-1 items-center justify-center py-32 text-sm text-muted">載入中…</div>;
}

// ---- Toast ----

type ToastOptions = { href?: string; position?: "top" | "bottom" };
let toastSequence = 0;
let toastMsg: ({ id: number; text: string } & ToastOptions) | null = null;
const toastListeners = new Set<() => void>();

export function toast(text: string, options: ToastOptions = {}) {
  const id = ++toastSequence;
  toastMsg = { id, text, ...options };
  toastListeners.forEach((l) => l());
  setTimeout(() => {
    if (toastMsg?.id === id) {
      toastMsg = null;
      toastListeners.forEach((l) => l());
    }
  }, options.position === "top" ? 6000 : 2400);
}

export function Toaster() {
  const msg = useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    () => toastMsg,
    () => null,
  );
  if (!msg) return null;
  return (
    <div role="status" className={cx("pointer-events-none fixed inset-x-0 z-[60] flex justify-center px-4", msg.position === "top" ? "top-10" : "bottom-24")}>
      {msg.href ? (
        <Link href={msg.href} onClick={() => { toastMsg = null; toastListeners.forEach((listener) => listener()); }} className="pointer-events-auto max-w-full rounded-2xl bg-zinc-900/90 px-4 py-3 text-sm text-white shadow-lg">{msg.text}</Link>
      ) : <div className="rounded-full bg-zinc-900/90 px-4 py-2 text-sm text-white shadow-lg">{msg.text}</div>}
    </div>
  );
}
