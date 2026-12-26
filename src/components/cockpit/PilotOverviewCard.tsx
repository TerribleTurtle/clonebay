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
    <div className="mt-1 flex items-center gap-1.5 min-w-0">
      {cell.showDot && (
        <span
          aria-hidden="true"
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_TONE_CLASS[cell.tone]}`}
        />
      )}
      <span
        className={`font-mono text-sm font-medium tabular-nums truncate ${VALUE_TONE_CLASS[cell.tone]}`}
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

  const footerTone =
    card.footer.tone === 'red'
      ? 'text-status-red'
      : card.footer.tone === 'yellow'
        ? 'text-status-yellow'
        : card.footer.tone === 'green'
          ? 'text-status-green'
          : 'text-ink-muted';

  return (
    <article
      className={`relative bg-panel hover:bg-elevated/70 border rounded-none p-4 space-y-4 transition-colors duration-150 focus-within:ring-2 focus-within:ring-accent ${accentBorder}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <CharacterPortrait
          characterId={pilot.characterId}
          characterName={pilot.displayName}
          isMockMode={isMockOrPreview}
          size="sm"
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-sans text-[15px] font-semibold text-ink-primary truncate">
            <button
              type="button"
              onClick={() => onSelect(pilot.characterId)}
              aria-pressed={isSelected}
              className="text-left focus:outline-none after:content-[''] after:absolute after:inset-0"
            >
              {pilot.displayName}
            </button>
          </h2>
          <p className="font-sans text-xs text-ink-muted truncate">{card.subtitle}</p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2">
        <MetricCellView cell={card.metrics.skill} />
        <MetricCellView cell={card.metrics.pi} />
        <MetricCellView cell={card.metrics.indy} />
        <MetricCellView cell={card.metrics.isk} />
      </div>

      <div className="pt-2.5 border-t border-line/40 flex items-center gap-2 min-w-0">
        <StatusGlyph status={card.footer.tone} size="sm" quiet={card.footer.tone === 'green'} />
        <span className={`font-sans text-xs font-medium truncate ${footerTone}`}>
          {card.footer.text}
        </span>
        {card.footer.extraAlertCount > 0 && (
          <span className={`font-mono text-xs tabular-nums shrink-0 ${footerTone}`}>
            +{card.footer.extraAlertCount}
          </span>
        )}
      </div>
    </article>
  );
};
