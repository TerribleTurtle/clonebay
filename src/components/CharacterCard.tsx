import { useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCharacterPresenter } from '../hooks/useCharacterPresenter';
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
import { CharacterMetrics } from './ui/CharacterMetrics';
import { CharacterPortrait } from './ui/CharacterPortrait';
import { CharacterSettingsDialog } from './ui/CharacterSettingsDialog';
import { CharacterStatusBoard } from './ui/CharacterStatusBoard';
import { SkeletonText } from './ui/SkeletonText';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';

const MAX_INLINE_ALERTS = 2;

interface CharacterCardProps {
  characterId: string;
  onInspect?: (id: string) => void;
  onRemove?: (id: string) => void | Promise<void>;
}

export function CharacterCard({ characterId, onInspect, onRemove }: CharacterCardProps) {
  const status = useBoundStore(useShallow((state) => state.characters[characterId]));
  const charConfig = useCharacterConfigStore((state) => state.configs[characterId]);
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const walletRed = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellow = useSettingsStore((state) => state.walletYellowThreshold);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const visibility = charConfig?.visibility ?? DEFAULT_CHARACTER_CONFIG.visibility;

  const handleRemove = async () => {
    try {
      if (onRemove) {
        await onRemove(characterId);
      }
    } catch (e) {
      logger.error('[CharacterCard] Failed to remove character ' + characterId + ' from IDB:', e);
    }
  };

  const presenter = useCharacterPresenter(status, characterId);
  if (!presenter || !status) return null;

  const walletStatusLight = resolveEffectiveWalletStatus(
    status,
    charConfig,
    walletRed,
    walletYellow
  );
  const urgentAlerts = extractUrgentAlerts(status, visibility, walletStatusLight).filter(
    (alert) => alert.domain !== 'AUTH'
  );
  const visibleAlerts = urgentAlerts.slice(0, MAX_INLINE_ALERTS);
  const extraAlertCount = Math.max(0, urgentAlerts.length - visibleAlerts.length);
  const lockedPacks = isMockMode ? [] : getLockedOptionalPacks(status.grantedScopes);

  const hasRedAlert = urgentAlerts.some((alert) => alert.severity === 'red');
  const hasYellowAlert = urgentAlerts.some((alert) => alert.severity === 'yellow');
  const cardBorderClass = presenter.authExpired
    ? 'border-status-yellow/80 hover:border-status-yellow'
    : hasRedAlert
      ? 'border-status-red/60 hover:border-status-red'
      : hasYellowAlert
        ? 'border-status-yellow/50 hover:border-status-yellow'
        : 'border-eve-border hover:border-zinc-600';

  return (
    <div
      className={`bg-eve-panel rounded-none border ${cardBorderClass} transition-colors flex flex-col h-full min-h-[220px] relative`}
      role="article"
      aria-label={`Character Card for ${presenter.displayName}`}
    >
      <div className="absolute top-2 right-2 flex items-center gap-1 z-10">
        <button
          type="button"
          onClick={() => setIsSettingsOpen(true)}
          className="text-zinc-400 hover:text-amber-500 active:text-amber-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan font-mono text-xs cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center leading-none transition-colors"
          title="Settings"
        >
          [⚙]
        </button>
        <button
          type="button"
          onClick={handleRemove}
          className="text-zinc-400 hover:text-status-red active:text-status-red focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-red font-mono text-xs cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center leading-none transition-colors"
          title="Remove Character"
        >
          [X]
        </button>
      </div>

      <div className="flex flex-row items-start gap-3 sm:gap-4 p-4 pb-2">
        <CharacterPortrait
          characterId={characterId}
          characterName={presenter.displayName}
          isMockMode={isMockMode}
        />

        <div className="flex-1 flex flex-col justify-center min-w-0 pt-1">
          <h2 className="text-lg font-semibold text-zinc-100 truncate tracking-tight font-sans mb-1 pr-24">
            {presenter.displayName}
          </h2>

          <TooltipProvider delayDuration={200}>
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  className="text-xs text-eve-cryo font-mono tracking-wider truncate mb-2 cursor-help w-fit max-w-full hover:text-status-cyan transition-colors"
                  aria-label={`Location: ${presenter.locationText}`}
                >
                  [{presenter.locationText}]
                </div>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                className="bg-eve-tactical border-eve-border text-zinc-300 font-mono text-xs rounded-none"
              >
                {presenter.stationName ? (
                  <p>{presenter.stationName}</p>
                ) : presenter.structureId ? (
                  <p>Structure ID: {presenter.structureId}</p>
                ) : (
                  <p>In Space</p>
                )}
              </TooltipContent>
            </Tooltip>

            <div className="flex flex-col gap-1 text-xs font-mono tabular-nums">
              <span className="text-zinc-400 flex items-center gap-1 truncate">
                ISK:{' '}
                <span
                  className="text-status-yellow font-semibold tabular-nums"
                  aria-label={`ISK: ${presenter.isk}`}
                >
                  {presenter.isk === '---' ? <SkeletonText width="w-16" /> : presenter.isk}
                </span>
              </span>
              {presenter.spContext ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span className="text-zinc-400 flex items-center gap-1 truncate cursor-help w-fit">
                      Total SP:{' '}
                      <span
                        className="text-status-green font-semibold tabular-nums"
                        aria-label={`Total SP: ${presenter.totalSp}`}
                      >
                        {presenter.totalSp === '---' ? (
                          <SkeletonText width="w-16" />
                        ) : (
                          presenter.totalSp
                        )}
                      </span>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="bg-eve-tactical border-eve-border text-zinc-300 font-mono text-xs rounded-none"
                  >
                    <p>Unallocated: {presenter.spContext.unallocated.toLocaleString()} SP</p>
                    <p>Rate: {presenter.spContext.ratePerHour.toLocaleString()} SP/hr</p>
                  </TooltipContent>
                </Tooltip>
              ) : (
                <span className="text-zinc-400 flex items-center gap-1 truncate">
                  Total SP:{' '}
                  <span
                    className="text-status-green font-semibold tabular-nums"
                    aria-label={`Total SP: ${presenter.totalSp}`}
                  >
                    {presenter.totalSp === '---' ? <SkeletonText width="w-16" /> : presenter.totalSp}
                  </span>
                </span>
              )}
            </div>
          </TooltipProvider>
        </div>
      </div>

      {presenter.authExpired && (
        <div
          role="alert"
          className="mx-4 mt-2 border border-status-yellow/60 bg-status-yellow/10 px-3 py-2 flex items-center justify-between gap-2 font-mono text-xs"
        >
          <div className="min-w-0">
            <p className="text-status-yellow font-bold uppercase tracking-wider">
              OAuth Session Expired
            </p>
            <p className="text-zinc-400 text-[11px]">
              Cached data is stale. Re-authenticate to resume live updates.
            </p>
          </div>
          <Link
            href={`/auth/login?characterId=${encodeURIComponent(characterId)}`}
            aria-label={`Re-Auth ${presenter.displayName}`}
            className="shrink-0 border border-status-yellow bg-status-yellow/20 hover:bg-status-yellow/30 text-status-yellow px-3 py-1.5 uppercase tracking-wider font-bold transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-yellow"
          >
            Re-Auth
          </Link>
        </div>
      )}

      {visibleAlerts.length > 0 && (
        <div className="mx-4 mt-2 space-y-1.5" aria-label="Urgent alerts">
          {visibleAlerts.map((alert, index) => (
            <div
              key={`${alert.domain}-${index}`}
              className={`border px-2.5 py-1 flex items-center gap-2 text-xs ${
                alert.severity === 'red'
                  ? 'border-status-red/50 bg-status-red/10 text-zinc-100'
                  : 'border-status-yellow/50 bg-status-yellow/10 text-zinc-200'
              }`}
            >
              <span
                className={`font-mono text-[10px] font-semibold uppercase shrink-0 ${
                  alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
                }`}
              >
                {alert.domain}:
              </span>
              <span className="font-sans truncate">{alert.message}</span>
            </div>
          ))}
          {extraAlertCount > 0 && (
            <p className="font-mono text-[11px] text-zinc-400">
              +{extraAlertCount} more urgent {extraAlertCount === 1 ? 'alert' : 'alerts'}
            </p>
          )}
        </div>
      )}

      <div className="flex-1 flex flex-col mt-3 min-w-0">
        <CharacterMetrics
          data={{
            ...presenter.metrics,
            fatigueTimer:
              presenter.metrics.fatigueTimer === '---' ? (
                <SkeletonText width="w-16" />
              ) : (
                presenter.metrics.fatigueTimer
              ),
          }}
        />
      </div>

      <div className="mt-0">
        <CharacterStatusBoard
          visibility={visibility}
          statuses={presenter.statuses}
          alerts={presenter.alerts}
        />
        {(onInspect || lockedPacks.length > 0) && (
          <div className="border-t border-eve-border bg-eve-void px-4 py-2 flex items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-zinc-500 truncate">
              {lockedPacks.length > 0
                ? `${lockedPacks.length} optional scope ${lockedPacks.length === 1 ? 'pack' : 'packs'} locked`
                : 'Live timers & scope details'}
            </span>
            {onInspect && (
              <button
                type="button"
                onClick={() => onInspect(characterId)}
                className="shrink-0 border border-eve-border bg-eve-panel px-2.5 py-1 uppercase tracking-wider text-zinc-200 hover:border-status-cyan/60 hover:text-status-cyan transition-colors min-h-[32px]"
              >
                Details
              </button>
            )}
          </div>
        )}
        <CharacterSettingsDialog
          characterId={characterId}
          characterName={presenter.displayName}
          grantedScopes={status.grantedScopes}
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
        />
      </div>
    </div>
  );
}
