import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PilotDetailDrawer } from '../../src/components/PilotDetailDrawer';
import { ConfirmDialogHost } from '../../src/components/ui/ConfirmDialog';
import { CORE_CHORES_SCOPES, ESI_SCOPE, PI_SCOPE_READ_ONLY_NOTE } from '../../src/config/scopePacks';
import { useBoundStore, DEFAULT_OFFLINE_STATUS } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

describe('PilotDetailDrawer', () => {
  const BASE_NOW = 1_700_000_000_000;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(BASE_NOW);
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  afterEach(() => {
    vi.useRealTimers();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders Overview live countdowns, active alerts, locked-intel hints, and Scopes tab upgrade links', () => {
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
      piContext: { alerts: ['Jita I: Extractor expired'] },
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

    expect(screen.getByRole('heading', { level: 2, name: 'Telemetry Pilot' })).toBeInTheDocument();
    expect(screen.getByText('Jita I: Extractor expired')).toBeInTheDocument();
    expect(screen.getByText('Caldari Cruiser V')).toBeInTheDocument();
    expect(screen.getByText('02:00:00')).toBeInTheDocument();
    expect(screen.getByText('2d')).toBeInTheDocument();
    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText('01:00:00')).toBeInTheDocument();
    expect(screen.getByText(/Composite Formula/)).toBeInTheDocument();
    expect(screen.getByText(/Reactions · Jita IV - Moon 4/)).toBeInTheDocument();
    expect(screen.getByText('00:30:00')).toBeInTheDocument();

    // Switch to Scopes tab via ArrowRight / click
    const scopesTab = screen.getByRole('tab', { name: 'Scopes' });
    fireEvent.click(scopesTab);
    expect(scopesTab).toHaveAttribute('aria-selected', 'true');

    expect(screen.getByText('Core Chores')).toBeInTheDocument();
    expect(screen.getByText('Intel & Comms')).toBeInTheDocument();
    expect(screen.getByText('Corp Director')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(PI_SCOPE_READ_ONLY_NOTE))).toBeInTheDocument();
    expect(screen.getByText(ESI_SCOPE.MANAGE_PLANETS)).toBeInTheDocument();

    const upgradeLinks = screen.getAllByRole('link', { name: 'Enable Pack' });
    expect(upgradeLinks).toHaveLength(2);
    expect(upgradeLinks[0]).toHaveAttribute('href', '/auth/login?characterId=2112345678&packs=intel');
    expect(upgradeLinks[1]).toHaveAttribute('href', '/auth/login?characterId=2112345678&packs=corp');

    fireEvent.click(screen.getByRole('button', { name: /Close pilot details/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('never leaks live OAuth upgrade links in Demo Mode', () => {
    useSettingsStore.getState().setMockMode(true);
    useBoundStore.getState().updateCharacterStatus('90000001', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Vex Industrial',
      skills: 'Green',
    });

    render(<PilotDetailDrawer characterId="90000001" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Scopes' }));

    expect(screen.getByText(/Demo Mode: All Packs Simulated/i)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Enable Pack/i })).not.toBeInTheDocument();
  });

  it('supports Settings visibility toggles, custom threshold validation, and live ISK previews', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot Alpha',
      skills: 'Green',
    });

    render(<PilotDetailDrawer characterId="char-1" onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));

    const skillCheckbox = screen.getByLabelText(/Skill Queue/i);
    expect(skillCheckbox).toBeChecked();
    fireEvent.click(skillCheckbox);
    expect(useCharacterConfigStore.getState().configs['char-1']?.visibility.trackSkills).toBe(false);

    const warCheckbox = screen.getByLabelText(/War Alerts/i);
    expect(warCheckbox).toBeChecked();
    fireEvent.click(warCheckbox);
    expect(useCharacterConfigStore.getState().configs['char-1']?.visibility.trackWar).toBe(false);

    // Switch to Custom Override and test Red >= Yellow guard
    fireEvent.click(screen.getByLabelText(/Custom Override/i));
    const yellowInput = screen.getByLabelText(/Yellow Warning \(ISK\)/i);
    const redInput = screen.getByLabelText(/Red Critical \(ISK\)/i);

    expect(screen.getByText('= 500.0M ISK')).toBeInTheDocument();
    expect(screen.getByText('= 100.0M ISK')).toBeInTheDocument();

    fireEvent.change(redInput, { target: { value: '600000000' } });
    expect(screen.getByRole('alert')).toHaveTextContent(/strictly less than Yellow/i);
    expect(useCharacterConfigStore.getState().configs['char-1']?.overrides.walletRed).toBe(100_000_000);

    fireEvent.change(yellowInput, { target: { value: '800000000' } });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(useCharacterConfigStore.getState().configs['char-1']?.overrides.walletYellow).toBe(800_000_000);
    expect(useCharacterConfigStore.getState().configs['char-1']?.overrides.walletRed).toBe(600_000_000);
  });

  it('supports Prev/Next buttons, J/K stepping, and confirmed Remove Pilot via ConfirmDialog', async () => {
    vi.useRealTimers();
    useBoundStore.getState().updateCharacterStatus('p1', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot One',
      skills: 'Green',
    });
    useBoundStore.getState().updateCharacterStatus('p2', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot Two',
      skills: 'Green',
    });

    const onSelectPilot = vi.fn();
    const onRemovePilot = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(
      <>
        <PilotDetailDrawer
          characterId="p1"
          pilotIds={['p1', 'p2']}
          onSelectPilot={onSelectPilot}
          onRemovePilot={onRemovePilot}
          onClose={onClose}
        />
        <ConfirmDialogHost />
      </>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Next pilot' }));
    expect(onSelectPilot).toHaveBeenCalledWith('p2');

    fireEvent.keyDown(window, { key: 'k' });
    expect(onSelectPilot).toHaveBeenCalledWith('p2');

    // Open Settings and trigger confirmed removal
    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    const removeButtons = screen.getAllByRole('button', { name: 'Remove Pilot' });
    fireEvent.click(removeButtons[0]!);

    // Native ConfirmDialog opens with Cancel focused first
    const cancelBtn = await screen.findByRole('button', { name: 'Cancel' });
    expect(cancelBtn).toHaveFocus();

    const confirmRemoveBtns = screen.getAllByRole('button', { name: 'Remove Pilot' });
    await act(async () => {
      fireEvent.click(confirmRemoveBtns[confirmRemoveBtns.length - 1]!);
    });

    await waitFor(() => {
      expect(onRemovePilot).toHaveBeenCalledWith('p1');
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });

  it('resets ThresholdsTab draft and validation error when stepping between pilots', () => {
    vi.useRealTimers();
    useBoundStore.getState().updateCharacterStatus('p1', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot One',
      skills: 'Green',
    });
    useBoundStore.getState().updateCharacterStatus('p2', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot Two',
      skills: 'Green',
    });
    useCharacterConfigStore.getState().setOverride('p1', 'walletYellow', 600_000_000);
    useCharacterConfigStore.getState().setOverride('p1', 'walletRed', 200_000_000);
    useCharacterConfigStore.getState().setOverride('p2', 'walletYellow', 900_000_000);
    useCharacterConfigStore.getState().setOverride('p2', 'walletRed', 300_000_000);

    const { rerender } = render(
      <PilotDetailDrawer characterId="p1" pilotIds={['p1', 'p2']} onClose={vi.fn()} />
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Settings' }));
    const redInput = screen.getByLabelText(/Red Critical \(ISK\)/i);
    fireEvent.change(redInput, { target: { value: '750000000' } });
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(<PilotDetailDrawer characterId="p2" pilotIds={['p1', 'p2']} onClose={vi.fn()} />);

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText(/Yellow Warning \(ISK\)/i)).toHaveValue(900_000_000);
    expect(screen.getByLabelText(/Red Critical \(ISK\)/i)).toHaveValue(300_000_000);
  });
});
