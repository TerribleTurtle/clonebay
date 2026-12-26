import React from 'react';
import { Link } from '../../lib/navigation';

export interface OnboardingDockProps {
  onStartDemo: () => void;
}

export const OnboardingDock: React.FC<OnboardingDockProps> = ({ onStartDemo }) => {
  return (
    <section
      aria-label="Live preview notice"
      className="border-b border-line/50 bg-bay/70 px-4 sm:px-6 py-2"
    >
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
        <p className="font-sans text-ink-secondary flex items-center gap-2">
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-accent shrink-0" aria-hidden="true" />
          <span>
            <strong className="text-ink-primary font-medium">Previewing 6 demo pilots</strong> in
            memory · zero browser storage writes.
          </span>
        </p>

        <div className="flex items-center gap-4 font-sans text-xs shrink-0">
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
      </div>
    </section>
  );
};
