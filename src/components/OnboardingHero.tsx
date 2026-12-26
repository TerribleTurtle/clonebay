import React from 'react';
import { Link } from '../lib/navigation';
import { Button } from './ui/Button';

export interface OnboardingHeroProps {
  onConnect: () => void;
  onTryDemo: () => void;
}

const TRUST_PILLARS = [
  {
    title: 'Zero Backend',
    detail:
      'Every EVE SSO login and ESI telemetry call goes directly from your browser tab to CCP servers with no proxy.',
  },
  {
    title: 'Opt-In Scope Packs',
    detail:
      'Start with Core Chores only. Add Intel & Comms or Corp Director scopes per pilot whenever you need them.',
  },
  {
    title: 'Local Browser Storage',
    detail:
      'OAuth tokens stay inside browser IndexedDB on this origin. Demo Fleet runs offline without touching live data.',
  },
] as const;

export const OnboardingHero: React.FC<OnboardingHeroProps> = ({
  onConnect,
  onTryDemo,
}) => {
  return (
    <section
      aria-labelledby="onboarding-heading"
      className="border border-line bg-panel p-6 sm:p-10 text-ink-primary font-sans rounded-none"
    >
      <div className="max-w-3xl space-y-5">
        <h1
          id="onboarding-heading"
          className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink-primary text-balance"
        >
          Track skill queues, PI, and industry across every EVE alt in one tab
        </h1>

        <p className="text-sm sm:text-base text-ink-secondary leading-relaxed max-w-[65ch] text-pretty">
          Catch expired planetary extractors, empty manufacturing slots, paused skill queues, and
          low wallets in seconds. Clone Bay runs in your browser with zero backend infrastructure.
        </p>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 pt-1">
          <Button variant="primary" onClick={onConnect}>
            Connect EVE Character
          </Button>
          <Button variant="secondary" onClick={onTryDemo}>
            Try Demo Fleet
          </Button>
          <Link
            href="/trust"
            className="min-h-[44px] inline-flex items-center justify-center px-3 font-mono text-xs uppercase tracking-wider text-accent hover:text-accent-hover transition-colors duration-150 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Verify OpSec &amp; Scopes
          </Link>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-line grid grid-cols-1 md:grid-cols-3 gap-4">
        {TRUST_PILLARS.map((pillar) => (
          <div
            key={pillar.title}
            className="border border-line bg-canvas p-4 space-y-1.5 rounded-sm"
          >
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-primary">
              {pillar.title}
            </h2>
            <p className="text-sm text-ink-secondary leading-relaxed text-pretty">{pillar.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
