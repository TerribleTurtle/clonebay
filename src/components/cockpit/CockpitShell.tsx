import React, { useEffect } from 'react';
import { useAppRouter, usePathname } from '../../lib/navigation';
import { isWorkbenchRoute, WORKBENCH_NAV_ITEMS } from './cockpitConfig';
import { CockpitProvider } from './CockpitContext';
import { NeoComRail } from './NeoComRail';
import { StatusMicroBar } from './StatusMicroBar';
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
    selectPilot,
    searchInputRef,
  } = useCockpit();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingElement(event.target)) return;

      const matchedNav = WORKBENCH_NAV_ITEMS.find((item) => item.shortcut === event.key);
      if (matchedNav) {
        event.preventDefault();
        router.push(matchedNav.href);
        return;
      }

      if (event.key === '/' && isWorkbenchRoute(pathname)) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if ((event.key === 'j' || event.key === 'J' || event.key === 'k' || event.key === 'K') && isWorkbenchRoute(pathname)) {
        const list = filteredPilots.length > 0 ? filteredPilots : pilots;
        if (list.length <= 1) return;
        event.preventDefault();
        const currentIdx = selectedPilotId
          ? list.findIndex((p) => p.characterId === selectedPilotId)
          : 0;
        const safeIdx = currentIdx < 0 ? 0 : currentIdx;
        const delta = event.key === 'j' || event.key === 'J' ? 1 : -1;
        const nextPilot = list[(safeIdx + delta + list.length) % list.length];
        if (nextPilot) selectPilot(nextPilot.characterId, false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [router, pathname, filteredPilots, pilots, selectedPilotId, selectPilot, searchInputRef]);

  const isWorkbench = isWorkbenchRoute(pathname);

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden w-full bg-canvas text-ink-primary flex flex-col md:flex-row">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-50 -translate-y-24 opacity-0 pointer-events-none focus:translate-y-0 focus:opacity-100 focus:pointer-events-auto px-4 py-2 bg-panel text-accent border border-accent font-mono text-xs uppercase tracking-wider rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Skip to main content
      </a>

      <NeoComRail />

      <div className="flex-1 min-w-0 flex flex-col lg:h-dvh lg:overflow-hidden">
        <TelemetryStrip />
        <main
          id="main-content"
          className={`flex-1 min-h-0 flex flex-col overflow-y-auto cb-scroll ${
            isWorkbench ? 'lg:overflow-hidden' : 'px-4 sm:px-6 py-4 sm:py-6'
          }`}
        >
          {children}
        </main>
        <StatusMicroBar />
      </div>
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
