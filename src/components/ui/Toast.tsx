import type { Toast as ToastProps } from '../../hooks/use-toast';
import { useToastStore } from '../../hooks/use-toast';

const TYPE_CLASSES: Record<NonNullable<ToastProps['type']>, string> = {
  default: 'border-control border-l-accent bg-panel text-ink-primary',
  error: 'border-status-red/60 border-l-status-red bg-panel text-status-red',
  success: 'border-status-green/60 border-l-status-green bg-panel text-status-green',
  warning: 'border-status-yellow/60 border-l-status-yellow bg-panel text-status-yellow',
};

export function Toast({ id, title, description, type = 'default' }: ToastProps) {
  const removeToast = useToastStore((s) => s.removeToast);
  const role = type === 'error' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={`pointer-events-auto relative flex w-full flex-col gap-1 border border-l-2 p-4 pr-12 rounded-sm transition-opacity duration-150 ${TYPE_CLASSES[type]}`}
    >
      {title && (
        <div className="font-mono text-xs font-semibold uppercase tracking-wider break-words">
          {title}
        </div>
      )}
      {description && (
        <div className="text-xs text-ink-secondary break-words leading-relaxed">
          {description}
        </div>
      )}
      <button
        type="button"
        onClick={() => removeToast(id)}
        className="absolute right-1 top-1 flex items-center justify-center min-h-[44px] min-w-[44px] text-ink-secondary transition-colors duration-150 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        aria-label="Close"
      >
        <svg className="w-4 h-4" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="square" strokeWidth={1.75} d="M4 4l8 8M12 4l-8 8" />
        </svg>
      </button>
    </div>
  );
}
