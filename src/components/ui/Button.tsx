import React from 'react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'destructive'
  | 'ghost'
  | 'default'
  | 'warning'
  | 'success';

export type ButtonSize = 'sm' | 'md';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] px-3 py-1.5 text-xs',
  md: 'min-h-[44px] px-4 py-2 text-xs',
};

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-canvas border border-accent font-semibold hover:bg-accent-hover hover:border-accent-hover',
  secondary:
    'bg-panel text-ink-primary border border-control hover:bg-elevated hover:border-accent/70',
  default:
    'bg-panel text-ink-primary border border-control hover:bg-elevated hover:border-accent/70',
  destructive:
    'bg-transparent text-status-red border border-status-red/60 hover:bg-status-red/15 hover:border-status-red',
  ghost:
    'bg-transparent text-ink-secondary border border-transparent hover:text-ink-primary hover:bg-elevated',
  warning:
    'bg-transparent text-status-yellow border border-status-yellow/60 hover:bg-status-yellow/15 hover:border-status-yellow',
  success:
    'bg-accent text-canvas border border-accent font-semibold hover:bg-accent-hover hover:border-accent-hover',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  type = 'button',
  disabled,
  className = '',
  children,
  ref,
  ...props
}: ButtonProps) {
  const isDisabled = Boolean(disabled || loading);
  const baseClasses =
    'inline-flex items-center justify-center gap-2 font-mono tracking-wider uppercase rounded-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:opacity-50 disabled:cursor-not-allowed';

  const combinedClassName =
    `${baseClasses} ${SIZE_CLASSES[size]} ${VARIANT_CLASSES[variant]} ${className}`.trim();

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={combinedClassName}
      {...props}
    >
      {loading && (
        <span
          className="inline-block w-3 h-3 border-2 border-current border-t-transparent motion-safe:animate-spin"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}
