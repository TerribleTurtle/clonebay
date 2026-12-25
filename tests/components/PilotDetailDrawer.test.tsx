import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PilotDetailDrawer } from '../../src/components/PilotDetailDrawer';
import { CORE_CHORES_SCOPES, ESI_SCOPE } from '../../src/config/scopePacks';
import { useBoundStore, DEFAULT_OFFLINE_STATUS } from '../../src/store/useBoundStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

describe('PilotDetailDrawer', () => {
  const BASE_NOW = 1_700_000_000_000;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_NOW);
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useSettingsStore.getState().resetToDefaults();
  });

  afterEach(() => {
    vi.useRealTimers();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders live countdowns for skills, PI, and industry plus scope-pack lock/upgrade cues', () => {
    useBoundStore.getState().updateCharacterStatus('2112345678', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Telemetry Pilot',
      locationName: 'Jita',
      isk: 750_000_000,
      totalSp: 42_000_000,
      grantedScopes: [...CORE_CHORES_SCOPES],
      skills: 'Green',
      skillsContext: {
        activeSkill: 'Caldari Cruiser V',
        timeRemaining: 7_200_000,
        queue: ['Caldari Cruiser V'],
      },
      activeSkillFinishAt: BASE_NOW + 7_200_000,
      queueFinishAt: BASE_NOW + 48 * 3_600_000,
      pi: 'Red',
      piTimers: [
        {
          planetId: 40000001,
          planetName: 'Jita I',
          systemName: 'Jita',
          planetType: 'temperate',
          expiresAt: BASE_NOW, // exact zero boundary -> Expired
          status: 'Red',
        },
        {
          planetId: 40000002,
          planetName: 'Jita II',
          systemName: 'Jita',
          planetType: 'barren',
          expiresAt: BASE_NOW + 3_600_000,
          status: 'Yellow',
        },
      ],
      industry: 'Yellow',
      indyTimers: [
        {
          jobId: 901,
          activityId: 9,
          blueprintName: 'Composite Formula',
          locationName: 'Jita IV - Moon 4',
          runs: 4,
          endAt: BASE_NOW + 1_800_000,
          jobStatus: 'active',
          status: 'Yellow',
        },
      ],
    });

    const onClose = vi.fn();
    render(<PilotDetailDrawer characterId="2112345678" onClose={onClose} />);

    expect(screen.getByRole('heading', { level: 1, name: 'Telemetry Pilot' })).toBeInTheDocument();
    expect(screen.getByText('Caldari Cruiser V')).toBeInTheDocument();
    expect(screen.getByText('02:00:00')).toBeInTheDocument();
    expect(screen.getByText('2d')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText('01:00:00')).toBeInTheDocument();
    expect(screen.getByText(/Composite Formula/)).toBeInTheDocument();
    expect(screen.getByText(/Reactions · Jita IV - Moon 4/)).toBeInTheDocument();
    expect(screen.getByText('00:30:00')).toBeInTheDocument();

    // Scope packs: Core enabled, Intel & Corp locked with upgrade links
    expect(screen.getByText('Enabled')).toBeInTheDocument();
    expect(screen.getAllByText('Locked')).toHaveLength(2);
    const upgradeLinks = screen.getAllByRole('link', { name: 'Enable Pack' });
    expect(upgradeLinks).toHaveLength(2);
    expect(upgradeLinks[0]).toHaveAttribute('href', '/auth/login?characterId=2112345678&packs=intel');
    expect(upgradeLinks[1]).toHaveAttribute('href', '/auth/login?characterId=2112345678&packs=corp');
    expect(screen.getByText(ESI_SCOPE.MANAGE_PLANETS)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Close pilot details/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
