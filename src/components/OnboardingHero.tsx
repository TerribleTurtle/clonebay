import React from 'react';
import { Button } from './ui/Button';

export interface OnboardingHeroProps {
  onConnect: () => void;
  onTryDemo: () => void;
}

const TRUST_PILLARS = [
  {
    title: 'Zero Backend',
    detail: 'All ESI requests run directly from your browser to CCP servers with no relay or token database.',
  },
  {
    title: 'Minimal Opt-In Scopes',
    detail: 'Starts with Core Chores only. Expand Intel & Comms or Corp Director packs per pilot anytime.',
  },
  {
    title: 'Local Browser Storage',
    detail: 'EVE SSO tokens stay in browser IndexedDB. Demo Fleet runs isolated without touching live data.',
  },
] as const;

export const OnboardingHero: React.FC<OnboardingHeroProps> = ({
  onConnect,
  onTryDemo,
}) => {
  return (
    <section
      aria-label="Get started with Clone Bay"
      className="border border-eve-border bg-eve-panel p-6 sm:p-10 text-zinc-100 font-sans"
    >
      <div className="max-w-3xl space-y-5">
        <div className="inline-flex items-center gap-2 border border-eve-border bg-eve-void px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-zinc-400">
          <span className="h-1.5 w-1.5 bg-status-cyan" aria-hidden="true" />
          Browser-Only Multibox Telemetry
        </div>

        <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-100">
          5-second chore radar for EVE Online multiboxers
        </h2>

        <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-2xl">
          Check skill queues, planetary extraction timers, industry slots, and wallet alerts across
          all your alts in one tab. No desktop install, no backend server.
        </p>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
          <Button
            type="button"
            variant="success"
            onClick={onConnect}
            className="px-5 py-2.5 text-xs font-semibold"
          >
            Connect EVE Character
          </Button>
          <Button
            type="button"
            variant="default"
            onClick={onTryDemo}
            className="px-5 py-2.5 text-xs font-semibold"
          >
            Try Demo Fleet
          </Button>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-eve-border grid grid-cols-1 md:grid-cols-3 gap-4">
        {TRUST_PILLARS.map((pillar) => (
          <div
            key={pillar.title}
            className="border border-eve-border bg-eve-void p-4 space-y-1.5"
          >
            <h3 className="font-mono text-xs font-semibold uppercase tracking-wider text-zinc-200">
              {pillar.title}
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">{pillar.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
};
