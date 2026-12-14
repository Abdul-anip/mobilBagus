import React, { useEffect, useId, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn, formatDigitsId, parseDigitsId } from '../../lib/format';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'whatsapp' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function Button({
  className,
  variant = 'primary',
  size = 'md',
  type = 'button',
  ...props
}: ButtonProps) {
  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#0D0D0F] text-white hover:bg-[#27272A] dark:bg-white dark:text-[#0D0D0F] dark:hover:bg-zinc-200 shadow-xs',
    secondary:
      'bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700',
    outline:
      'border border-zinc-200 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800',
    ghost:
      'text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white',
    whatsapp: 'bg-[#15803D] text-white hover:bg-[#166534] shadow-xs',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C] shadow-xs',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'min-h-[40px] sm:min-h-0 sm:h-8 px-3 text-xs rounded-lg gap-1.5',
    md: 'h-11 sm:h-10 px-4 text-sm rounded-xl gap-2',
    lg: 'h-12 sm:h-11 px-5 text-sm rounded-xl gap-2',
  };

  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center font-medium transition-all duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/20 dark:focus-visible:ring-white/30',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
}

const FIELD_SURFACE_CLASS =
  'w-full rounded-xl border border-zinc-300/95 bg-[#F4F5F7] text-sm font-medium leading-snug tracking-[-0.01em] text-[#111827] shadow-[inset_0_1px_2px_rgba(13,13,15,0.04)] placeholder:text-[13px] placeholder:font-normal placeholder:tracking-[-0.005em] placeholder:text-zinc-400/95 transition-[border-color,background-color,box-shadow] duration-150 hover:border-zinc-400 hover:bg-[#EFEFF2] focus:border-[#0D0D0F] focus:bg-white focus:outline-none focus:ring-[3px] focus:ring-[#0D0D0F]/14 focus:shadow-none aria-[invalid=true]:border-red-500 aria-[invalid=true]:bg-red-50/40 aria-[invalid=true]:focus:border-red-600 aria-[invalid=true]:focus:ring-red-500/18 disabled:cursor-not-allowed disabled:border-zinc-200 disabled:bg-zinc-100 disabled:text-zinc-500 disabled:shadow-none dark:border-zinc-700 dark:bg-zinc-950/75 dark:text-zinc-100 dark:shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)] dark:placeholder:text-zinc-500 dark:hover:border-zinc-600 dark:hover:bg-zinc-900/90 dark:focus:border-zinc-300 dark:focus:bg-zinc-900 dark:focus:ring-white/16 dark:aria-[invalid=true]:border-red-500 dark:aria-[invalid=true]:bg-red-950/30 dark:disabled:border-zinc-800 dark:disabled:bg-zinc-900/50 dark:disabled:text-zinc-500';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      className={cn(
        FIELD_SURFACE_CLASS,
        'h-11 sm:h-10 px-3.5',
        (type === 'number' || type === 'date' || type === 'tel') && 'tabular-nums',
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = 'Input';

export interface RupiahInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  value: number | string | null | undefined;
  onValueChange: (value: number | null) => void;
}

export const RupiahInput = React.forwardRef<HTMLInputElement, RupiahInputProps>(
  ({ className, value, onValueChange, ...props }, ref) => (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-2 left-0 flex w-10 items-center justify-center border-r border-zinc-300/80 text-xs font-bold text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
      >
        Rp
      </span>
      <Input
        ref={ref}
        type="text"
        inputMode="numeric"
        value={formatDigitsId(value)}
        onChange={(e) => onValueChange(parseDigitsId(e.target.value))}
        className={cn('pl-12 tabular-nums', className)}
        {...props}
      />
    </div>
  ),
);
RupiahInput.displayName = 'RupiahInput';

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  size?: 'sm' | 'md';
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, size = 'md', ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        FIELD_SURFACE_CLASS,
        'truncate appearance-none select-chevron cursor-pointer',
        size === 'sm'
          ? 'h-8 rounded-lg pl-2.5 pr-7 text-xs select-chevron-sm'
          : 'h-11 sm:h-10 pl-3.5 pr-9',
        className,
      )}
      {...props}
    />
  ),
);
Select.displayName = 'Select';

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      FIELD_SURFACE_CLASS,
      'min-h-[88px] px-3.5 py-2.5 font-normal leading-relaxed tracking-[-0.005em]',
      className,
    )}
    {...props}
  />
));
Textarea.displayName = 'Textarea';

export function Card({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-2xl border border-zinc-200/80 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] dark:border-zinc-800 dark:bg-[#18181B]',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'max-w-lg',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();
  const [viewportHeight, setViewportHeight] = useState<number | null>(null);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);

    const vv = window.visualViewport;
    const syncViewport = () => {
      if (vv) setViewportHeight(Math.round(vv.height));
    };
    syncViewport();
    vv?.addEventListener('resize', syncViewport);
    vv?.addEventListener('scroll', syncViewport);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      vv?.removeEventListener('resize', syncViewport);
      vv?.removeEventListener('scroll', syncViewport);
      setViewportHeight(null);
    };
  }, [open, onClose]);

  const handleFocusCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    const el = e.target;
    if (
      el instanceof HTMLInputElement ||
      el instanceof HTMLTextAreaElement ||
      el instanceof HTMLSelectElement
    ) {
      window.setTimeout(() => {
        el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }, 120);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pb-2.5 pl-[max(0.625rem,env(safe-area-inset-left))] pr-[max(0.625rem,env(safe-area-inset-right))] pt-[calc(0.75rem+env(safe-area-inset-top))] sm:items-center sm:p-4"
          style={viewportHeight ? { height: `${viewportHeight}px` } : undefined}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.18 }}
            style={
              viewportHeight
                ? { maxHeight: `${Math.max(240, viewportHeight - 24)}px` }
                : undefined
            }
            className={cn(
              'relative z-10 flex max-h-[calc(100dvh-1.5rem)] w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl sm:max-h-[88dvh] dark:border-zinc-800 dark:bg-[#18181B]',
              maxWidth,
            )}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-zinc-100 px-4 py-3.5 sm:px-6 sm:py-4 dark:border-zinc-800">
              <div className="min-w-0">
                <h3
                  id={titleId}
                  className="font-display text-base font-bold text-zinc-900 sm:text-lg dark:text-white"
                >
                  {title}
                </h3>
                {subtitle && <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D0D0F]/25 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 dark:focus-visible:ring-white/30 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div
              onFocusCapture={handleFocusCapture}
              className="flex-1 overflow-y-auto overscroll-contain px-4 py-4 pb-10 sm:px-6 sm:py-5 sm:pb-6"
            >
              {children}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white/80 px-6 py-14 text-center dark:border-zinc-700 dark:bg-zinc-900/40">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-300">
        {icon}
      </div>
      <h4 className="font-display text-base font-semibold text-zinc-900 dark:text-white">{title}</h4>
      <p className="mt-1 max-w-sm text-sm text-zinc-500 dark:text-zinc-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-[#18181B]">
      <div className="aspect-[16/10] animate-pulse bg-zinc-200/70 dark:bg-zinc-800" />
      <div className="space-y-3 p-5">
        <div className="h-5 w-3/4 animate-pulse rounded bg-zinc-200/70 dark:bg-zinc-800" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-zinc-200/60 dark:bg-zinc-800" />
        <div className="h-9 w-full animate-pulse rounded-xl bg-zinc-200/60 dark:bg-zinc-800" />
      </div>
    </div>
  );
}
