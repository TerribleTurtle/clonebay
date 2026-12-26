import React, { useId, useRef, useState } from 'react';
import { useCharacterPresenter } from '../../hooks/useCharacterPresenter';
import { requestConfirm } from '../../hooks/useConfirm';
import { Link } from '../../lib/navigation';
import type { CharacterConfig, CharacterStatus } from '../../schemas/storage';
import { DEFAULT_CHARACTER_CONFIG } from '../../store/useCharacterConfigStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import {
  extractUrgentAlerts,
  getLockedOptionalPacks,
  resolveEffectiveWalletStatus,
} from '../../utils/fleetSummary';
import { logger } from '../../utils/logger';
import { Button } from '../ui/Button';
import { DrawerScopePacks } from '../ui/DrawerScopePacks';
import { DrawerTimersSection } from '../ui/DrawerTimersSection';
import { StatusGlyph } from '../ui/StatusGlyph';
import { ThresholdsTab } from '../ui/ThresholdsTab';
import { VisibilityTab } from '../ui/VisibilityTab';
import { PilotInspectorHeader } from './PilotInspectorHeader';

type InspectorTabId = 'telemetry' | 'config' | 'scopes';

const INSPECTOR_TABS: ReadonlyArray<{ id: InspectorTabId; label: string }> = [
  { id: 'telemetry', label: 'Telemetry' },
  { id: 'config', label: 'Config' },
  { id: 'scopes', label: 'Scopes' },
];

export interface PilotInspectorBodyProps {
  characterId: string;
  status: CharacterStatus;
  config: CharacterConfig | undefined;
  isMockMode: boolean;
  isPreviewMode: boolean;
  nowMs: number;
  pilotIds: readonly string[];
  headingId: string;
  headingTag?: 'h1' | 'h2';
  showCloseButton?: boolean;
  onSelectPilot: (charId: string) => void;
  onUpdateRoleTag: (charId: string, value: string) => void;
  onUpdateNote: (charId: string, value: string) => void;
  onRemovePilot?: (charId: string) => Promise<void>;
  onClose?: () => void;
}

export const PilotInspectorBody: React.FC<PilotInspectorBodyProps> = ({
  characterId,
  status,
  config,
  isMockMode,
  isPreviewMode,
  nowMs,
  pilotIds,
  headingId,
  headingTag = 'h2',
  showCloseButton = false,
  onSelectPilot,
  onUpdateRoleTag,
  onUpdateNote,
  onRemovePilot,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('telemetry');
  const [isRemoving, setIsRemoving] = useState(false);
  const [roleDraft, setRoleDraft] = useState(config?.roleTag ?? '');
  const [noteDraft, setNoteDraft] = useState(config?.note ?? '');
  const tabIdPrefix = useId();
  const removeHeadingId = useId();
  const [prevRoleProp, setPrevRoleProp] = useState(config?.roleTag ?? '');
  const [prevNoteProp, setPrevNoteProp] = useState(config?.note ?? '');
  const externalRole = config?.roleTag ?? '';
  const externalNote = config?.note ?? '';
  if (externalRole !== prevRoleProp) {
    setPrevRoleProp(externalRole);
    setRoleDraft(externalRole);
  }
  if (externalNote !== prevNoteProp) {
    setPrevNoteProp(externalNote);
    setNoteDraft(externalNote);
  }
  const tabRefs = useRef<Record<InspectorTabId, HTMLButtonElement | null>>({
    telemetry: null,
    config: null,
    scopes: null,
  });

  const walletRed = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellow = useSettingsStore((state) => state.walletYellowThreshold);
  const presenter = useCharacterPresenter(status, characterId, nowMs);

  if (!presenter) return null;

  const currentIdx = pilotIds.indexOf(characterId);
  const canStep = pilotIds.length > 1 && currentIdx >= 0;
  const stepPilot = (delta: number) => {
    if (!canStep) return;
    const nextId = pilotIds[(currentIdx + delta + pilotIds.length) % pilotIds.length];
    if (nextId) onSelectPilot(nextId);
  };

  const handleTabKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const idx = INSPECTOR_TABS.findIndex((t) => t.id === activeTab);
    let nextIdx = idx;
    if (event.key === 'ArrowRight') nextIdx = (idx + 1) % INSPECTOR_TABS.length;
    else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + INSPECTOR_TABS.length) % INSPECTOR_TABS.length;
    else if (event.key === 'Home') nextIdx = 0;
    else if (event.key === 'End') nextIdx = INSPECTOR_TABS.length - 1;
    else return;
    event.preventDefault();
    const nextTab = INSPECTOR_TABS[nextIdx]!.id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const handleRemove = async () => {
    if (!onRemovePilot || isRemoving) return;
    const confirmed = await requestConfirm({
      title: `Remove ${presenter.displayName}`,
      description:
        'Removes local EVE SSO tokens, cached ESI responses, per-pilot overrides, and logs for this character from this browser.',
      confirmLabel: 'Remove Pilot',
      cancelLabel: 'Cancel',
      variant: 'destructive',
    });
    if (!confirmed) return;
    setIsRemoving(true);
    try {
      await onRemovePilot(characterId);
      onClose?.();
    } catch (error) {
      logger.error(`[DockedPilotInspector] Failed to remove character ${characterId}:`, error);
    } finally {
      setIsRemoving(false);
    }
  };

  const visibility = config?.visibility ?? DEFAULT_CHARACTER_CONFIG.visibility;
  const walletLight = resolveEffectiveWalletStatus(status, config, walletRed, walletYellow);
  const urgentAlerts = extractUrgentAlerts(status, visibility, walletLight);
  const intelLocked =
    !isMockMode && !isPreviewMode && getLockedOptionalPacks(status.grantedScopes).includes('intel');
  const iskClass =
    walletLight === 'Red'
      ? 'text-status-red'
      : walletLight === 'Yellow'
        ? 'text-status-yellow'
        : 'text-ink-primary';

  return (
    <div className="flex flex-col h-full min-h-0 bg-bay text-ink-primary">
      <PilotInspectorHeader
        characterId={characterId}
        displayName={presenter.displayName}
        locationText={presenter.locationText}
        activeShip={presenter.metrics.activeShip}
        isk={presenter.isk}
        iskClass={iskClass}
        totalSp={presenter.totalSp}
        isMockOrPreview={isMockMode || isPreviewMode}
        headingId={headingId}
        headingTag={headingTag}
        canStep={canStep}
        currentIdx={currentIdx}
        totalPilots={pilotIds.length}
        showCloseButton={showCloseButton}
        roleDraft={roleDraft}
        noteDraft={noteDraft}
        onRoleDraftChange={setRoleDraft}
        onNoteDraftChange={setNoteDraft}
        onCommitRole={() => onUpdateRoleTag(characterId, roleDraft)}
        onCommitNote={() => onUpdateNote(characterId, noteDraft)}
        onStep={stepPilot}
        {...(onClose ? { onClose } : {})}
      />

      <div
        role="tablist"
        aria-label="Pilot inspector sections"
        className="flex border-b border-line bg-panel px-3 gap-1 font-mono text-[11px] shrink-0"
      >
        {INSPECTOR_TABS.map((tab) => {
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
              className={`min-h-[36px] px-2.5 uppercase tracking-wider border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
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

      <div className="flex-1 min-h-0 overflow-y-auto cb-scroll p-3 font-mono text-xs tabular-nums">
        <div role="tabpanel" aria-labelledby={`${tabIdPrefix}-tab-telemetry`} hidden={activeTab !== 'telemetry'}>
          {activeTab === 'telemetry' && (
            <div className="space-y-4">
              {presenter.authExpired && (
                <div role="alert" className="border border-status-yellow/60 bg-status-yellow/10 p-2.5 rounded-sm flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold uppercase text-status-yellow text-[11px]">OAuth Expired</p>
                    <p className="font-sans text-xs text-ink-secondary">Re-authorize via EVE SSO.</p>
                  </div>
                  <Link
                    href={`/auth/login?characterId=${encodeURIComponent(characterId)}`}
                    className="shrink-0 border border-status-yellow bg-status-yellow/15 px-2.5 py-1 rounded-sm text-status-yellow font-semibold uppercase text-[11px]"
                  >
                    Re-Auth
                  </Link>
                </div>
              )}

              <section aria-label="Active alerts" className="space-y-1.5">
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary">
                  Active Alerts ({urgentAlerts.length})
                </h3>
                {urgentAlerts.length > 0 ? (
                  <ul className="space-y-1">
                    {urgentAlerts.map((alert, idx) => (
                      <li
                        key={`${alert.domain}-${idx}`}
                        className={`border rounded-sm p-2 flex items-center gap-2 ${
                          alert.severity === 'red'
                            ? 'border-status-red/50 bg-status-red/10'
                            : 'border-status-yellow/50 bg-status-yellow/10'
                        }`}
                      >
                        <StatusGlyph status={alert.severity} size="sm" />
                        <span className={`text-[11px] font-semibold uppercase shrink-0 ${alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'}`}>
                          {alert.domain}
                        </span>
                        <span className="font-sans text-xs text-ink-primary">{alert.message}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="border border-line bg-panel p-2 rounded-sm font-sans text-xs text-ink-secondary">
                    All monitored systems nominal.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <div className="border border-line bg-panel p-2 rounded-sm">
                    <p className="text-[11px] uppercase tracking-wider text-ink-muted">Fatigue</p>
                    <p className="text-xs text-ink-primary mt-0.5">{presenter.metrics.fatigueTimer}</p>
                  </div>
                  <div className="border border-line bg-panel p-2 rounded-sm">
                    <p className="text-[11px] uppercase tracking-wider text-ink-muted">Clones</p>
                    <p className="text-xs text-ink-primary mt-0.5">
                      {presenter.metrics.clonesCount} / {presenter.metrics.maxClones}
                    </p>
                  </div>
                  <div className="border border-line bg-panel p-2 rounded-sm col-span-2">
                    <p className="text-[11px] uppercase tracking-wider text-ink-muted">Orders / Mail</p>
                    <p className="text-xs text-ink-primary mt-0.5">
                      {intelLocked
                        ? 'Locked (Intel & Comms)'
                        : `${presenter.metrics.activeOrders} orders · ${presenter.metrics.unreadMail} unread`}
                    </p>
                  </div>
                </div>
              </section>

              <DrawerTimersSection
                status={status}
                activeSkillFinishAt={presenter.timers.activeSkillFinishAt}
                queueFinishAt={presenter.timers.queueFinishAt}
                piTimers={presenter.timers.piTimers}
                indyTimers={presenter.timers.indyTimers}
                piAlerts={presenter.alerts.pi}
                indyAlerts={presenter.alerts.indy}
                nowMs={nowMs}
              />
            </div>
          )}
        </div>

        <div role="tabpanel" aria-labelledby={`${tabIdPrefix}-tab-config`} hidden={activeTab !== 'config'}>
          {activeTab === 'config' && (
            <div className="space-y-5">
              {isPreviewMode ? (
                <p className="border border-line bg-panel p-3 rounded-sm font-sans text-xs text-ink-secondary">
                  Preview mode keeps browser storage untouched. Start Demo Worker or connect via EVE
                  SSO to persist per-pilot tracking and wallet thresholds.
                </p>
              ) : (
                <>
                  <VisibilityTab key={`vis-${characterId}`} characterId={characterId} />
                  <ThresholdsTab key={`thresh-${characterId}`} characterId={characterId} />
                </>
              )}

              {onRemovePilot && !isMockMode && !isPreviewMode && (
                <section aria-labelledby={removeHeadingId} className="border border-status-red/50 bg-status-red/5 p-3 rounded-sm space-y-2.5">
                  <h3 id={removeHeadingId} className="font-mono text-xs font-semibold uppercase tracking-wider text-status-red">
                    Remove Pilot
                  </h3>
                  <p className="font-sans text-xs text-ink-secondary">
                    Deletes local OAuth tokens, cached ESI data, overrides, and logs for {presenter.displayName}.
                  </p>
                  <Button
                    variant="destructive"
                    size="sm"
                    loading={isRemoving}
                    onClick={() => {
                      void handleRemove();
                    }}
                  >
                    Remove Pilot
                  </Button>
                </section>
              )}
            </div>
          )}
        </div>

        <div role="tabpanel" aria-labelledby={`${tabIdPrefix}-tab-scopes`} hidden={activeTab !== 'scopes'}>
          {activeTab === 'scopes' && (
            <DrawerScopePacks
              characterId={characterId}
              grantedScopes={presenter.grantedScopes}
              isMockMode={isMockMode || isPreviewMode}
            />
          )}
        </div>
      </div>
    </div>
  );
};
