import React from 'react';
import type { CharacterConfig, CharacterStatus } from '../../schemas/storage';
import type { PilotSummary } from '../../utils/fleetSummary';
import {
  buildPilotCardSummary,
  type CardMetricCell,
  type CardMetricTone,
} from '../../utils/workbench/pilotCardSummary';
import { CharacterPortrait } from '../ui/CharacterPortrait';
import { StatusGlyph } from '../ui/StatusGlyph';

export interface PilotOverviewCardProps {
  pilot: PilotSummary;
  status: CharacterStatus;
  config: CharacterConfig | undefined;
  nowMs: number;
  isMockOrPreview: boolean;
  isSelected: boolean;
  onSelect: (characterId: string) => void;
}

const VALUE_TONE_CLASS: Readonly<Record<CardMetricTone, string>> = {
  red: 'text-status-red',
  yellow: 'text-status-yellow',
  green: 'text-ink-primary',
  muted: 'text-ink-muted',
};

const DOT_TONE_CLASS: Readonly<Record<CardMetricTone, string>> = {
  red: 'bg-status-red',
  yellow: 'bg-status-yellow',
  green: 'bg-status-green',
  muted: 'bg-ink-muted',
};

const MetricCellView: React.FC<{ cell: CardMetricCell }> = ({ cell }) => (
  <div className="min-w-0">
    <div className="font-mono text-[11px] uppercase tracking-wider text-ink-muted">
      {cell.label}
    </div>
    <div className="mt-1.5 flex items-center gap-1.5 min-w-0">
      {cell.showDot && (
        <span
          aria-hidden="true"
          className={`w-2 h-2 rounded-full shrink-0 ${DOT_TONE_CLASS[cell.tone]}`}
        />
      )}
      <span
        className={`font-mono text-base sm:text-[17px] font-semibold tabular-nums truncate ${VALUE_TONE_CLASS[cell.tone]}`}
      >
        {cell.value}
      </span>
    </div>
  </div>
);

export const PilotOverviewCard: React.FC<PilotOverviewCardProps> = ({
  pilot,
  status,
  config,
  nowMs,
  isMockOrPreview,
  isSelected,
  onSelect,
}) => {
  const card = buildPilotCardSummary(pilot, status, config, nowMs);
  const accentBorder = isSelected
    ? 'border-accent ring-1 ring-accent/40'
    : pilot.severity === 'red'
      ? 'border-line/80 border-l-2 border-l-status-red hover:border-control'
      : pilot.severity === 'yellow'
        ? 'border-line/80 border-l-2 border-l-status-yellow hover:border-control'
        : 'border-line/70 hover:border-control';

  return (
    <article
      className={`relative bg-panel hover:bg-elevated/70 border rounded-none p-5 space-y-5 transition-colors duration-150 focus-within:ring-2 focus-within:ring-accent ${accentBorder}`}
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <CharacterPortrait
          characterId={pilot.characterId}
          characterName={pilot.displayName}
          isMockMode={isMockOrPreview}
          size="card"
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-base font-semibold text-ink-primary truncate">
            <button
              type="button"
              onClick={() => onSelect(pilot.characterId)}
              aria-pressed={isSelected}
              className="text-left focus:outline-none after:content-[''] after:absolute after:inset-0"
            >
              {pilot.displayName}
            </button>
          </h2>
          {card.subtitle && (
            <p className="mt-0.5 font-sans text-xs text-ink-secondary truncate">{card.subtitle}</p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        <MetricCellView cell={card.metrics.skill} />
        <MetricCellView cell={card.metrics.pi} />
        <MetricCellView cell={card.metrics.indy} />
        <MetricCellView cell={card.metrics.isk} />
      </div>

      {card.secondaryAlerts.length > 0 && (
        <div className="pt-3 border-t border-line/40 flex flex-wrap items-center gap-x-4 gap-y-1">
          {card.secondaryAlerts.map((alert) => (
            <span
              key={alert.domain}
              className={`inline-flex items-center gap-1.5 font-sans text-xs font-medium ${
                alert.severity === 'red' ? 'text-status-red' : 'text-status-yellow'
              }`}
            >
              <StatusGlyph status={alert.severity} size="sm" />
              <span>{alert.label}</span>
            </span>
          ))}
        </div>
      )}
    </article>
  );
};
