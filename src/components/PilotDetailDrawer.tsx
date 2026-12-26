import React, { useEffect, useId, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCharacterPresenter } from '../hooks/useCharacterPresenter';
import { requestConfirm } from '../hooks/useConfirm';
import { useNowMs } from '../hooks/useNowMs';
import { Link } from '../lib/navigation';
import { useBoundStore } from '../store/useBoundStore';
import {
  DEFAULT_CHARACTER_CONFIG,
  useCharacterConfigStore,
} from '../store/useCharacterConfigStore';
import { useSettingsStore } from '../store/useSettingsStore';
import {
  extractUrgentAlerts,
  getLockedOptionalPacks,
  resolveEffectiveWalletStatus,
} from '../utils/fleetSummary';
import { logger } from '../utils/logger';
import { Button } from './ui/Button';
import { CharacterPortrait } from './ui/CharacterPortrait';
import { DrawerScopePacks } from './ui/DrawerScopePacks';
import { DrawerTimersSection } from './ui/DrawerTimersSection';
import { StatusGlyph } from './ui/StatusGlyph';
import { ThresholdsTab } from './ui/ThresholdsTab';
import { VisibilityTab } from './ui/VisibilityTab';

type DrawerTabId = 'overview' | 'settings' | 'scopes';

const DRAWER_TABS: ReadonlyArray<{ id: DrawerTabId; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'settings', label: 'Settings' },
  { id: 'scopes', label: 'Scopes' },
];

export interface PilotDetailDrawerProps {
  characterId: string | null;
  pilotIds?: readonly string[];
  onSelectPilot?: (characterId: string) => void;
  onRemovePilot?: (characterId: string) => void | Promise<void>;
  onClose: () => void;
}

function isTypingElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export const PilotDetailDrawer: React.FC<PilotDetailDrawerProps> = ({
  characterId,
  pilotIds = [],
  onSelectPilot,
  onRemovePilot,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const tabRefs = useRef<Record<DrawerTabId, HTMLButtonElement | null>>({
    overview: null,
    settings: null,
    scopes: null,
  });
  const [activeTab, setActiveTab] = useState<DrawerTabId>('overview');
  const [isRemoving, setIsRemoving] = useState(false);

  const headingId = useId();
  const tabIdPrefix = useId();
  const isOpen = characterId !== null;
  const nowMs = useNowMs(isOpen);

  const status = useBoundStore(
    useShallow((state) => (characterId ? state.characters[characterId] : undefined))
  );
  const charConfig = useCharacterConfigStore((state) =>
    characterId ? state.configs[characterId] : undefined
  );
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const walletRed = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellow = useSettingsStore((state) => state.walletYellowThreshold);
  const presenter = useCharacterPresenter(status, characterId ?? '', nowMs);

  const currentIdx = characterId ? pilotIds.indexOf(characterId) : -1;
  const canStep = Boolean(onSelectPilot && pilotIds.length > 1 && currentIdx >= 0);

  const stepPilot = (delta: number) => {
    if (!canStep || !onSelectPilot) return;
    const nextIndex = (currentIdx + delta + pilotIds.length) % pilotIds.length;
    const nextId = pilotIds[nextIndex];
    if (nextId) onSelectPilot(nextId);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'any');
    if (isOpen && presenter) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [isOpen, presenter]);

  useEffect(() => {
    if (!isOpen || !canStep || !onSelectPilot) return;
    const handleStepKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || isTypingElement(event.target)) return;
      if (event.key === 'j' || event.key === 'J') {
        event.preventDefault();
        const nextId = pilotIds[(currentIdx + 1) % pilotIds.length];
        if (nextId) onSelectPilot(nextId);
      } else if (event.key === 'k' || event.key === 'K') {
        event.preventDefault();
        const prevId = pilotIds[(currentIdx - 1 + pilotIds.length) % pilotIds.length];
        if (prevId) onSelectPilot(prevId);
      }
    };
    window.addEventListener('keydown', handleStepKey);
    return () => window.removeEventListener('keydown', handleStepKey);
  }, [isOpen, canStep, currentIdx, pilotIds, onSelectPilot]);

  if (!characterId || !presenter || !status) {
    return <dialog ref={dialogRef} className="hidden" aria-hidden="true" />;
  }

  const isPointerOutside = (event: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const idx = DRAWER_TABS.findIndex((t) => t.id === activeTab);
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % DRAWER_TABS.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + DRAWER_TABS.length) % DRAWER_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = DRAWER_TABS.length - 1;
    else return;

    event.preventDefault();
    const nextTab = DRAWER_TABS[nextIdx]!.id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const handleRemovePilot = async () => {
    if (!onRemovePilot || isRemoving) return;
    const confirmed = await requestConfirm({
      title: `Remove ${presenter.displayName}`,
      description:
        'This removes the local EVE SSO tokens, cached ESI responses, per-pilot overrides, and diagnostic log entries for this character from this browser.',
      confirmLabel: 'Remove Pilot',
      cancelLabel: 'Cancel',
      variant: 'destructive',
    });
    if (!confirmed) return;

    setIsRemoving(true);
    try {
      await onRemovePilot(characterId);
      onClose();
    } catch (error) {
      logger.error(`[PilotDetailDrawer] Failed to remove character ${characterId}:`, error);
    } finally {
      setIsRemoving(false);
    }
  };

  const visibility = charConfig?.visibility ?? DEFAULT_CHARACTER_CONFIG.visibility;
  const walletLight = resolveEffectiveWalletStatus(status, charConfig, walletRed, walletYellow);
  const urgentAlerts = extractUrgentAlerts(status, visibility, walletLight);
  const intelLocked = !isMockMode && getLockedOptionalPacks(status.grantedScopes).includes('intel');
  const iskClass =
    walletLight === 'Red'
      ? 'text-status-red'
      : walletLight === 'Yellow'
        ? 'text-status-yellow'
        : 'text-ink-primary';

  const { timers, metrics, alerts } = presenter;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={onClose}
      onPointerDown={(event) => {
        pressedOutsideRef.current = isPointerOutside(event);
      }}
      onPointerUp={(event) => {
        if (pressedOutsideRef.current && isPointerOutside(event)) {
          onClose();
        }
        pressedOutsideRef.current = false;
      }}
      className="cb-drawer m-0 ml-auto h-dvh max-h-dvh w-full max-w-xl bg-canvas border-l border-control p-0 text-ink-primary rounded-none open:flex open:flex-col"
    >
      <div className="flex items-start justify-between gap-3 border-b border-line bg-panel p-4">
        <div className="flex items-center gap-3 min-w-0">
          <CharacterPortrait
            characterId={characterId}
            characterName={presenter.displayName}
            isMockMode={isMockMode}
          />
          <div className="min-w-0 space-y-1">
            <h2 id={headingId} className="font-sans text-lg font-semibold text-ink-primary truncate">
              {presenter.displayName}
            </h2>
            <p className="font-mono text-xs text-accent truncate">{presenter.locationText}</p>
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
              <span className="text-ink-secondary">
                ISK <span className={`${iskClass} font-semibold`}>{presenter.isk}</span>
              </span>
              <span className="text-ink-secondary">
                SP <span className="text-ink-primary font-semibold">{presenter.totalSp}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canStep && (
            <div className="inline-flex items-center border border-control bg-canvas rounded-sm font-mono text-[11px]">
              <button
                type="button"
                onClick={() => stepPilot(-1)}
                aria-label="Previous pilot"
                title="Previous pilot (K)"
                className="min-h-[36px] px-2 text-ink-secondary hover:text-ink-primary hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                Prev
              </button>
              <span className="px-1.5 text-ink-muted tabular-nums border-x border-line">
                {currentIdx + 1}/{pilotIds.length}
              </span>
              <button
                type="button"
                onClick={() => stepPilot(1)}
                aria-label="Next pilot"
                title="Next pilot (J)"
                className="min-h-[36px] px-2 text-ink-secondary hover:text-ink-primary hover:bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              >
                Next
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close pilot details"
            className="border border-control bg-canvas rounded-sm px-2.5 py-1.5 font-mono text-xs text-ink-secondary hover:border-accent hover:text-ink-primary transition-colors duration-150 min-h-[36px] min-w-[36px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Close
          </button>
        </div>
      </div>

      {/* Accessible Tablist */}
      <div
        role="tablist"
        aria-label="Pilot detail sections"
        className="flex border-b border-line bg-panel px-4 gap-1 font-mono text-xs overflow-x-auto shrink-0"
      >
        {DRAWER_TABS.map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              id={`${tabIdPrefix}-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              tabIndex={selected ? 0 : -1}
              onKeyDown={handleTabKeyDown}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-3 uppercase tracking-wider border-b-2 transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                selected
                  ? 'border-accent text-accent font-semibold'
                  : 'border-transparent text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Panels */}
      <div className="flex-1 overflow-y-auto p-4 font-mono text-xs tabular-nums">
        <div
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-overview`}
          hidden={activeTab !== 'overview'}
        >
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {presenter.authExpired && (
                <div
                  role="alert"
                  className="border border-status-yellow/60 bg-status-yellow/10 p-3 rounded-sm flex items-center justify-between gap-3"
                >
                  <div>
                    <p className="font-semibold uppercase text-status-yellow">OAuth Session Expired</p>
                    <p className="font-sans text-xs text-ink-secondary">
                      Re-authenticate this pilot to resume live ESI polling.
                    </p>
                  </div>
                  <Link
                    href={`/auth/login?characterId=${encodeURIComponent(characterId)}`}
                    className="shrink-0 border border-status-yellow bg-status-yellow/15 px-3 py-1.5 rounded-sm text-status-yellow font-semibold uppercase"
                  >
                    Re-Auth
                  </Link>
                </div>
              )}

              <section aria-label="Active alerts and intel" className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Active Alerts &amp; Intel
                </h3>
                {urgentAlerts.length > 0 ? (
                  <ul className="space-y-1.5">
                    {urgentAlerts.map((alert, idx) => (
                      <li
                        key={`${alert.domain}-${idx}`}
                        className={`border rounded-sm p-2.5 flex items-center gap-2 ${
                          alert.severity === 'red'
                            ? 'border-status-red/50 bg-status-red/10'
                            : 'border-status-yellow/50 bg-status-yellow/10'
                        }`}
                      >
                        <StatusGlyph status={alert.severity} size="sm" />
                        <span
                          className={`text-[10px] font-semibold uppercase shrink-0 ${
                            alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
                          }`}
                        >
                          {alert.domain}
                        </span>
                        <span className="font-sans text-xs text-ink-primary">{alert.message}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="border border-line bg-panel p-2.5 rounded-sm font-sans text-xs text-ink-secondary">
                    No active alerts for this pilot.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="border border-line bg-panel p-2.5 rounded-sm">
                    <p className="text-[10px] uppercase tracking-wider text-ink-muted">Active Ship</p>
                    <p className="font-sans text-xs text-ink-primary truncate mt-0.5">
                      {intelLocked ? 'Locked (Intel & Comms)' : metrics.activeShip}
                    </p>
                  </div>
                  <div className="border border-line bg-panel p-2.5 rounded-sm">
                    <p className="text-[10px] uppercase tracking-wider text-ink-muted">Jump Fatigue</p>
                    <p className="text-xs text-ink-primary mt-0.5">{metrics.fatigueTimer}</p>
                  </div>
                  <div className="border border-line bg-panel p-2.5 rounded-sm">
                    <p className="text-[10px] uppercase tracking-wider text-ink-muted">Jump Clones</p>
                    <p className="text-xs text-ink-primary mt-0.5">
                      {metrics.clonesCount} / {metrics.maxClones}
                    </p>
                  </div>
                  <div className="border border-line bg-panel p-2.5 rounded-sm">
                    <p className="text-[10px] uppercase tracking-wider text-ink-muted">Orders / Mail</p>
                    <p className="text-xs text-ink-primary mt-0.5">
                      {intelLocked
                        ? 'Locked (Intel & Comms)'
                        : `${metrics.activeOrders} orders · ${metrics.unreadMail} unread`}
                    </p>
                  </div>
                </div>
              </section>

              <DrawerTimersSection
                status={status}
                activeSkillFinishAt={timers.activeSkillFinishAt}
                queueFinishAt={timers.queueFinishAt}
                piTimers={timers.piTimers}
                indyTimers={timers.indyTimers}
                piAlerts={alerts.pi}
                indyAlerts={alerts.indy}
                nowMs={nowMs}
              />
            </div>
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-settings`}
          hidden={activeTab !== 'settings'}
        >
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <VisibilityTab key={`vis-${characterId}`} characterId={characterId} />
              <ThresholdsTab key={`thresh-${characterId}`} characterId={characterId} />

              {onRemovePilot && !isMockMode && (
                <section aria-labelledby="danger-zone-heading" className="border border-status-red/50 bg-status-red/5 p-4 rounded-sm space-y-3">
                  <h3 id="danger-zone-heading" className="font-mono text-xs font-semibold uppercase tracking-wider text-status-red">
                    Remove Pilot
                  </h3>
                  <p className="font-sans text-xs text-ink-secondary leading-relaxed">
                    Removes local OAuth tokens, cached ESI data, visibility overrides, and log entries
                    for {presenter.displayName} from this browser.
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    loading={isRemoving}
                    onClick={() => {
                      void handleRemovePilot();
                    }}
                  >
                    Remove Pilot
                  </Button>
                </section>
              )}
            </div>
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`${tabIdPrefix}-tab-scopes`}
          hidden={activeTab !== 'scopes'}
        >
          {activeTab === 'scopes' && (
            <DrawerScopePacks
              characterId={characterId}
              grantedScopes={presenter.grantedScopes}
              isMockMode={isMockMode}
            />
          )}
        </div>
      </div>
    </dialog>
  );
};
