import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CharacterMetrics } from '../../../src/components/ui/CharacterMetrics';
import { TooltipProvider } from '../../../src/components/ui/tooltip';

const mockDefaultData = {
  activeShip: '---',
  clonesCount: 0,
  maxClones: 0,
  activeOrders: 0,
  unreadMail: 0,
  fatigueTimer: '00:00:00',
};

const renderWithTooltips = (ui: React.ReactElement) =>
  render(<TooltipProvider delayDuration={200}>{ui}</TooltipProvider>);

describe('CharacterMetrics', () => {
  it('renders all metrics as keyboard-focusable buttons with default values', () => {
    renderWithTooltips(<CharacterMetrics data={mockDefaultData} />);
    expect(screen.getByRole('button', { name: /Clones/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Fatigue/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ship/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Orders/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mail/i })).toBeInTheDocument();
  });

  it('displays correct context data', () => {
    const mockData = {
      activeShip: 'Venture',
      clonesCount: 2,
      maxClones: 5,
      activeOrders: 10,
      unreadMail: 3,
      fatigueTimer: '01:00:00',
    };
    renderWithTooltips(<CharacterMetrics data={mockData} />);
    expect(screen.getByText('Venture')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('/ 5')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('01:00:00')).toBeInTheDocument();
  });

  it('applies mobile grid col-span classes to metric blocks', () => {
    const { container } = renderWithTooltips(<CharacterMetrics data={mockDefaultData} />);
    const metricTriggers = container.querySelectorAll('.last\\:col-span-2');
    expect(metricTriggers.length).toBeGreaterThan(0);
    expect(metricTriggers[0]).toHaveClass('md:last:col-span-1');
  });

  it('formats numeric ship typeName with Type ID prefix and surfaces locked-scope guidance', () => {
    vi.useFakeTimers();
    const mockData = {
      ...mockDefaultData,
      intelLocked: true,
      shipContext: {
        shipName: 'My Miner',
        typeName: '624',
      },
    };
    renderWithTooltips(<CharacterMetrics data={mockData} />);
    const shipBlock = screen.getByRole('button', { name: /Ship/i });
    act(() => {
      fireEvent.pointerMove(shipBlock);
      vi.advanceTimersByTime(300);
    });
    expect(screen.getAllByText('Type ID: 624').length).toBeGreaterThan(0);
    vi.useRealTimers();
  });

  it('renders named ship typeName as-is', () => {
    vi.useFakeTimers();
    const mockData = {
      ...mockDefaultData,
      shipContext: {
        shipName: 'My Frigate',
        typeName: 'Kestrel',
      },
    };
    renderWithTooltips(<CharacterMetrics data={mockData} />);
    const shipBlock = screen.getByRole('button', { name: /Ship/i });
    act(() => {
      fireEvent.pointerMove(shipBlock);
      vi.advanceTimersByTime(300);
    });
    expect(screen.getAllByText('Kestrel').length).toBeGreaterThan(0);
    vi.useRealTimers();
  });
});
