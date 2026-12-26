import React from 'react';
import type { ActionQueueGroups, ActionQueueItem } from '../../utils/fleetWorkbench';
import { formatLiveCountdown } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { StatusGlyph } from '../ui/StatusGlyph';

interface QueueSectionConfig {
  readonly key: keyof ActionQueueGroups;
  readonly title: string;
  readonly countTone: string;
}

const SECTIONS: readonly QueueSectionConfig[] = [
  { key: 'dueNow', title: 'Action Needed Now', countTone: 'text-status-red' },
  { key: 'under4h', title: 'Next 4 Hours', countTone: 'text-status-yellow' },
  { key: 'under24h', title: 'Next 24 Hours', countTone: 'text-ink-secondary' },
  { key: 'later', title: 'Nominal Fleet', countTone: 'text-ink-muted' },
];

export interface ActionQueueProps {
  groups: ActionQueueGroups;
  nowMs: number;
  selectedPilotId: string | null;
  hasActiveFilters: boolean;
  onSelectPilot: (characterId: string) => void;
  onClearFilters: () => void;
}

function renderTimingLabel(item: ActionQueueItem, nowMs: number): string {
  if (item.expiresAt === null) {
    return item.bucket === 'dueNow' ? 'Due' : item.bucket === 'later' ? 'OK' : 'Watch';
  }
  if (item.expiresAt <= nowMs) return 'DUE NOW';
  return formatLiveCountdown(item.expiresAt, nowMs);
}

export const ActionQueue: React.FC<ActionQueueProps> = ({
  groups,
  nowMs,
  selectedPilotId,
  hasActiveFilters,
  onSelectPilot,
  onClearFilters,
}) => {
  const totalItems =
    groups.dueNow.length + groups.under4h.length + groups.under24h.length + groups.later.length;

  if (totalItems === 0) {
    return (
      <div className="px-5 py-10 text-center space-y-3">
        <p className="font-sans text-sm text-ink-secondary">
          No fleet actions match your current filter.
        </p>
        {hasActiveFilters && (
          <Button variant="secondary" size="sm" onClick={onClearFilters}>
            Clear filters
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="px-5 py-4 space-y-6 font-mono text-xs tabular-nums">
      {SECTIONS.map((section) => {
        const items = groups[section.key];
        if (items.length === 0) return null;

        return (
          <section key={section.key} aria-label={section.title} className="space-y-1">
            <div className="flex items-baseline gap-2 pb-1.5 border-b border-line/60">
              <h2 className="font-sans text-xs font-medium text-ink-secondary">
                {section.title}
              </h2>
              <span className={`text-[11px] font-medium ${section.countTone}`}>
                {items.length}
              </span>
            </div>

            <ul className="divide-y divide-line/40">
              {items.map((item) => {
                const isSelected = item.characterId === selectedPilotId;
                const timing = renderTimingLabel(item, nowMs);
                const timingClass =
                  item.severity === 'red'
                    ? 'text-status-red font-medium'
                    : item.severity === 'yellow'
                      ? 'text-status-yellow font-medium'
                      : 'text-ink-muted';

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPilot(item.characterId)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`w-full text-left py-2.5 pl-3 pr-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 transition-colors duration-150 border-l-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                        isSelected
                          ? 'bg-panel/80 border-l-accent'
                          : 'hover:bg-panel/45 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <StatusGlyph
                          status={item.severity}
                          size="sm"
                          quiet={item.severity === 'green'}
                        />
                        <div className="min-w-0 flex flex-col sm:flex-row sm:items-baseline sm:gap-2.5">
                          <span className="font-sans text-[13px] font-medium text-ink-primary truncate shrink-0">
                            {item.displayName}
                          </span>
                          {item.roleTag && (
                            <span className="font-sans text-[11px] text-ink-muted shrink-0">
                              {item.roleTag}
                            </span>
                          )}
                          <span className="font-sans text-xs text-ink-secondary truncate">
                            {item.domain !== 'NOMINAL' ? `${item.domain} · ` : ''}
                            {item.headline}
                            {item.detail ? ` · ${item.detail}` : ''}
                          </span>
                        </div>
                      </div>

                      <span className={`shrink-0 pl-5 sm:pl-3 text-xs ${timingClass}`}>
                        {timing}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};
