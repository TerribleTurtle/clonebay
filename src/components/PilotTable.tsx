import React from 'react';
import { Link } from '../lib/navigation';
import type { CharacterConfig, CharacterStatus, StatusLight } from '../schemas/storage';
import type { TableDensityMode } from '../store/useSettingsStore';
import type { FleetSortKey, PilotSeverity, PilotSummary } from '../utils/fleetSummary';
import { formatCompactIsk, formatFatigueTimer, formatLiveCountdown } from '../utils/formatters';
import { StatusGlyph, type StatusGlyphLevel } from './ui/StatusGlyph';

export interface PilotTableProps {
  pilots: readonly PilotSummary[];
  characters: Record<string, CharacterStatus>;
  configs?: Record<string, CharacterConfig>;
  nowMs: number;
  density?: TableDensityMode;
  sortBy?: FleetSortKey;
  selectedPilotId?: string | null;
  onSortChange?: (sort: FleetSortKey) => void;
  onInspect: (characterId: string) => void;
}

const SEVERITY_BAR: Readonly<Record<PilotSeverity, string>> = {
  red: 'bg-status-red',
  yellow: 'bg-status-yellow',
  green: 'bg-status-green/60',
  offline: 'bg-status-offline',
};

const WALLET_TEXT_STYLE: Readonly<Record<StatusLight, string>> = {
  Green: 'text-ink-primary',
  Yellow: 'text-status-yellow',
  Red: 'text-status-red',
  Offline: 'text-ink-muted',
};

function toGlyphStatus(light: StatusLight): StatusGlyphLevel {
  if (light === 'Red') return 'red';
  if (light === 'Yellow') return 'yellow';
  if (light === 'Green') return 'green';
  return 'offline';
}

interface SortHeaderProps {
  label: string;
  sortKey: FleetSortKey;
  activeSort: FleetSortKey | undefined;
  align?: 'left' | 'right';
  sticky?: boolean;
  onSort?: ((sort: FleetSortKey) => void) | undefined;
}

function SortHeader({
  label,
  sortKey,
  activeSort,
  align = 'left',
  sticky = false,
  onSort,
}: SortHeaderProps) {
  const isActive = activeSort === sortKey;
  const ariaSort = isActive ? (sortKey === 'isk' ? 'descending' : 'ascending') : undefined;
  const alignClass = align === 'right' ? 'text-right justify-end' : 'text-left justify-start';
  const stickyClass = sticky ? 'sticky left-0 z-20 bg-panel border-r border-line' : '';

  return (
    <th scope="col" aria-sort={ariaSort} className={`p-0 font-semibold whitespace-nowrap border-b border-line ${stickyClass}`}>
      {onSort ? (
        <button
          type="button"
          onClick={() => onSort(sortKey)}
          className={`w-full min-h-[36px] px-3 py-2 inline-flex items-center gap-1.5 uppercase tracking-wider transition-colors duration-150 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${alignClass} ${
            isActive ? 'text-accent' : 'text-ink-secondary'
          }`}
        >
          <span>{label}</span>
          {isActive && (
            <span aria-hidden="true" className="text-[10px]">
              {sortKey === 'isk' ? '▼' : '▲'}
            </span>
          )}
        </button>
      ) : (
        <span className={`px-3 py-2 inline-flex items-center ${alignClass}`}>{label}</span>
      )}
    </th>
  );
}

export const PilotTable: React.FC<PilotTableProps> = ({
  pilots,
  characters,
  configs = {},
  nowMs,
  density = 'triage',
  sortBy,
  selectedPilotId = null,
  onSortChange,
  onInspect,
}) => {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Compact fleet telemetry table"
      className="overflow-x-auto cb-scroll border-y border-line bg-panel rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left font-mono text-xs tabular-nums">
        <caption className="sr-only">EVE Online fleet telemetry matrix sorted by priority</caption>
        <thead className="sticky top-0 z-10 bg-panel text-[11px] uppercase tracking-wider text-ink-secondary">
          <tr>
            <SortHeader label="Pilot" sortKey="name" activeSort={sortBy} sticky onSort={onSortChange} />
            <th scope="col" className="py-2 px-3 font-semibold whitespace-nowrap border-b border-line">
              Ship / System
            </th>
            <th scope="col" className="py-2 px-3 font-semibold whitespace-nowrap border-b border-line">
              Telemetry
            </th>
            <SortHeader label="Alerts" sortKey="alerts" activeSort={sortBy} onSort={onSortChange} />
            <th scope="col" className="py-2 px-3 font-semibold text-right whitespace-nowrap border-b border-line">
              Clones
            </th>
            <th scope="col" className="py-2 px-3 font-semibold text-right whitespace-nowrap border-b border-line">
              Fatigue
            </th>
            <SortHeader label="ISK" sortKey="isk" activeSort={sortBy} align="right" onSort={onSortChange} />
            <SortHeader label="Next Timer" sortKey="timer" activeSort={sortBy} align="right" onSort={onSortChange} />
            <th scope="col" className="py-2 px-3 font-semibold text-right whitespace-nowrap border-b border-line">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {pilots.map((pilot) => {
            const status = characters[pilot.characterId];
            if (!status) return null;
            const charConfig = configs[pilot.characterId];
            const vis = charConfig?.visibility;
            const roleTag = charConfig?.roleTag;
            const isSelected = pilot.characterId === selectedPilotId;
            const isCompressed = density === 'triage' && pilot.severity === 'green';
            const rowPad = isCompressed ? 'py-1.5' : 'py-2.5';
            const locationText =
              status.locationName ||
              (status.location?.solar_system_id ? String(status.location.solar_system_id) : 'Unknown');
            const shipText = status.shipTypeName || status.ship?.ship_name || '---';
            const clonesCount = status.clones ? status.clones.jump_clones.length : 0;
            const maxClones = status.maxClones ?? 0;
            const fatigueText = formatFatigueTimer(status.fatigue?.jump_fatigue_expire_date, nowMs);
            const topAlert = pilot.urgentAlerts[0];
            const extraAlerts = pilot.urgentAlerts.length - 1;
            const nextTimerLabel =
              pilot.nextTimerMs !== null
                ? pilot.nextTimerMs <= nowMs
                  ? 'Due now'
                  : formatLiveCountdown(pilot.nextTimerMs, nowMs)
                : '--';

            const telemetryModules = [
              ...(vis?.trackSkills !== false ? ([['SKILL', status.skills]] as const) : []),
              ...(vis?.trackPi !== false ? ([['PI', status.pi]] as const) : []),
              ...(vis?.trackIndy !== false ? ([['INDY', status.industry]] as const) : []),
              ...(vis?.trackMail !== false ? ([['MAIL', status.mailStatus]] as const) : []),
              ...(vis?.trackWar !== false ? ([['WAR', status.warStatus]] as const) : []),
            ];

            const rowTone = isSelected
              ? 'bg-accent-tint'
              : pilot.severity === 'red'
                ? 'bg-status-red/[0.06] hover:bg-elevated'
                : pilot.severity === 'yellow'
                  ? 'bg-status-yellow/[0.05] hover:bg-elevated'
                  : 'bg-canvas hover:bg-elevated';

            return (
              <tr key={pilot.characterId} className={`group transition-colors duration-150 ${rowTone}`}>
                <th
                  scope="row"
                  className={`sticky left-0 z-10 ${rowPad} px-3 font-normal whitespace-nowrap border-b border-r border-line transition-colors duration-150 ${
                    isSelected ? 'bg-panel' : 'bg-canvas group-hover:bg-elevated'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`${isCompressed ? 'h-4' : 'h-6'} w-1 shrink-0 ${SEVERITY_BAR[pilot.severity]}`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onInspect(pilot.characterId)}
                        className={`font-sans ${isCompressed ? 'text-xs' : 'text-sm'} font-semibold text-ink-primary hover:text-accent transition-colors duration-150 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
                      >
                        {pilot.displayName}
                      </button>
                      {roleTag && (
                        <span className="px-1.5 py-0.5 bg-panel border border-line text-[10px] text-accent rounded-sm">
                          {roleTag}
                        </span>
                      )}
                    </div>
                  </div>
                </th>

                <td className={`${rowPad} px-3 whitespace-nowrap border-b border-line`}>
                  <span className="text-ink-primary">{shipText}</span>
                  <span className="text-ink-muted"> · {locationText}</span>
                </td>

                <td className={`${rowPad} px-3 whitespace-nowrap border-b border-line`}>
                  <div className="flex items-center gap-2">
                    {telemetryModules.map(([label, light]) => {
                      const glyph = toGlyphStatus(light);
                      return (
                        <span
                          key={label}
                          className={`inline-flex items-center gap-1 text-[10px] tracking-wider ${
                            glyph === 'red'
                              ? 'text-status-red font-semibold'
                              : glyph === 'yellow'
                                ? 'text-status-yellow font-semibold'
                                : 'text-ink-muted'
                          }`}
                        >
                          <StatusGlyph status={glyph} size="sm" quiet />
                          <span>{label}</span>
                        </span>
                      );
                    })}
                  </div>
                </td>

                <td className={`${rowPad} px-3 max-w-[260px] border-b border-line`}>
                  {topAlert ? (
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`shrink-0 px-1.5 py-0.5 text-[10px] border rounded-sm font-semibold ${
                          topAlert.severity === 'red'
                            ? 'border-status-red/70 bg-canvas text-status-red'
                            : 'border-status-yellow/70 bg-canvas text-status-yellow'
                        }`}
                      >
                        {topAlert.domain}
                      </span>
                      <span className="font-sans text-xs text-ink-primary truncate">
                        {topAlert.message}
                      </span>
                      {extraAlerts > 0 && (
                        <span className="shrink-0 text-[11px] text-ink-secondary">+{extraAlerts}</span>
                      )}
                    </div>
                  ) : (
                    <span className="font-sans text-xs text-ink-muted">Nominal</span>
                  )}
                </td>

                <td className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line text-ink-secondary`}>
                  {clonesCount}/{maxClones}
                </td>

                <td
                  className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line ${
                    fatigueText !== '00:00:00' ? 'text-status-yellow font-semibold' : 'text-ink-muted'
                  }`}
                >
                  {fatigueText}
                </td>

                <td
                  className={`${rowPad} px-3 text-right whitespace-nowrap font-semibold border-b border-line ${WALLET_TEXT_STYLE[pilot.walletStatus]}`}
                  title={typeof status.isk === 'number' ? status.isk.toLocaleString() : undefined}
                >
                  {typeof status.isk === 'number' ? formatCompactIsk(status.isk) : '---'}
                </td>

                <td
                  className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line ${
                    pilot.nextTimerMs !== null && pilot.nextTimerMs <= nowMs
                      ? 'text-status-red font-semibold'
                      : 'text-ink-secondary'
                  }`}
                >
                  {nextTimerLabel}
                </td>

                <td className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line`}>
                  <div className="inline-flex items-center gap-1.5">
                    {status.authExpired && (
                      <Link
                        href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                        aria-label={`Re-Auth ${pilot.displayName}`}
                        className="border border-status-yellow bg-status-yellow/15 px-2.5 py-1 rounded-sm text-[11px] uppercase tracking-wider font-semibold text-status-yellow hover:bg-status-yellow/25 transition-colors duration-150 min-h-[30px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        Re-Auth
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => onInspect(pilot.characterId)}
                      className="border border-control bg-panel px-2.5 py-1 rounded-sm text-[11px] uppercase tracking-wider text-ink-primary hover:border-accent hover:text-accent transition-colors duration-150 min-h-[30px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      Inspect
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
