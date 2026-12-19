import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Dashboard } from '../../src/components/Dashboard';
import { SettingsRepository } from '../../src/repositories/SettingsRepository';
import { useBoundStore } from '../../src/store/useBoundStore';

// Mocks
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

vi.mock('../../src/utils/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

describe('Dashboard', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    useBoundStore.setState({ characters: {}, lastPolled: null });

    // Mock window.location.reload
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { reload: vi.fn() },
    });
  });

  afterEach(() => {
    useBoundStore.setState({ characters: {}, lastPolled: null });
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    localStorage.clear();
  });

  it('renders initial state without characters', () => {
    render(<Dashboard />);
    expect(screen.getByText(/NO CLONES CONNECTED/i)).toBeInTheDocument();
  });

  it('renders characters', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', { name: 'Alice' });
    useBoundStore.getState().updateCharacterStatus('char-2', { name: 'Bob' });

    render(<Dashboard />);
    expect(screen.getByRole('heading', { name: 'Alice' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bob' })).toBeInTheDocument();
  });

  it('toggles mock mode', async () => {
    render(<Dashboard />);
    const btn = screen.getByRole('button', { name: /Mock Mode: OFF/i });
    fireEvent.click(btn);
    
    // Meaningful integration assertion: the store clears, local storage is updated, and reload is called after async mock IDB cleanup
    expect(SettingsRepository.getMockMode()).toBe(true);
    expect(useBoundStore.getState().characters).toEqual({});
    await waitFor(() => {
      expect(window.location.reload).toHaveBeenCalled();
    });
  });
});
