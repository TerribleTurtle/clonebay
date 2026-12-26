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
const MAX_HIGHLIGHT_EVENTS = 3;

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
  const highlights = view.events.slice(0, MAX_HIGHLIGHT_EVENTS);

  return (
    <section
      aria-label="Fleet expiry timeline"
      className="shrink-0 border-b border-line/60 px-5 py-3 space-y-2 font-mono text-xs tabular-nums"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-sans text-xs font-medium text-ink-secondary">Expiry Timeline</h2>
          {view.overdueCount > 0 && (
            <span className="text-[11px] font-medium text-status-red">
              {view.overdueCount} overdue
            </span>
          )}
          {view.beyondWindowCount > 0 && (
            <span className="text-[11px] text-ink-muted">
              +{view.beyondWindowCount} beyond {view.windowHours}H
            </span>
          )}
        </div>

        <div role="group" aria-label="Timeline window" className="inline-flex items-center gap-3">
          {([TIMELINE_WINDOW_24H, TIMELINE_WINDOW_72H] as const).map((hours) => {
            const active = view.windowHours === hours;
            return (
              <button
                key={hours}
                type="button"
                aria-pressed={active}
                onClick={() => onWindowChange(hours)}
                className={`min-h-[28px] px-1 text-[11px] uppercase tracking-wider border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  active
                    ? 'border-b-accent text-ink-primary font-semibold'
                    : 'border-b-transparent text-ink-muted hover:text-ink-primary'
                }`}
              >
                {hours}H
              </button>
            );
          })}
        </div>
      </div>

      {/* Clean horizontal ruler rail */}
      <div className="space-y-1">
        <div className="relative h-3 bg-panel rounded-none overflow-hidden" aria-hidden="true">
          <div className="absolute inset-0 grid grid-cols-4 pointer-events-none">
            <div className="border-r border-line/60" />
            <div className="border-r border-line/60" />
            <div className="border-r border-line/60" />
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
                  : 'bg-status-green/80';
            return (
              <span
                key={ev.id}
                style={{ left: `${clampedPct}%` }}
                className={`absolute top-0 bottom-0 -translate-x-1/2 w-1 pointer-events-none ${barTone} ${
                  isSelected ? 'z-20 ring-1 ring-accent' : 'z-10'
                }`}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[11px] text-ink-muted" aria-hidden="true">
          {axisLabels.map((tick) => (
            <span key={tick}>{tick}</span>
          ))}
        </div>
      </div>

      {/* Quiet inline summary of the next 3 soonest events (zero boxes) */}
      {highlights.length === 0 ? (
        <p className="font-sans text-xs text-ink-muted">
          No monitored timers expiring inside the next {view.windowHours} hours.
        </p>
      ) : (
        <ul className="flex flex-wrap items-center gap-x-5 gap-y-1">
          {highlights.map((ev) => {
            const isSelected = ev.characterId === selectedPilotId;
            const countdown = ev.isOverdue ? 'DUE' : formatLiveCountdown(ev.expiresAt, nowMs);
            return (
              <li key={ev.id}>
                <button
                  type="button"
                  onClick={() => onSelectEvent(ev)}
                  className={`inline-flex items-center gap-1.5 min-h-[28px] text-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm ${
                    isSelected ? 'text-accent' : 'text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  <StatusGlyph status={ev.severity} size="sm" />
                  <span className="font-sans font-medium text-ink-primary">{ev.displayName}</span>
                  <span className="text-ink-muted">{ev.domain}</span>
                  <span
                    className={
                      ev.severity === 'red'
                        ? 'text-status-red font-medium'
                        : ev.severity === 'yellow'
                          ? 'text-status-yellow font-medium'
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
