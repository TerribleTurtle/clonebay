// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitShell } from '../../../src/components/cockpit/CockpitShell';
import { DockedPilotInspector } from '../../../src/components/cockpit/DockedPilotInspector';
import { SeverityFilterTabs } from '../../../src/components/cockpit/SeverityFilterTabs';
import { useBoundStore } from '../../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../../src/store/useSettingsStore';

vi.mock('../../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('CockpitShell', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders single top navigation bar, severity filter pills, and quiet footer links', () => {
    render(
      <CockpitShell enableWorker={false}>
        <div>
          <h1>Fleet Overview</h1>
          <SeverityFilterTabs />
          <DockedPilotInspector />
        </div>
      </CockpitShell>
    );

    const primaryNav = screen.getByRole('navigation', { name: /^Primary$/i });
    expect(primaryNav).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Overview$/i })[0]).toHaveAttribute('href', '/');
    expect(screen.getAllByRole('link', { name: /^PI$/i })[0]).toHaveAttribute('href', '/pi');
    expect(screen.getAllByRole('link', { name: /^Industry$/i })[0]).toHaveAttribute('href', '/industry');
    expect(screen.getAllByRole('link', { name: /^Settings$/i })[0]).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('button', { name: /^Connect Pilot$/i })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /^All\s*6$/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Urgent\s*2$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Warn\s*2$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OK\s*2$/i })).toBeInTheDocument();

    expect(screen.getByRole('link', { name: /^Trust$/i })).toHaveAttribute('href', '/trust');
    expect(screen.getByRole('link', { name: /^Privacy$/i })).toHaveAttribute('href', '/privacy');
  });

  it('supports / search focus and 1-3 workbench keyboard shortcuts', () => {
    render(
      <CockpitShell enableWorker={false}>
        <h1>Fleet Overview</h1>
      </CockpitShell>
    );

    const search = screen.getByLabelText(/Search pilots, systems, or role tags/i);
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(search);

    search.blur();
    fireEvent.keyDown(window, { key: '2' });
    expect(window.location.pathname).toBe('/pi');

    fireEvent.keyDown(window, { key: '3' });
    expect(window.location.pathname).toBe('/industry');

    fireEvent.keyDown(window, { key: '1' });
    expect(window.location.pathname).toBe('/');
  });
});
