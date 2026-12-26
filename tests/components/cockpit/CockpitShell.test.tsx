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

  it('renders NeoCom rail, TelemetryStrip KPIs, StatusMicroBar, and severity filter counts', () => {
    render(
      <CockpitShell enableWorker={false}>
        <div className="flex-1 flex">
          <div>
            <h1>Ops Desk</h1>
            <SeverityFilterTabs />
          </div>
          <DockedPilotInspector />
        </div>
      </CockpitShell>
    );

    expect(screen.getByRole('navigation', { name: /^Primary$/i })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: /^Mobile workbenches$/i })).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /^All\s*6$/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /^Red\s*2$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Warn\s*2$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^OK\s*2$/i })).toBeInTheDocument();

    expect(screen.getByText(/^Preview$/i)).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Trust$/i })[0]).toHaveAttribute('href', '/trust');
  });

  it('supports / search focus and 1-4 workbench keyboard shortcuts', () => {
    render(
      <CockpitShell enableWorker={false}>
        <h1>Ops Desk</h1>
      </CockpitShell>
    );

    const search = screen.getByLabelText(/Search pilots, systems, or role tags/i);
    fireEvent.keyDown(window, { key: '/' });
    expect(document.activeElement).toBe(search);

    search.blur();
    fireEvent.keyDown(window, { key: '3' });
    expect(window.location.pathname).toBe('/pi');

    fireEvent.keyDown(window, { key: '2' });
    expect(window.location.pathname).toBe('/fleet');

    fireEvent.keyDown(window, { key: '4' });
    expect(window.location.pathname).toBe('/industry');

    fireEvent.keyDown(window, { key: '1' });
    expect(window.location.pathname).toBe('/');
  });
});
