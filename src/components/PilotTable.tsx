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
  green: 'bg-status-green/50',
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
  const stickyClass = sticky ? 'sticky left-0 z-20 bg-canvas border-r border-line/50' : '';

  return (
    <th
      scope="col"
      aria-sort={ariaSort}
      className={`p-0 font-medium whitespace-nowrap border-b border-line/60 ${stickyClass}`}
    >
      {onSort ? (
        <button
          type="button"
          onClick={() => onSort(sortKey)}
          className={`w-full min-h-[34px] px-3 py-1.5 inline-flex items-center gap-1 font-sans text-[11px] transition-colors duration-150 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${alignClass} ${
            isActive ? 'text-ink-primary font-semibold' : 'text-ink-muted'
          }`}
        >
          <span>{label}</span>
          {isActive && (
            <span aria-hidden="true" className="text-[11px] text-accent">
              {sortKey === 'isk' ? '▼' : '▲'}
            </span>
          )}
        </button>
      ) : (
        <span className={`px-3 py-1.5 inline-flex items-center font-sans text-[11px] text-ink-muted ${alignClass}`}>
          {label}
        </span>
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
      className="overflow-x-auto cb-scroll bg-canvas rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <table className="w-full min-w-[820px] border-separate border-spacing-0 text-left font-mono text-xs tabular-nums">
        <caption className="sr-only">EVE Online fleet telemetry matrix sorted by priority</caption>
        <thead className="sticky top-0 z-10 bg-canvas text-[11px] text-ink-muted">
          <tr>
            <SortHeader label="Pilot" sortKey="name" activeSort={sortBy} sticky onSort={onSortChange} />
            <th scope="col" className="py-1.5 px-3 font-sans font-medium whitespace-nowrap border-b border-line/60">
              Ship · System
            </th>
            <th scope="col" className="py-1.5 px-3 font-sans font-medium whitespace-nowrap border-b border-line/60">
              Status
            </th>
            <SortHeader label="Alerts" sortKey="alerts" activeSort={sortBy} onSort={onSortChange} />
            <th scope="col" className="py-1.5 px-3 font-sans font-medium text-right whitespace-nowrap border-b border-line/60">
              Clones
            </th>
            <th scope="col" className="py-1.5 px-3 font-sans font-medium text-right whitespace-nowrap border-b border-line/60">
              Fatigue
            </th>
            <SortHeader label="ISK" sortKey="isk" activeSort={sortBy} align="right" onSort={onSortChange} />
            <SortHeader label="Next Timer" sortKey="timer" activeSort={sortBy} align="right" onSort={onSortChange} />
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
            const rowPad = isCompressed ? 'py-2' : 'py-2.5';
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

            const rowTone = isSelected ? 'bg-panel/80' : 'bg-canvas hover:bg-panel/45';

            return (
              <tr key={pilot.characterId} className={`group transition-colors duration-150 ${rowTone}`}>
                <th
                  scope="row"
                  className={`sticky left-0 z-10 ${rowPad} px-3 font-normal whitespace-nowrap border-b border-r border-line/40 transition-colors duration-150 ${
                    isSelected ? 'bg-panel' : 'bg-canvas group-hover:bg-panel/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`${isCompressed ? 'h-3.5' : 'h-4'} w-0.5 shrink-0 ${
                        isSelected ? 'bg-accent' : SEVERITY_BAR[pilot.severity]
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex items-baseline gap-2">
                      <button
                        type="button"
                        onClick={() => onInspect(pilot.characterId)}
                        className="font-sans text-[13px] font-medium text-ink-primary hover:text-accent transition-colors duration-150 text-left rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        {pilot.displayName}
                      </button>
                      {roleTag && (
                        <span className="font-sans text-[11px] text-ink-muted">{roleTag}</span>
                      )}
                      {status.authExpired && (
                        <Link
                          href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                          aria-label={`Re-Auth ${pilot.displayName}`}
                          className="font-sans text-[11px] font-medium text-status-yellow underline underline-offset-4 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                        >
                          Re-Auth
                        </Link>
                      )}
                    </div>
                  </div>
                </th>

                <td className={`${rowPad} px-3 whitespace-nowrap border-b border-line/40 font-sans`}>
                  <span className="text-ink-primary">{shipText}</span>
                  <span className="text-ink-muted"> · {locationText}</span>
                </td>

                <td className={`${rowPad} px-3 whitespace-nowrap border-b border-line/40`}>
                  <div className="flex items-center gap-2">
                    {telemetryModules.map(([label, light]) => {
                      const glyph = toGlyphStatus(light);
                      return (
                        <span
                          key={label}
                          className={`inline-flex items-center gap-1 text-[11px] ${
                            glyph === 'red'
                              ? 'text-status-red font-medium'
                              : glyph === 'yellow'
                                ? 'text-status-yellow font-medium'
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

                <td className={`${rowPad} px-3 max-w-[260px] border-b border-line/40`}>
                  {topAlert ? (
                    <div className="flex items-baseline gap-1.5 min-w-0">
                      <span
                        className={`shrink-0 text-[11px] font-medium ${
                          topAlert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
                        }`}
                      >
                        {topAlert.domain}
                      </span>
                      <span className="font-sans text-xs text-ink-secondary truncate">
                        {topAlert.message}
                      </span>
                      {extraAlerts > 0 && (
                        <span className="shrink-0 text-[11px] text-ink-muted">+{extraAlerts}</span>
                      )}
                    </div>
                  ) : (
                    <span className="font-sans text-xs text-ink-muted">Nominal</span>
                  )}
                </td>

                <td className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line/40 text-ink-secondary`}>
                  {clonesCount}/{maxClones}
                </td>

                <td
                  className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line/40 ${
                    fatigueText !== '00:00:00' ? 'text-status-yellow font-medium' : 'text-ink-muted'
                  }`}
                >
                  {fatigueText}
                </td>

                <td
                  className={`${rowPad} px-3 text-right whitespace-nowrap font-medium border-b border-line/40 ${WALLET_TEXT_STYLE[pilot.walletStatus]}`}
                  title={typeof status.isk === 'number' ? status.isk.toLocaleString() : undefined}
                >
                  {typeof status.isk === 'number' ? formatCompactIsk(status.isk) : '---'}
                </td>

                <td
                  className={`${rowPad} px-3 text-right whitespace-nowrap border-b border-line/40 ${
                    pilot.nextTimerMs !== null && pilot.nextTimerMs <= nowMs
                      ? 'text-status-red font-medium'
                      : 'text-ink-secondary'
                  }`}
                >
                  {nextTimerLabel}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
