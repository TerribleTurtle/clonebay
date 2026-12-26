import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PilotTable } from '../../src/components/PilotTable';
import { summarizeFleet } from '../../src/utils/fleetSummary';
import { DEFAULT_OFFLINE_STATUS, type CharacterStatus } from '../../src/store/slices/types';
import { logger } from '../../src/utils/logger';

vi.mock('../../src/utils/logger', () => ({
  logger: {
    error: vi.fn(),
  },
}));

describe('PilotTable', () => {
  const BASE_NOW = 1_700_000_000_000;

  it('renders semantic table rows, inline alerts, live timers, and fires inspect/remove handlers', () => {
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

    const { pilots } = summarizeFleet(characters, {}, 100_000_000, 500_000_000, 'alerts');
    const onInspect = vi.fn();
    const onRemove = vi.fn();

    render(
      <PilotTable
        pilots={pilots}
        characters={characters}
        nowMs={BASE_NOW}
        onInspect={onInspect}
        onRemove={onRemove}
      />
    );

    expect(screen.getByRole('region', { name: /Compact fleet telemetry table/i })).toBeInTheDocument();
    expect(screen.getByText('Skill Queue is Empty')).toBeInTheDocument();
    expect(screen.getByText('Nominal')).toBeInTheDocument();
    expect(screen.getByText('Due now')).toBeInTheDocument();
    expect(screen.getByText('01:00:00')).toBeInTheDocument();
    expect(screen.getByText('2.50B')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Red Pilot' }));
    expect(onInspect).toHaveBeenCalledWith('char-red');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Green Pilot' }));
    expect(onRemove).toHaveBeenCalledWith('char-green');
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
        onRemove={vi.fn()}
      />
    );

    const reauthLink = screen.getByRole('link', { name: /Re-Auth Expired Alt/i });
    expect(reauthLink).toHaveAttribute('href', '/auth/login?characterId=char-exp');
  });

  it('catches async onRemove rejections and logs via logger.error without unhandled rejection', async () => {
    const removalError = new Error('IDB delete failed');
    const rejectingRemove = vi.fn().mockRejectedValue(removalError);
    const unhandledListener = vi.fn();
    process.on('unhandledRejection', unhandledListener);

    const characters: Record<string, CharacterStatus> = {
      'char-1': {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Table Pilot',
        skills: 'Green',
        pi: 'Green',
        industry: 'Green',
      },
    };
    const { pilots } = summarizeFleet(characters, {}, 100_000_000, 500_000_000, 'alerts');

    try {
      render(
        <PilotTable
          pilots={pilots}
          characters={characters}
          nowMs={BASE_NOW}
          onInspect={vi.fn()}
          onRemove={rejectingRemove}
        />
      );
      fireEvent.click(screen.getByRole('button', { name: 'Remove Table Pilot' }));

      await waitFor(() => {
        expect(logger.error).toHaveBeenCalledWith(
          '[PilotTable] Failed to remove character char-1 from IDB:',
          removalError
        );
      });
      expect(unhandledListener).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandledListener);
    }
  });
});
