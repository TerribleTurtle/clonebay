import React from 'react';
import { Link } from '../../lib/navigation';

export interface OnboardingDockProps {
  onConnect: () => void;
  onStartDemo: () => void;
}

export const OnboardingDock: React.FC<OnboardingDockProps> = ({
  onConnect,
  onStartDemo,
}) => {
  return (
    <section
      aria-label="Live cockpit preview notice"
      className="shrink-0 border-b border-line/60 bg-bay px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
    >
      <p className="font-sans text-ink-secondary text-pretty flex items-center gap-2">
        <span className="inline-block w-1.5 h-1.5 bg-accent shrink-0" aria-hidden="true" />
        <span>
          <strong className="text-ink-primary font-medium">Previewing 6 demo pilots</strong>{' '}
          in memory · zero browser storage writes.
        </span>
      </p>

      <div className="flex flex-wrap items-center gap-4 font-sans text-xs shrink-0">
        <button
          type="button"
          onClick={onConnect}
          className="text-accent hover:text-accent-hover font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Connect EVE SSO
        </button>
        <button
          type="button"
          onClick={onStartDemo}
          className="text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Run live demo
        </button>
        <Link
          href="/trust"
          className="text-ink-muted hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          Zero-backend proof
        </Link>
      </div>
    </section>
  );
};
