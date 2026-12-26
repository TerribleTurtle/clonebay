import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PilotTable } from '../../src/components/PilotTable';
import { summarizeFleet } from '../../src/utils/fleetSummary';
import { DEFAULT_OFFLINE_STATUS, type CharacterStatus } from '../../src/store/slices/types';

describe('PilotTable', () => {
  const BASE_NOW = 1_700_000_000_000;

  it('renders semantic table rows without [X] delete traps, supports sortable headers, and respects visibility', () => {
    const characters: Record<string, CharacterStatus> = {
      'char-red': {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Red Pilot',
        locationName: 'Jita',
        isk: 50_000_000,
        skills: 'Red',
        skillsContext: { activeSkill: 'None', timeRemaining: 0, queue: ['Skill Queue is Empty'] },
        pi: 'Green',
        industry: 'Green',
        piTimers: [
          {
            planetId: 40000001,
            planetName: 'Jita I',
            systemName: 'Jita',
            expiresAt: BASE_NOW, // exact zero boundary -> Due now
            status: 'Red',
          },
        ],
      },
      'char-green': {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Green Pilot',
        locationName: 'Amarr',
        isk: 2_500_000_000,
        skills: 'Green',
        pi: 'Green',
        industry: 'Green',
        activeSkillFinishAt: BASE_NOW + 3_600_000,
      },
    };

    const configs = {
      'char-green': {
        visibility: {
          trackSkills: true,
          trackPi: true,
          trackIndy: true,
          trackMail: false,
          trackWar: true,
        },
        overrides: {},
      },
    };

    const { pilots } = summarizeFleet(characters, configs, 100_000_000, 500_000_000, 'alerts');
    const onInspect = vi.fn();
    const onSortChange = vi.fn();

    render(
      <PilotTable
        pilots={pilots}
        characters={characters}
        configs={configs}
        nowMs={BASE_NOW}
        density="triage"
        sortBy="alerts"
        onSortChange={onSortChange}
        onInspect={onInspect}
      />
    );

    expect(screen.getByRole('region', { name: /Compact fleet telemetry table/i })).toBeInTheDocument();
    expect(screen.getByText('Skill Queue is Empty')).toBeInTheDocument();
    expect(screen.getByText('Nominal', { selector: 'span.font-sans' })).toBeInTheDocument();
    expect(screen.getByText('Due now')).toBeInTheDocument();
    expect(screen.getByText('01:00:00')).toBeInTheDocument();
    expect(screen.getByText('2.50B')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Remove/i })).not.toBeInTheDocument();

    const alertsHeader = screen.getByRole('button', { name: /Alerts/i }).closest('th');
    expect(alertsHeader).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: 'ISK' }));
    expect(onSortChange).toHaveBeenCalledWith('isk');

    fireEvent.click(screen.getByRole('button', { name: 'Red Pilot' }));
    expect(onInspect).toHaveBeenCalledWith('char-red');
  });

  it('renders a per-pilot Re-Auth link in Actions when a pilot OAuth session is expired', () => {
    const characters: Record<string, CharacterStatus> = {
      'char-exp': {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Expired Alt',
        authExpired: true,
      },
    };
    const { pilots } = summarizeFleet(characters, {}, 100_000_000, 500_000_000, 'alerts');

    render(
      <PilotTable
        pilots={pilots}
        characters={characters}
        nowMs={BASE_NOW}
        onInspect={vi.fn()}
      />
    );

    const reauthLink = screen.getByRole('link', { name: /Re-Auth Expired Alt/i });
    expect(reauthLink).toHaveAttribute('href', '/auth/login?characterId=char-exp');
  });
});
