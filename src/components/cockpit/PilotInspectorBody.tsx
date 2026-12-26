import React, { useId, useRef, useState } from 'react';
import { useCharacterPresenter } from '../../hooks/useCharacterPresenter';
import { requestConfirm } from '../../hooks/useConfirm';
import { Link } from '../../lib/navigation';
import {
  PILOT_NOTE_MAX_LENGTH,
  ROLE_TAG_MAX_LENGTH,
  type CharacterConfig,
  type CharacterStatus,
} from '../../schemas/storage';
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

type InspectorTabId = 'timers' | 'config' | 'scopes';

const INSPECTOR_TABS: ReadonlyArray<{ id: InspectorTabId; label: string }> = [
  { id: 'timers', label: 'Timers' },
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
  onSelectPilot,
  onUpdateRoleTag,
  onUpdateNote,
  onRemovePilot,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<InspectorTabId>('timers');
  const [isRemoving, setIsRemoving] = useState(false);
  const [roleDraft, setRoleDraft] = useState(config?.roleTag ?? '');
  const [noteDraft, setNoteDraft] = useState(config?.note ?? '');
  const tabIdPrefix = useId();
  const roleInputId = useId();
  const noteInputId = useId();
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
    timers: null,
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
  const subtitleParts = [
    presenter.locationText,
    presenter.metrics.activeShip,
    roleDraft.trim() || undefined,
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  return (
    <div className="flex flex-col h-full min-h-0 bg-bay text-ink-primary">
      <PilotInspectorHeader
        characterId={characterId}
        displayName={presenter.displayName}
        subtitle={subtitleParts.join(' · ')}
        isMockOrPreview={isMockMode || isPreviewMode}
        headingId={headingId}
        headingTag={headingTag}
        canStep={canStep}
        currentIdx={currentIdx}
        totalPilots={pilotIds.length}
        onStep={stepPilot}
        {...(onClose ? { onClose } : {})}
      />

      <div
        role="tablist"
        aria-label="Pilot details sections"
        className="flex border-b border-line/70 px-5 gap-5 font-sans text-xs shrink-0"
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
              className={`min-h-[40px] border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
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

      <div className="flex-1 min-h-0 overflow-y-auto cb-scroll px-5 py-4 font-mono text-xs tabular-nums">
        <div role="tabpanel" aria-labelledby={`${tabIdPrefix}-tab-timers`} hidden={activeTab !== 'timers'}>
          {activeTab === 'timers' && (
            <div className="space-y-5">
              {presenter.authExpired && (
                <div
                  role="alert"
                  className="bg-status-yellow/10 border border-status-yellow/40 rounded-sm px-3 py-2 flex items-center justify-between gap-2"
                >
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
                    Active Alerts
                  </h3>
                  <ul className="space-y-2">
                    {urgentAlerts.map((alert, idx) => (
                      <li
                        key={`${alert.domain}-${idx}`}
                        className="bg-panel/80 border border-line/70 rounded-sm px-3 py-2.5 flex items-baseline gap-2.5"
                      >
                        <span
                          className={`text-[11px] font-semibold uppercase tracking-wide shrink-0 ${
                            alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
                          }`}
                        >
                          {alert.domain === 'WALLET' ? 'ISK' : alert.domain}
                        </span>
                        <span className="font-sans text-xs text-ink-primary leading-snug">
                          {alert.message}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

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

              {noteDraft.trim() && (
                <section aria-label="Pilot note" className="pt-3 border-t border-line/50 space-y-1">
                  <h3 className="font-sans text-[11px] font-medium text-ink-muted">Note</h3>
                  <p className="font-sans text-xs text-ink-secondary leading-relaxed text-pretty">
                    {noteDraft.trim()}
                  </p>
                </section>
              )}
            </div>
          )}
        </div>

        <div role="tabpanel" aria-labelledby={`${tabIdPrefix}-tab-config`} hidden={activeTab !== 'config'}>
          {activeTab === 'config' && (
            <div className="space-y-5">
              <section aria-label="Role and note" className="space-y-3">
                <h3 className="font-sans text-xs font-medium text-ink-secondary">
                  Role &amp; Pilot Note
                </h3>
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label htmlFor={roleInputId} className="block font-sans text-xs text-ink-muted">
                      Role
                    </label>
                    <input
                      id={roleInputId}
                      type="text"
                      maxLength={ROLE_TAG_MAX_LENGTH}
                      value={roleDraft}
                      onChange={(event) => setRoleDraft(event.target.value)}
                      onBlur={() => {
                        const trimmed = roleDraft.trim();
                        setRoleDraft(trimmed);
                        onUpdateRoleTag(characterId, trimmed);
                      }}
                      placeholder="e.g. PI / Indy, WH Scout"
                      className="w-full h-8 px-2.5 bg-canvas border border-control rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:border-accent"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor={noteInputId} className="block font-sans text-xs text-ink-muted">
                      Note
                    </label>
                    <textarea
                      id={noteInputId}
                      rows={2}
                      maxLength={PILOT_NOTE_MAX_LENGTH}
                      value={noteDraft}
                      onChange={(event) => setNoteDraft(event.target.value)}
                      onBlur={() => {
                        const trimmed = noteDraft.trim();
                        setNoteDraft(trimmed);
                        onUpdateNote(characterId, trimmed);
                      }}
                      placeholder="Pilot checklist or operational note..."
                      className="w-full px-2.5 py-1.5 bg-canvas border border-control rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted resize-none focus-visible:outline-none focus-visible:border-accent"
                    />
                  </div>
                </div>
              </section>

              {isPreviewMode ? (
                <p className="font-sans text-xs text-ink-secondary leading-relaxed pt-3 border-t border-line/50">
                  Preview mode keeps browser storage untouched. Start Demo Worker or connect via EVE
                  SSO to persist per-pilot tracking and wallet thresholds.
                </p>
              ) : (
                <div className="space-y-5 pt-3 border-t border-line/50">
                  <VisibilityTab key={`vis-${characterId}`} characterId={characterId} />
                  <ThresholdsTab key={`thresh-${characterId}`} characterId={characterId} />
                </div>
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

      <div className="shrink-0 border-t border-line/70 px-5 py-3 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-muted tabular-nums bg-canvas/40">
        <span>
          Fatigue <strong className="text-ink-primary font-medium">{presenter.metrics.fatigueTimer}</strong>
        </span>
        <span>
          Clones{' '}
          <strong className="text-ink-primary font-medium">
            {presenter.metrics.clonesCount}/{presenter.metrics.maxClones}
          </strong>
        </span>
        <span>
          Orders{' '}
          <strong className="text-ink-primary font-medium">
            {intelLocked ? 'Locked' : presenter.metrics.activeOrders}
          </strong>
        </span>
      </div>
    </div>
  );
};
