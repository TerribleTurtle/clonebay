import React from 'react';
import { Link, usePathname } from '../../lib/navigation';
import {
  normalizePathname,
  UTILITY_NAV_ITEMS,
  WORKBENCH_NAV_ITEMS,
  type WorkbenchId,
} from './cockpitConfig';
import { useCockpit } from './useCockpit';

function WorkbenchIcon({ id }: { id: WorkbenchId }) {
  return (
    <svg
      className="w-4 h-4 shrink-0"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
      focusable="false"
    >
      {id === 'ops' && (
        <>
          <rect x="2" y="2" width="12" height="4" />
          <line x1="2" y1="9" x2="14" y2="9" />
          <line x1="2" y1="13" x2="10" y2="13" />
        </>
      )}
      {id === 'fleet' && (
        <>
          <rect x="2" y="2" width="5" height="5" />
          <rect x="9" y="2" width="5" height="5" />
          <rect x="2" y="9" width="5" height="5" />
          <rect x="9" y="9" width="5" height="5" />
        </>
      )}
      {id === 'pi' && (
        <>
          <circle cx="8" cy="8" r="5.5" />
          <ellipse cx="8" cy="8" rx="5.5" ry="2.2" />
        </>
      )}
      {id === 'industry' && (
        <>
          <polygon points="8,1.5 14,5 14,11 8,14.5 2,11 2,5" />
          <circle cx="8" cy="8" r="2" />
        </>
      )}
    </svg>
  );
}

function UtilityIcon({ href }: { href: string }) {
  return (
    <svg
      className="w-4 h-4 shrink-0"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
      focusable="false"
    >
      {href === '/settings' && (
        <>
          <circle cx="8" cy="8" r="2.5" />
          <path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4" />
        </>
      )}
      {href === '/trust' && <path d="M8 1.5L13.5 3.5V8c0 3.2-2.2 5.4-5.5 6.5C4.7 13.4 2.5 11.2 2.5 8V3.5L8 1.5Z" />}
      {href === '/debug' && (
        <>
          <rect x="2" y="2.5" width="12" height="11" />
          <path d="M5 6.5l2 1.5-2 1.5M9 9.5h2.5" />
        </>
      )}
    </svg>
  );
}

export const NeoComRail: React.FC = () => {
  const pathname = normalizePathname(usePathname());
  const { totals } = useCockpit();

  return (
    <>
      <aside className="hidden md:flex flex-col w-16 lg:w-[74px] shrink-0 bg-rail border-r border-line select-none">
        <Link
          href="/"
          aria-label="CB Clone Bay Ops Desk"
          className="h-10 border-b border-line flex items-center justify-center gap-1.5 text-accent hover:bg-panel transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
        >
          <svg
            className="w-3.5 h-3.5 shrink-0"
            viewBox="0 0 12 12"
            aria-hidden="true"
            focusable="false"
          >
            <polygon points="6,1 11,6 6,11 1,6" fill="currentColor" />
          </svg>
          <span
            translate="no"
            aria-hidden="true"
            className="font-mono text-[11px] font-bold tracking-[0.14em] text-ink-primary"
          >
            CB
          </span>
        </Link>

        <nav aria-label="Primary" className="flex-1 flex flex-col py-2 gap-1 px-1">
          {WORKBENCH_NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const showRedPip = item.id === 'ops' && totals.redPilots > 0;
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                title={`${item.label} (${item.shortcut})`}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[48px] px-1 py-1.5 rounded-sm border font-mono text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'border-accent bg-accent-tint text-accent font-semibold'
                    : 'border-transparent text-ink-secondary hover:bg-panel hover:text-ink-primary'
                }`}
              >
                <span className="absolute top-1 left-1 text-[11px] text-ink-muted leading-none">
                  {item.shortcut}
                </span>
                {showRedPip && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 right-1 px-1 bg-status-red text-canvas text-[11px] font-bold leading-tight rounded-sm tabular-nums"
                  >
                    {totals.redPilots}
                  </span>
                )}
                <WorkbenchIcon id={item.id} />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>

        <nav aria-label="System" className="border-t border-line py-2 px-1 flex flex-col gap-1">
          {UTILITY_NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                title={item.label}
                className={`flex flex-col items-center justify-center gap-0.5 min-h-[42px] px-1 py-1 rounded-sm border font-mono text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'border-accent bg-accent-tint text-accent font-semibold'
                    : 'border-transparent text-ink-muted hover:bg-panel hover:text-ink-primary'
                }`}
              >
                <UtilityIcon href={item.href} />
                <span className="truncate max-w-full">{item.shortLabel}</span>
              </Link>
            );
          })}
        </nav>
      </aside>

      <nav
        aria-label="Mobile workbenches"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 bg-rail border-t border-line grid grid-cols-5"
      >
        {WORKBENCH_NAV_ITEMS.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.id}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 font-mono text-[11px] uppercase tracking-wider border-t-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                active
                  ? 'border-accent text-accent bg-accent-tint font-semibold'
                  : 'border-transparent text-ink-secondary hover:text-ink-primary'
              }`}
            >
              <WorkbenchIcon id={item.id} />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
        <Link
          href="/settings"
          aria-current={pathname === '/settings' ? 'page' : undefined}
          className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 font-mono text-[11px] uppercase tracking-wider border-t-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
            pathname === '/settings'
              ? 'border-accent text-accent bg-accent-tint font-semibold'
              : 'border-transparent text-ink-secondary hover:text-ink-primary'
          }`}
        >
          <UtilityIcon href="/settings" />
          <span>Cfg</span>
        </Link>
      </nav>
    </>
  );
};
