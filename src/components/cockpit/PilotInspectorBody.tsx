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
  closeLabel?: string;
  closeAfterRemove?: boolean;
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
  closeLabel,
  closeAfterRemove = true,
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
      if (closeAfterRemove) onClose?.();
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
        {...(closeLabel ? { closeLabel } : {})}
        roleDraft={roleDraft}
        noteDraft={noteDraft}
        onRoleDraftChange={setRoleDraft}
        onNoteDraftChange={setNoteDraft}
        onCommitRole={() => {
          const trimmed = roleDraft.trim();
          setRoleDraft(trimmed);
          onUpdateRoleTag(characterId, trimmed);
        }}
        onCommitNote={() => {
          const trimmed = noteDraft.trim();
          setNoteDraft(trimmed);
          onUpdateNote(characterId, trimmed);
        }}
        onStep={stepPilot}
        {...(onClose ? { onClose } : {})}
      />

      <div
        role="tablist"
        aria-label="Pilot inspector sections"
        className="flex border-b border-line/70 px-4 gap-4 font-sans text-xs shrink-0"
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
              className={`min-h-[36px] border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                selected
                  ? 'border-b-accent text-ink-primary font-medium'
                  : 'border-b-transparent text-ink-muted hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto cb-scroll px-4 py-3.5 font-mono text-xs tabular-nums">
        <div role="tabpanel" aria-labelledby={`${tabIdPrefix}-tab-telemetry`} hidden={activeTab !== 'telemetry'}>
          {activeTab === 'telemetry' && (
            <div className="space-y-5">
              {presenter.authExpired && (
                <div role="alert" className="border-l-2 border-status-yellow pl-3 py-1 flex items-center justify-between gap-2">
                  <p className="font-sans text-xs text-status-yellow">OAuth session expired</p>
                  <Link
                    href={`/auth/login?characterId=${encodeURIComponent(characterId)}`}
                    className="shrink-0 font-sans text-xs font-medium text-status-yellow underline underline-offset-4"
                  >
                    Re-Auth
                  </Link>
                </div>
              )}

              {urgentAlerts.length > 0 && (
                <section aria-label="Active alerts" className="space-y-2">
                  <h3 className="font-sans text-xs font-medium text-ink-secondary">
                    Alerts ({urgentAlerts.length})
                  </h3>
                  <ul className="space-y-2">
                    {urgentAlerts.map((alert, idx) => (
                      <li
                        key={`${alert.domain}-${idx}`}
                        className={`border-l-2 pl-2.5 py-0.5 flex items-baseline gap-2 ${
                          alert.severity === 'red' ? 'border-status-red' : 'border-status-yellow'
                        }`}
                      >
                        <span
                          className={`text-[11px] font-medium uppercase shrink-0 ${
                            alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
                          }`}
                        >
                          {alert.domain}
                        </span>
                        <span className="font-sans text-xs text-ink-primary">{alert.message}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 pt-3 border-t border-line/50">
                <div>
                  <dt className="font-sans text-[11px] text-ink-muted">Fatigue</dt>
                  <dd className="text-xs text-ink-primary mt-0.5">{presenter.metrics.fatigueTimer}</dd>
                </div>
                <div>
                  <dt className="font-sans text-[11px] text-ink-muted">Jump Clones</dt>
                  <dd className="text-xs text-ink-primary mt-0.5">
                    {presenter.metrics.clonesCount} / {presenter.metrics.maxClones}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-sans text-[11px] text-ink-muted">Orders &amp; Mail</dt>
                  <dd className="text-xs text-ink-primary mt-0.5">
                    {intelLocked
                      ? 'Locked (Intel & Comms)'
                      : `${presenter.metrics.activeOrders} orders · ${presenter.metrics.unreadMail} unread`}
                  </dd>
                </div>
              </dl>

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
                <p className="font-sans text-xs text-ink-secondary leading-relaxed">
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
                <section aria-labelledby={removeHeadingId} className="border-t border-status-red/40 pt-4 space-y-2.5">
                  <h3 id={removeHeadingId} className="font-sans text-xs font-medium text-status-red">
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
