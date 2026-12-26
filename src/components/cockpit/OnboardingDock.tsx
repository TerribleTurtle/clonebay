import React from 'react';
import { Link } from '../../lib/navigation';
import { Button } from '../ui/Button';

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
      aria-label="Live cockpit onboarding"
      className="cb-reticle shrink-0 border-b border-accent/40 bg-panel px-4 py-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3"
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
          <span className="px-1.5 py-0.5 bg-accent-tint border border-accent/60 text-accent font-semibold rounded-sm">
            Interactive Preview
          </span>
          <span className="text-ink-primary font-semibold">
            6-Pilot Demo Fleet Loaded In Memory
          </span>
        </div>
        <p className="font-sans text-xs text-ink-secondary leading-relaxed text-pretty">
          Zero backend, zero storage writes. Connect your EVE Online pilots via PKCE SSO to
          replace this live preview with real ESI&nbsp;telemetry.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <Button variant="primary" size="sm" onClick={onConnect}>
          Connect with EVE SSO
        </Button>
        <Button variant="secondary" size="sm" onClick={onStartDemo}>
          Run Live Demo Worker
        </Button>
        <Link
          href="/trust"
          className="inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 border border-line bg-canvas rounded-sm font-mono text-xs uppercase tracking-wider text-ink-secondary hover:border-control hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Zero-Backend Proof
        </Link>
      </div>
    </section>
  );
};
