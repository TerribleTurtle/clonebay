import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  tabularNums?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

export function Input({
  className = '',
  type = 'text',
  tabularNums = false,
  ref,
  ...props
}: InputProps) {
  const numericClass = tabularNums ? 'font-mono tabular-nums' : '';
  return (
    <input
      ref={ref}
      type={type}
      className={`flex min-h-[40px] w-full rounded-sm border border-control bg-canvas px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted outline-none transition-colors duration-150 focus-visible:border-accent focus-visible:ring-2 focus-visible:ring-accent/40 aria-[invalid=true]:border-status-red aria-[invalid=true]:focus-visible:ring-status-red/40 disabled:cursor-not-allowed disabled:bg-panel disabled:border-line disabled:text-ink-muted disabled:opacity-70 ${numericClass} ${className}`.trim()}
      {...props}
    />
  );
}
