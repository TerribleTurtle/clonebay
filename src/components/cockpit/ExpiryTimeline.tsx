import React from 'react';
import {
  TIMELINE_WINDOW_24H,
  TIMELINE_WINDOW_72H,
  type TimelineEvent,
  type TimelineView,
  type TimelineWindowHours,
} from '../../utils/fleetWorkbench';
import { formatLiveCountdown } from '../../utils/formatters';
import { StatusGlyph } from '../ui/StatusGlyph';

const AXIS_24H = ['NOW', '+6h', '+12h', '+18h', '+24h'] as const;
const AXIS_72H = ['NOW', '+18h', '+36h', '+54h', '+72h'] as const;
const MIN_TICK_PCT = 1;
const MAX_TICK_PCT = 99;

export interface ExpiryTimelineProps {
  view: TimelineView;
  nowMs: number;
  selectedPilotId: string | null;
  onWindowChange: (windowHours: TimelineWindowHours) => void;
  onSelectEvent: (event: TimelineEvent) => void;
}

export const ExpiryTimeline: React.FC<ExpiryTimelineProps> = ({
  view,
  nowMs,
  selectedPilotId,
  onWindowChange,
  onSelectEvent,
}) => {
  const axisLabels = view.windowHours === TIMELINE_WINDOW_24H ? AXIS_24H : AXIS_72H;

  return (
    <section
      aria-label="Fleet expiry timeline"
      className="shrink-0 border-b border-line bg-bay px-4 py-3 space-y-2.5 font-mono text-xs tabular-nums"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary">
            Expiry Timeline
          </h2>
          {view.overdueCount > 0 && (
            <span className="px-1.5 py-0.5 border border-status-red/60 bg-status-red/15 text-status-red text-[10px] font-semibold uppercase rounded-sm">
              {view.overdueCount} Overdue
            </span>
          )}
          {view.beyondWindowCount > 0 && (
            <span className="text-[10px] text-ink-muted">
              +{view.beyondWindowCount} beyond {view.windowHours}H
            </span>
          )}
        </div>

        <div
          role="group"
          aria-label="Timeline window"
          className="inline-flex border border-line bg-canvas rounded-sm overflow-hidden"
        >
          {([TIMELINE_WINDOW_24H, TIMELINE_WINDOW_72H] as const).map((hours) => {
            const active = view.windowHours === hours;
            return (
              <button
                key={hours}
                type="button"
                aria-pressed={active}
                onClick={() => onWindowChange(hours)}
                className={`h-7 px-2.5 text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                  active
                    ? 'bg-accent-tint text-accent font-semibold'
                    : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                }`}
              >
                {hours}H
              </button>
            );
          })}
        </div>
      </div>

      {/* Horizontal ruler rail */}
      <div className="space-y-1">
        <div className="relative h-8 border border-line bg-canvas rounded-none overflow-hidden">
          <div className="absolute inset-0 grid grid-cols-4 pointer-events-none" aria-hidden="true">
            <div className="border-r border-line/50" />
            <div className="border-r border-line/50" />
            <div className="border-r border-line/50" />
            <div />
          </div>

          {view.events.map((ev) => {
            const clampedPct = Math.min(MAX_TICK_PCT, Math.max(MIN_TICK_PCT, ev.positionPct));
            const isSelected = ev.characterId === selectedPilotId;
            const barTone =
              ev.severity === 'red'
                ? 'bg-status-red'
                : ev.severity === 'yellow'
                  ? 'bg-status-yellow'
                  : 'bg-status-green';
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent(ev)}
                style={{ left: `${clampedPct}%` }}
                aria-label={`${ev.displayName}: ${ev.label} (${ev.isOverdue ? 'Due now' : formatLiveCountdown(ev.expiresAt, nowMs)})`}
                title={`${ev.displayName} · ${ev.label}`}
                className={`absolute top-1 bottom-1 -translate-x-1/2 w-2.5 flex items-center justify-center rounded-sm transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-110'
                }`}
              >
                <span
                  className={`block w-1.5 h-full rounded-none ${barTone} ${
                    isSelected ? 'ring-1 ring-accent' : ''
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] text-ink-muted" aria-hidden="true">
          {axisLabels.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      </div>

      {/* Scannable interactive event chips */}
      {view.events.length === 0 ? (
        <p className="font-sans text-xs text-ink-secondary">
          No monitored timers expiring inside the next {view.windowHours} hours.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {view.events.map((ev) => {
            const isSelected = ev.characterId === selectedPilotId;
            const countdown = ev.isOverdue ? 'DUE' : formatLiveCountdown(ev.expiresAt, nowMs);
            return (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className={`inline-flex items-center gap-1.5 min-h-[28px] px-2 py-1 border rounded-sm text-[11px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    isSelected
                      ? 'border-accent bg-accent-tint text-ink-primary'
                      : 'border-line bg-panel text-ink-secondary hover:border-control hover:text-ink-primary'
                  }`}
                >
                  <StatusGlyph status={ev.severity} size="sm" />
                  <span className="text-[10px] font-semibold uppercase text-ink-muted">
                    {ev.domain}
                  </span>
                  <span className="font-sans text-ink-primary font-medium truncate max-w-[120px]">
                    {ev.displayName}
                  </span>
                  <span
                    className={
                      ev.severity === 'red'
                        ? 'text-status-red font-semibold'
                        : ev.severity === 'yellow'
                          ? 'text-status-yellow font-semibold'
                          : 'text-ink-secondary'
                    }
                  >
                    {countdown}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
