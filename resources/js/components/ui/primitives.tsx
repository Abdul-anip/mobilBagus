import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, X } from 'lucide-react';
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

export interface ComboboxOption {
  value: string;
  label?: string;
  sublabel?: string;
  badge?: string;
  searchText?: string;
}

export interface SearchableComboboxProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onSelectOption?: (option: ComboboxOption) => void;
  options: Array<string | ComboboxOption>;
  placeholder?: string;
  allowCustom?: boolean;
  emptyHint?: string;
  maxSuggestions?: number;
  leadingIcon?: React.ReactNode;
  inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'];
  disabled?: boolean;
  className?: string;
}

export function SearchableCombobox({
  id,
  value,
  onChange,
  onSelectOption,
  options,
  placeholder,
  allowCustom = true,
  emptyHint,
  maxSuggestions = 40,
  leadingIcon,
  inputMode,
  disabled = false,
  className,
}: SearchableComboboxProps) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const normalizedOptions = useMemo<ComboboxOption[]>(
    () =>
      options.map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt }
          : { ...opt, label: opt.label ?? opt.value },
      ),
    [options],
  );

  const filteredOptions = useMemo(() => {
    const tokens = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matched =
      tokens.length === 0
        ? normalizedOptions
        : normalizedOptions.filter((opt) => {
            const hay = `${opt.label ?? ''} ${opt.sublabel ?? ''} ${opt.badge ?? ''} ${opt.value} ${opt.searchText ?? ''}`.toLowerCase();
            return tokens.every((tok) => hay.includes(tok));
          });
    return matched.slice(0, maxSuggestions);
  }, [normalizedOptions, value, maxSuggestions]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const commitOption = (option: ComboboxOption) => {
    onChange(option.value);
    onSelectOption?.(option);
    setOpen(false);
    setActiveIndex(-1);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(0);
      } else {
        setActiveIndex((prev) => (prev + 1 < filteredOptions.length ? prev + 1 : 0));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(Math.max(0, filteredOptions.length - 1));
      } else {
        setActiveIndex((prev) => (prev > 0 ? prev - 1 : Math.max(0, filteredOptions.length - 1)));
      }
    } else if (e.key === 'Enter' && open) {
      if (activeIndex >= 0 && filteredOptions[activeIndex]) {
        e.preventDefault();
        commitOption(filteredOptions[activeIndex]);
      } else if (allowCustom) {
        setOpen(false);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  const trimmedValue = value.trim();
  const hasExactMatch = normalizedOptions.some(
    (opt) => opt.value.trim().toLowerCase() === trimmedValue.toLowerCase(),
  );

  return (
    <div ref={containerRef} className="relative">
      {leadingIcon && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-zinc-400"
        >
          {leadingIcon}
        </span>
      )}
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        inputMode={inputMode}
        value={value}
        placeholder={placeholder}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        className={cn(
          FIELD_SURFACE_CLASS,
          'h-11 sm:h-10 pr-14',
          leadingIcon ? 'pl-9' : 'pl-3.5',
          inputMode === 'numeric' && 'tabular-nums',
          className,
        )}
      />
      <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
        {value !== '' && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            aria-label="Hapus isian"
            onMouseDown={(e) => {
              e.preventDefault();
              onChange('');
              setOpen(true);
              setActiveIndex(-1);
              inputRef.current?.focus();
            }}
            className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 transition-colors hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          aria-label="Tampilkan daftar pilihan"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            setOpen((prev) => !prev);
            inputRef.current?.focus();
          }}
          className="flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
        >
          <ChevronDown
            className={cn('h-4 w-4 transition-transform duration-150', open && 'rotate-180')}
            aria-hidden="true"
          />
        </button>
      </div>

      {open && !disabled && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1 max-h-56 overflow-y-auto rounded-xl border border-zinc-200 bg-white p-1 shadow-lg shadow-black/10 dark:border-zinc-700 dark:bg-zinc-900 dark:shadow-black/40"
        >
          {filteredOptions.length > 0 ? (
            filteredOptions.map((opt, idx) => {
              const isSelected =
                trimmedValue !== '' && opt.value.trim().toLowerCase() === trimmedValue.toLowerCase();
              const isHighlighted = idx === activeIndex;
              return (
                <button
                  key={`${opt.value}-${opt.sublabel ?? ''}-${idx}`}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitOption(opt);
                  }}
                  onMouseEnter={() => setActiveIndex(idx)}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                    isHighlighted
                      ? 'bg-zinc-100 text-zinc-950 dark:bg-zinc-800 dark:text-white'
                      : 'text-zinc-700 hover:bg-zinc-100/80 dark:text-zinc-200 dark:hover:bg-zinc-800/80',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{opt.label}</div>
                    {opt.sublabel && (
                      <div className="truncate text-[11px] font-normal text-zinc-500 dark:text-zinc-400">
                        {opt.sublabel}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {opt.badge && (
                      <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {opt.badge}
                      </span>
                    )}
                    {isSelected && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                  </div>
                </button>
              );
            })
          ) : (
            <div className="px-2.5 py-2 text-xs text-zinc-500 dark:text-zinc-400">
              {allowCustom && trimmedValue !== '' ? (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setOpen(false);
                  }}
                  className="w-full text-left font-medium text-zinc-700 hover:text-zinc-950 dark:text-zinc-200 dark:hover:text-white cursor-pointer"
                >
                  Gunakan <span className="font-semibold">&ldquo;{trimmedValue}&rdquo;</span> sebagai input manual
                </button>
              ) : (
                emptyHint ?? 'Tidak ada pilihan yang cocok.'
              )}
            </div>
          )}

          {allowCustom && filteredOptions.length > 0 && trimmedValue !== '' && !hasExactMatch && (
            <div className="mt-1 border-t border-zinc-100 pt-1 dark:border-zinc-800">
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  setOpen(false);
                }}
                className="w-full rounded-lg px-2.5 py-1.5 text-left text-[11px] text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                Pakai input manual: <span className="font-semibold text-zinc-800 dark:text-zinc-100">{trimmedValue}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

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
