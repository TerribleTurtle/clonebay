import React, { useEffect } from 'react';
import { Link, useAppRouter, usePathname } from '../../lib/navigation';
import { isWorkbenchRoute, WORKBENCH_NAV_ITEMS } from './cockpitConfig';
import { CockpitProvider } from './CockpitContext';
import { TelemetryStrip } from './TelemetryStrip';
import { useCockpit } from './useCockpit';

function isTypingElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const CockpitShellInner: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useAppRouter();
  const pathname = usePathname();
  const {
    filteredPilots,
    pilots,
    selectedPilotId,
    inspectorOpen,
    selectPilot,
    searchInputRef,
  } = useCockpit();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingElement(event.target)) return;

      if (inspectorOpen) {
        if (
          (event.key === 'j' || event.key === 'J' || event.key === 'k' || event.key === 'K') &&
          isWorkbenchRoute(pathname)
        ) {
          const list = filteredPilots.length > 0 ? filteredPilots : pilots;
          if (list.length <= 1) return;
          event.preventDefault();
          const currentIdx = selectedPilotId
            ? list.findIndex((p) => p.characterId === selectedPilotId)
            : 0;
          const safeIdx = currentIdx < 0 ? 0 : currentIdx;
          const delta = event.key === 'j' || event.key === 'J' ? 1 : -1;
          const nextPilot = list[(safeIdx + delta + list.length) % list.length];
          if (nextPilot) selectPilot(nextPilot.characterId, true);
        }
        return;
      }

      const matchedNav = WORKBENCH_NAV_ITEMS.find((item) => item.shortcut === event.key);
      if (matchedNav && isWorkbenchRoute(pathname)) {
        event.preventDefault();
        router.push(matchedNav.href);
        return;
      }

      if (event.key === '/' && isWorkbenchRoute(pathname)) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router, pathname, filteredPilots, pilots, selectedPilotId, inspectorOpen, selectPilot, searchInputRef]);

  const isWorkbench = isWorkbenchRoute(pathname);

  return (
    <div className="min-h-dvh w-full bg-canvas text-ink-primary flex flex-col">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-50 -translate-y-24 opacity-0 pointer-events-none focus:translate-y-0 focus:opacity-100 focus:pointer-events-auto px-4 py-2 bg-panel text-accent border border-accent font-mono text-xs uppercase tracking-wider rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Skip to main content
      </a>

      <TelemetryStrip />

      <main
        id="main-content"
        className={`flex-1 w-full ${isWorkbench ? '' : 'max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8'}`}
      >
        {children}
      </main>

      <footer className="mt-auto border-t border-line/40 px-4 sm:px-6 py-4">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 font-sans text-xs text-ink-muted">
          <span>Browser-only · Unofficial EVE Online fan tool</span>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/trust" className="hover:text-ink-primary transition-colors duration-150">
              Trust
            </Link>
            <Link href="/privacy" className="hover:text-ink-primary transition-colors duration-150">
              Privacy
            </Link>
            <Link href="/debug" className="hover:text-ink-primary transition-colors duration-150">
              Diagnostics
            </Link>
            <a
              href="https://github.com/TerribleTurtle/clonebay"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-ink-primary transition-colors duration-150"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};

export interface CockpitShellProps {
  children: React.ReactNode;
  enableWorker?: boolean;
}

export const CockpitShell: React.FC<CockpitShellProps> = ({ children, enableWorker = true }) => {
  return (
    <CockpitProvider enableWorker={enableWorker}>
      <CockpitShellInner>{children}</CockpitShellInner>
    </CockpitProvider>
  );
};
