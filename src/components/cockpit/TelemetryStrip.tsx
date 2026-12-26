import React from 'react';
import { Link, usePathname } from '../../lib/navigation';
import {
  isWorkbenchRoute,
  normalizePathname,
  WORKBENCH_NAV_ITEMS,
} from './cockpitConfig';
import { useCockpit } from './useCockpit';

const SettingsGearIcon: React.FC = () => (
  <svg
    className="w-4 h-4"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
  </svg>
);

export const TelemetryStrip: React.FC = () => {
  const pathname = usePathname();
  const normalizedPath = normalizePathname(pathname);
  const isWorkbench = isWorkbenchRoute(pathname);
  const {
    isMockMode,
    isPreviewMode,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    refreshFleet,
    toggleMockMode,
    addPilot,
  } = useCockpit();

  return (
    <header className="sticky top-0 z-30 shrink-0 bg-canvas/95 backdrop-blur-sm border-b border-line/70 px-4 sm:px-6">
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-4 gap-y-1 sm:h-14">
        <div className="flex items-center justify-between sm:justify-start gap-6 min-w-0 w-full sm:w-auto h-12 sm:h-full">
          <Link
            href="/"
            className="inline-flex items-center gap-2 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            <svg
              className="w-4 h-4 text-accent shrink-0"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              <polygon
                points="8,1.5 14.5,8 8,14.5 1.5,8"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <polygon points="8,5 11,8 8,11 5,8" fill="currentColor" />
            </svg>
            <span
              translate="no"
              className="font-sans text-sm font-semibold tracking-tight text-ink-primary"
            >
              Clone Bay
            </span>
          </Link>

          <nav aria-label="Primary" className="hidden sm:flex items-center gap-2 h-full">
            {WORKBENCH_NAV_ITEMS.map((item) => {
              const active =
                normalizedPath === item.href ||
                (item.href === '/' && normalizedPath === '/fleet');
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  title={`${item.label} (${item.shortcut})`}
                  className={`h-full inline-flex items-center px-3 font-sans text-sm border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    active
                      ? 'border-b-accent text-ink-primary font-medium'
                      : 'border-b-transparent text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex sm:hidden items-center gap-2">
            <Link
              href="/settings"
              aria-label="Settings"
              aria-current={normalizedPath === '/settings' ? 'page' : undefined}
              className="h-9 w-9 inline-flex items-center justify-center rounded-sm text-ink-muted hover:text-ink-primary hover:bg-panel focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <SettingsGearIcon />
            </Link>
            <button
              type="button"
              onClick={addPilot}
              className="h-9 px-3 bg-accent text-canvas font-sans font-semibold rounded-sm text-xs hover:bg-accent-hover transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Connect
            </button>
          </div>
        </div>

        <nav
          aria-label="Mobile sections"
          className="flex sm:hidden items-center gap-2 w-full border-t border-line/50"
        >
          {WORKBENCH_NAV_ITEMS.map((item) => {
            const active =
              normalizedPath === item.href ||
              (item.href === '/' && normalizedPath === '/fleet');
            return (
              <Link
                key={item.id}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[40px] inline-flex items-center px-3 font-sans text-sm border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                  active
                    ? 'border-b-accent text-ink-primary font-medium'
                    : 'border-b-transparent text-ink-muted hover:text-ink-primary'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          {isWorkbench && (
            <div className="relative flex items-center">
              <label htmlFor="cockpit-search" className="sr-only">
                Search pilots, systems, or role tags
              </label>
              <svg
                className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 pointer-events-none"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
                aria-hidden="true"
                focusable="false"
              >
                <circle cx="7" cy="7" r="4.5" />
                <line x1="10.5" y1="10.5" x2="14" y2="14" />
              </svg>
              <input
                ref={searchInputRef}
                id="cockpit-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search..."
                className="h-8 w-40 md:w-52 pl-8 pr-2.5 bg-panel/80 border border-line rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:border-control focus-visible:ring-1 focus-visible:ring-accent"
              />
            </div>
          )}

          {isWorkbench && !isPreviewMode && (
            <button
              type="button"
              onClick={refreshFleet}
              className="h-8 px-2.5 rounded-sm font-sans text-xs text-ink-secondary hover:text-ink-primary hover:bg-panel transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Sync
            </button>
          )}

          {isMockMode && (
            <button
              type="button"
              onClick={() => {
                void toggleMockMode();
              }}
              className="h-8 px-2.5 rounded-sm font-sans text-xs text-status-yellow hover:bg-status-yellow/10 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Exit Demo
            </button>
          )}

          <Link
            href="/settings"
            aria-label="Settings"
            aria-current={normalizedPath === '/settings' ? 'page' : undefined}
            title="Settings"
            className={`h-8 w-8 inline-flex items-center justify-center rounded-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              normalizedPath === '/settings'
                ? 'bg-panel text-accent'
                : 'text-ink-muted hover:text-ink-primary hover:bg-panel'
            }`}
          >
            <SettingsGearIcon />
          </Link>

          <button
            type="button"
            onClick={addPilot}
            className="h-8 px-3.5 bg-accent text-canvas font-sans font-semibold rounded-sm text-xs hover:bg-accent-hover transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Connect Pilot
          </button>
        </div>
      </div>
    </header>
  );
};
