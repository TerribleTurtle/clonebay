import React from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useCharacterPresenter } from '../hooks/useCharacterPresenter';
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
  findSoonestTimerInfo,
  getLockedOptionalPacks,
  resolveEffectiveWalletStatus,
  type NextTimerInfo,
} from '../utils/fleetSummary';
import { formatLiveCountdown } from '../utils/formatters';
import { CharacterMetrics } from './ui/CharacterMetrics';
import { CharacterPortrait } from './ui/CharacterPortrait';
import { CharacterStatusBoard } from './ui/CharacterStatusBoard';
import { SkeletonText } from './ui/SkeletonText';
import { StatusGlyph } from './ui/StatusGlyph';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';

const MAX_INLINE_ALERTS = 2;

interface CharacterCardProps {
  characterId: string;
  onInspect?: (id: string) => void;
}

function CardNextTimer({ timer }: { timer: NextTimerInfo | null }) {
  const nowMs = useNowMs(timer !== null);

  if (!timer) {
    return <span className="text-ink-muted truncate">No active timers</span>;
  }

  const isDue = timer.expiresAt <= nowMs;
  const countdown = isDue ? 'Due now' : formatLiveCountdown(timer.expiresAt, nowMs);

  return (
    <span className="inline-flex items-center gap-1.5 min-w-0 truncate tabular-nums">
      <StatusGlyph status={isDue ? 'red' : timer.severity} size="sm" quiet />
      <span className="text-ink-secondary truncate">{timer.label}</span>
      <span
        className={`shrink-0 font-semibold ${
          isDue
            ? 'text-status-red'
            : timer.severity === 'yellow'
              ? 'text-status-yellow'
              : 'text-ink-primary'
        }`}
      >
        {countdown}
      </span>
    </span>
  );
}

export const CharacterCard = React.memo(function CharacterCard({
  characterId,
  onInspect,
}: CharacterCardProps) {
  const status = useBoundStore(useShallow((state) => state.characters[characterId]));
  const charConfig = useCharacterConfigStore((state) => state.configs[characterId]);
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const walletRed = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellow = useSettingsStore((state) => state.walletYellowThreshold);

  const visibility = charConfig?.visibility ?? DEFAULT_CHARACTER_CONFIG.visibility;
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
  const nextTimer = findSoonestTimerInfo(status, visibility);

  const hasRedAlert = urgentAlerts.some((alert) => alert.severity === 'red');
  const hasYellowAlert = urgentAlerts.some((alert) => alert.severity === 'yellow');
  const cardBorderClass = presenter.authExpired
    ? 'border-status-yellow/80'
    : hasRedAlert
      ? 'border-status-red/70'
      : hasYellowAlert
        ? 'border-status-yellow/60'
        : 'border-line hover:border-control';

  const iskColorClass =
    walletStatusLight === 'Red'
      ? 'text-status-red'
      : walletStatusLight === 'Yellow'
        ? 'text-status-yellow'
        : 'text-ink-primary';

  return (
    <article
      className={`bg-panel rounded-none border ${cardBorderClass} transition-colors duration-150 flex flex-col h-full min-h-[210px]`}
      aria-label={`Character Card for ${presenter.displayName}`}
    >
      <div className="flex flex-row items-start gap-3 sm:gap-4 p-4 pb-3">
        <CharacterPortrait
          characterId={characterId}
          characterName={presenter.displayName}
          isMockMode={isMockMode}
        />

        <div className="flex-1 flex flex-col justify-center min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-base sm:text-lg font-semibold text-ink-primary truncate tracking-tight font-sans">
              {presenter.displayName}
            </h2>
            {lockedPacks.length > 0 && (
              <span className="shrink-0 font-mono text-[10px] uppercase tracking-wider px-1.5 py-0.5 border border-line bg-canvas text-ink-muted rounded-sm">
                {lockedPacks.length} locked
              </span>
            )}
          </div>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                className="text-xs text-accent font-mono tracking-wide truncate mb-2 w-fit max-w-full hover:text-accent-hover transition-colors duration-150 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                aria-label={`Location: ${presenter.locationText}`}
              >
                {presenter.locationText}
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" className="font-mono text-xs">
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
            <span className="text-ink-secondary flex items-center gap-1.5 truncate">
              <span>ISK</span>
              <span
                className={`${iskColorClass} font-semibold tabular-nums`}
                aria-label={`ISK: ${presenter.isk}`}
              >
                {presenter.isk === '---' ? <SkeletonText width="w-16" /> : presenter.isk}
              </span>
            </span>

            {presenter.spContext ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    className="text-ink-secondary flex items-center gap-1.5 truncate w-fit text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <span>Total SP</span>
                    <span
                      className="text-ink-primary font-semibold tabular-nums"
                      aria-label={`Total SP: ${presenter.totalSp}`}
                    >
                      {presenter.totalSp === '---' ? (
                        <SkeletonText width="w-16" />
                      ) : (
                        presenter.totalSp
                      )}
                    </span>
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="font-mono text-xs">
                  <p>Unallocated: {presenter.spContext.unallocated.toLocaleString()} SP</p>
                  <p>Rate: {presenter.spContext.ratePerHour.toLocaleString()} SP/hr</p>
                </TooltipContent>
              </Tooltip>
            ) : (
              <span className="text-ink-secondary flex items-center gap-1.5 truncate">
                <span>Total SP</span>
                <span
                  className="text-ink-primary font-semibold tabular-nums"
                  aria-label={`Total SP: ${presenter.totalSp}`}
                >
                  {presenter.totalSp === '---' ? (
                    <SkeletonText width="w-16" />
                  ) : (
                    presenter.totalSp
                  )}
                </span>
              </span>
            )}
          </div>
        </div>
      </div>

      {presenter.authExpired && (
        <div
          role="alert"
          className="mx-4 mb-2 border border-status-yellow/60 bg-status-yellow/10 px-3 py-2 flex items-center justify-between gap-2 font-mono text-xs rounded-sm"
        >
          <div className="min-w-0">
            <p className="text-status-yellow font-semibold uppercase tracking-wider">
              OAuth Session Expired
            </p>
            <p className="text-ink-secondary text-[11px]">
              Cached data is stale. Re-authenticate to resume live updates.
            </p>
          </div>
          <Link
            href={`/auth/login?characterId=${encodeURIComponent(characterId)}`}
            aria-label={`Re-Auth ${presenter.displayName}`}
            className="shrink-0 border border-status-yellow bg-status-yellow/15 hover:bg-status-yellow/25 text-status-yellow px-3 py-1.5 rounded-sm uppercase tracking-wider font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Re-Auth
          </Link>
        </div>
      )}

      {visibleAlerts.length > 0 && (
        <div className="mx-4 mb-2 space-y-1.5" aria-label="Urgent alerts">
          {visibleAlerts.map((alert, index) => (
            <div
              key={`${alert.domain}-${index}`}
              className={`border rounded-sm px-2.5 py-1 flex items-center gap-2 text-xs ${
                alert.severity === 'red'
                  ? 'border-status-red/50 bg-status-red/10 text-ink-primary'
                  : 'border-status-yellow/50 bg-status-yellow/10 text-ink-primary'
              }`}
            >
              <StatusGlyph status={alert.severity} size="sm" />
              <span
                className={`font-mono text-[10px] font-semibold uppercase shrink-0 ${
                  alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
                }`}
              >
                {alert.domain}
              </span>
              <span className="font-sans truncate">{alert.message}</span>
            </div>
          ))}
          {extraAlertCount > 0 && onInspect && (
            <button
              type="button"
              onClick={() => onInspect(characterId)}
              className="font-mono text-[11px] text-accent hover:text-accent-hover rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              +{extraAlertCount} more urgent {extraAlertCount === 1 ? 'alert' : 'alerts'}
            </button>
          )}
        </div>
      )}

      <div className="flex-1 flex flex-col mt-1 min-w-0">
        <CharacterMetrics
          data={{
            ...presenter.metrics,
            intelLocked: lockedPacks.includes('intel'),
            fatigueTimer:
              presenter.metrics.fatigueTimer === '---' ? (
                <SkeletonText width="w-16" />
              ) : (
                presenter.metrics.fatigueTimer
              ),
          }}
        />
      </div>

      <CharacterStatusBoard
        visibility={visibility}
        statuses={presenter.statuses}
        alerts={presenter.alerts}
        onInspect={onInspect ? () => onInspect(characterId) : undefined}
      />

      <div className="border-t border-line bg-canvas px-4 py-2 flex items-center justify-between gap-2 font-mono text-[11px]">
        <CardNextTimer timer={nextTimer} />
        {onInspect && (
          <button
            type="button"
            onClick={() => onInspect(characterId)}
            className="shrink-0 border border-control bg-panel px-2.5 py-1 rounded-sm uppercase tracking-wider text-ink-primary hover:border-accent hover:text-accent transition-colors duration-150 min-h-[32px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Inspect
          </button>
        )}
      </div>
    </article>
  );
});
