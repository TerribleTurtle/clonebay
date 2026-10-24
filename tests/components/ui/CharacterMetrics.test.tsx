import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CharacterMetrics } from '../../../src/components/ui/CharacterMetrics';

const mockDefaultData = {
  activeShip: 'Unknown',
  clonesCount: 0,
  maxClones: 0,
  activeOrders: 0,
  unreadMail: 0,
  fatigueTimer: '00:00:00'
};

describe('CharacterMetrics', () => {
  it('renders all metrics with default values', () => {
    render(<CharacterMetrics data={mockDefaultData} />);
    expect(screen.getByText('Clones')).toBeInTheDocument();
    expect(screen.getByText('Fatigue')).toBeInTheDocument();
    expect(screen.getByText('Ship')).toBeInTheDocument();
    expect(screen.getByText('Orders')).toBeInTheDocument();
    expect(screen.getByText('Mail')).toBeInTheDocument();
  });

  it('displays correct context data', () => {
    const mockData = {
      activeShip: 'Venture',
      clonesCount: 2,
      maxClones: 5,
      activeOrders: 10,
      unreadMail: 3,
      fatigueTimer: '01:00:00'
    };
    render(<CharacterMetrics data={mockData} />);
    expect(screen.getByText('Venture')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('/ 5')).toBeInTheDocument();
    expect(screen.getByText('10')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('01:00:00')).toBeInTheDocument();
  });

  it('applies mobile grid col-span classes to metric blocks', () => {
    const { container } = render(<CharacterMetrics data={mockDefaultData} />);
    const metricTriggers = container.querySelectorAll('.last\\:col-span-2');
    expect(metricTriggers.length).toBeGreaterThan(0);
    expect(metricTriggers[0]).toHaveClass('md:last:col-span-1');
  });

  it('formats numeric ship typeName with Type ID prefix', () => {
    vi.useFakeTimers();
    const mockData = {
      ...mockDefaultData,
      shipContext: {
        shipName: 'My Miner',
        typeName: '624'
      }
    };
    render(<CharacterMetrics data={mockData} />);
    const shipBlock = screen.getByText('Ship').closest('div')!;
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
        typeName: 'Kestrel'
      }
    };
    render(<CharacterMetrics data={mockData} />);
    const shipBlock = screen.getByText('Ship').closest('div')!;
    act(() => {
      fireEvent.pointerMove(shipBlock);
      vi.advanceTimersByTime(300);
    });
    expect(screen.getAllByText('Kestrel').length).toBeGreaterThan(0);
    vi.useRealTimers();
  });
});
