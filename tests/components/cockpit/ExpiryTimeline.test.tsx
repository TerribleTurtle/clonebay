// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ExpiryTimeline } from '../../../src/components/cockpit/ExpiryTimeline';
import {
  TIMELINE_WINDOW_24H,
  TIMELINE_WINDOW_72H,
  type TimelineView,
} from '../../../src/utils/fleetWorkbench';
import { MS_PER_HOUR } from '../../../src/utils/formatters';

const BASE_NOW = 1_780_000_000_000;

describe('ExpiryTimeline', () => {
  it('renders 24H/72H window controls, overdue badge, and selects pilot on event click', () => {
    const onWindowChange = vi.fn();
    const onSelectEvent = vi.fn();
    const view: TimelineView = {
      windowHours: TIMELINE_WINDOW_24H,
      overdueCount: 1,
      visibleCount: 2,
      beyondWindowCount: 3,
      events: [
        {
          id: 'p1:pi:1',
          characterId: 'p1',
          displayName: 'Vex Industrial',
          roleTag: 'PI / Indy',
          domain: 'PI',
          label: 'PI · Sasta III',
          expiresAt: BASE_NOW,
          remainingMs: 0,
          isOverdue: true,
          positionPct: 0,
          severity: 'red',
        },
        {
          id: 'p2:indy:2',
          characterId: 'p2',
          displayName: 'Nyx Researcher',
          roleTag: 'T2 Research',
          domain: 'INDY',
          label: 'Rifter Blueprint',
          expiresAt: BASE_NOW + 2 * MS_PER_HOUR,
          remainingMs: 2 * MS_PER_HOUR,
          isOverdue: false,
          positionPct: 8.33,
          severity: 'yellow',
        },
      ],
    };

    render(
      <ExpiryTimeline
        view={view}
        nowMs={BASE_NOW}
        selectedPilotId="p1"
        onWindowChange={onWindowChange}
        onSelectEvent={onSelectEvent}
      />
    );

    expect(screen.getByText('1 Overdue')).toBeInTheDocument();
    expect(screen.getByText('+3 beyond 24H')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '24H' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '72H' })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: '72H' }));
    expect(onWindowChange).toHaveBeenCalledWith(TIMELINE_WINDOW_72H);

    fireEvent.click(screen.getAllByRole('button', { name: /Nyx Researcher/i })[0]!);
    expect(onSelectEvent).toHaveBeenCalledWith(view.events[1]);
  });
});
