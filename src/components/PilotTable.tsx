import React from 'react';
import { Link } from '../lib/navigation';
import type { CharacterStatus, StatusLight } from '../schemas/storage';
import type { PilotSeverity, PilotSummary } from '../utils/fleetSummary';
import { formatCompactIsk, formatLiveCountdown } from '../utils/formatters';
import { logger } from '../utils/logger';

export interface PilotTableProps {
  pilots: readonly PilotSummary[];
  characters: Record<string, CharacterStatus>;
  nowMs: number;
  onInspect: (characterId: string) => void;
  onRemove: (characterId: string) => void | Promise<void>;
}

const SEVERITY_BAR: Readonly<Record<PilotSeverity, string>> = {
  red: 'bg-status-red',
  yellow: 'bg-status-yellow',
  green: 'bg-status-green',
  offline: 'bg-zinc-700',
};

const LIGHT_PILL_STYLE: Readonly<Record<StatusLight, string>> = {
  Green: 'border-status-green/40 text-status-green bg-status-green/10',
  Yellow: 'border-status-yellow/50 text-status-yellow bg-status-yellow/10',
  Red: 'border-status-red/60 text-status-red bg-status-red/10',
  Offline: 'border-eve-border text-zinc-600 bg-eve-void',
};

const WALLET_TEXT_STYLE: Readonly<Record<StatusLight, string>> = {
  Green: 'text-zinc-100',
  Yellow: 'text-status-yellow',
  Red: 'text-status-red',
  Offline: 'text-zinc-500',
};

export const PilotTable: React.FC<PilotTableProps> = ({
  pilots,
  characters,
  nowMs,
  onInspect,
  onRemove,
}) => {
  const handleRemove = async (characterId: string) => {
    try {
      await onRemove(characterId);
    } catch (error) {
      logger.error(`[PilotTable] Failed to remove character ${characterId} from IDB:`, error);
    }
  };

  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Compact fleet telemetry table"
      className="overflow-x-auto border border-eve-border bg-eve-panel focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan"
    >
      <table className="w-full border-collapse text-left font-mono text-xs tabular-nums">
        <caption className="sr-only">EVE Online fleet telemetry table sorted by priority</caption>
        <thead className="sticky top-0 z-10 bg-eve-tactical border-b border-eve-border text-[11px] uppercase tracking-wider text-zinc-400">
          <tr>
            <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
              Pilot
            </th>
            <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
              Telemetry
            </th>
            <th scope="col" className="py-2.5 px-3 font-semibold whitespace-nowrap">
              Urgent Alerts
            </th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
              ISK
            </th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
              Next Timer
            </th>
            <th scope="col" className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-eve-border">
          {pilots.map((pilot) => {
            const status = characters[pilot.characterId];
            if (!status) return null;
            const locationText =
              status.locationName ||
              (status.location?.solar_system_id
                ? String(status.location.solar_system_id)
                : 'Unknown');
            const topAlert = pilot.urgentAlerts[0];
            const extraAlerts = pilot.urgentAlerts.length - 1;
            const nextTimerLabel =
              pilot.nextTimerMs !== null
                ? pilot.nextTimerMs <= nowMs
                  ? 'Due now'
                  : formatLiveCountdown(pilot.nextTimerMs, nowMs)
                : '--';

            return (
              <tr
                key={pilot.characterId}
                className="bg-eve-void hover:bg-eve-panel transition-colors"
              >
                <th
                  scope="row"
                  className="sticky left-0 z-[1] bg-eve-void py-2.5 px-3 font-normal whitespace-nowrap border-r border-eve-border/60"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-7 w-1 shrink-0 ${SEVERITY_BAR[pilot.severity]}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onInspect(pilot.characterId)}
                        className="font-sans text-sm font-semibold text-zinc-100 hover:text-status-cyan transition-colors text-left focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan"
                      >
                        {pilot.displayName}
                      </button>
                      <div className="text-[11px] text-zinc-500 truncate max-w-[180px]">
                        {locationText}
                        {pilot.lockedPacks.length > 0 && (
                          <span className="ml-2 text-zinc-500">
                            · {pilot.lockedPacks.length} locked
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </th>

                <td className="py-2.5 px-3 whitespace-nowrap">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        ['SKILL', status.skills],
                        ['PI', status.pi],
                        ['INDY', status.industry],
                        ['MAIL', status.mailStatus],
                        ['WAR', status.warStatus],
                      ] as const
                    ).map(([label, light]) => (
                      <span
                        key={label}
                        className={`px-1.5 py-0.5 text-[10px] border tracking-wider ${LIGHT_PILL_STYLE[light]}`}
                      >
                        {label}
                      </span>
                    ))}
                  </div>
                </td>

                <td className="py-2.5 px-3 max-w-[280px]">
                  {topAlert ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`shrink-0 px-1.5 py-0.5 text-[10px] border font-semibold ${
                          topAlert.severity === 'red'
                            ? 'border-status-red/60 bg-status-red/10 text-status-red'
                            : 'border-status-yellow/60 bg-status-yellow/10 text-status-yellow'
                        }`}
                      >
                        {topAlert.domain}
                      </span>
                      <span className="font-sans text-xs text-zinc-200 truncate">
                        {topAlert.message}
                      </span>
                      {extraAlerts > 0 && (
                        <span className="shrink-0 text-[11px] text-zinc-500">+{extraAlerts}</span>
                      )}
                    </div>
                  ) : (
                    <span className="font-sans text-xs text-zinc-500">Nominal</span>
                  )}
                </td>

                <td
                  className={`py-2.5 px-3 text-right whitespace-nowrap font-semibold ${WALLET_TEXT_STYLE[pilot.walletStatus]}`}
                  title={typeof status.isk === 'number' ? status.isk.toLocaleString() : undefined}
                >
                  {typeof status.isk === 'number' ? formatCompactIsk(status.isk) : '---'}
                </td>

                <td
                  className={`py-2.5 px-3 text-right whitespace-nowrap ${
                    pilot.nextTimerMs !== null && pilot.nextTimerMs <= nowMs
                      ? 'text-status-red font-semibold'
                      : 'text-zinc-300'
                  }`}
                >
                  {nextTimerLabel}
                </td>

                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    {status.authExpired && (
                      <Link
                        href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                        aria-label={`Re-Auth ${pilot.displayName}`}
                        className="border border-status-yellow bg-status-yellow/20 px-2.5 py-1 text-[11px] uppercase tracking-wider font-semibold text-status-yellow hover:bg-status-yellow/30 transition-colors min-h-[32px] inline-flex items-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-yellow"
                      >
                        Re-Auth
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspect(pilot.characterId)}
                      className="border border-eve-border bg-eve-panel px-2.5 py-1 text-[11px] uppercase tracking-wider text-zinc-200 hover:border-status-cyan/60 hover:text-status-cyan transition-colors min-h-[32px]"
                    >
                      Details
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleRemove(pilot.characterId);
                      }}
                      title={`Remove ${pilot.displayName}`}
                      aria-label={`Remove ${pilot.displayName}`}
                      className="border border-eve-border bg-eve-panel px-2 py-1 text-[11px] text-zinc-400 hover:border-status-red/60 hover:text-status-red transition-colors min-h-[32px]"
                    >
                      [X]
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
