import React from 'react';
import type { ActionQueueGroups, ActionQueueItem } from '../../utils/fleetWorkbench';
import { formatLiveCountdown } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { StatusGlyph } from '../ui/StatusGlyph';

interface QueueSectionConfig {
  readonly key: keyof ActionQueueGroups;
  readonly title: string;
  readonly badgeClass: string;
}

const SECTIONS: readonly QueueSectionConfig[] = [
  {
    key: 'dueNow',
    title: 'Action Needed Now',
    badgeClass: 'border-status-red/60 bg-status-red/15 text-status-red',
  },
  {
    key: 'under4h',
    title: 'Next 4 Hours',
    badgeClass: 'border-status-yellow/60 bg-status-yellow/15 text-status-yellow',
  },
  {
    key: 'under24h',
    title: 'Next 24 Hours',
    badgeClass: 'border-accent/50 bg-accent-tint text-accent',
  },
  {
    key: 'later',
    title: 'Nominal Fleet',
    badgeClass: 'border-status-green/50 bg-status-green/10 text-status-green',
  },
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
    return item.bucket === 'dueNow' ? 'ACTION' : item.bucket === 'later' ? 'NOMINAL' : 'WATCH';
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
      <div className="p-6 text-center space-y-3">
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
    <div className="p-4 space-y-5 font-mono text-xs tabular-nums">
      {SECTIONS.map((section) => {
        const items = groups[section.key];
        if (items.length === 0) return null;

        return (
          <section key={section.key} aria-label={section.title} className="space-y-2">
            <div className="flex items-center justify-between border-b border-line pb-1.5">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary">
                {section.title}
              </h2>
              <span
                className={`px-1.5 py-0.5 border rounded-sm text-[11px] font-semibold ${section.badgeClass}`}
              >
                {items.length}
              </span>
            </div>

            <ul className="divide-y divide-line border border-line bg-panel">
              {items.map((item) => {
                const isSelected = item.characterId === selectedPilotId;
                const timing = renderTimingLabel(item, nowMs);
                const timingClass =
                  item.severity === 'red'
                    ? 'text-status-red font-semibold'
                    : item.severity === 'yellow'
                      ? 'text-status-yellow font-semibold'
                      : 'text-ink-secondary';

                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectPilot(item.characterId)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`w-full text-left px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                        isSelected
                          ? 'bg-accent-tint border-l-2 border-l-accent'
                          : 'hover:bg-elevated border-l-2 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                        <StatusGlyph status={item.severity} size="sm" quiet={item.severity === 'green'} />
                        <span className="px-1.5 py-0.5 border border-line bg-canvas text-[11px] font-semibold uppercase text-ink-secondary rounded-sm shrink-0">
                          {item.domain === 'NOMINAL' ? 'OK' : item.domain}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-sans text-xs font-semibold text-ink-primary truncate">
                              {item.displayName}
                            </span>
                            {item.roleTag && (
                              <span className="px-1.5 py-0.5 bg-canvas border border-line text-[11px] text-accent rounded-sm shrink-0">
                                {item.roleTag}
                              </span>
                            )}
                          </div>
                          <p className="font-sans text-xs text-ink-secondary truncate">
                            {item.headline}
                            {item.detail ? ` · ${item.detail}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-5 sm:pl-0">
                        <span className={`text-xs ${timingClass}`}>{timing}</span>
                        <span className="text-[11px] uppercase tracking-wider text-ink-muted">
                          Inspect
                        </span>
                      </div>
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
