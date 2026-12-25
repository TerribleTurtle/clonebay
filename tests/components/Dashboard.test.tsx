import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Dashboard } from '../../src/components/Dashboard';
import { SettingsRepository } from '../../src/repositories/SettingsRepository';
import { CharacterService } from '../../src/services/CharacterService';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { logger } from '../../src/utils/logger';

// Mocks
vi.mock('../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

  it('delegates setMockMode solely to CharacterService.toggleMockMode without duplicate update', async () => {
    const toggleSpy = vi.spyOn(CharacterService, 'toggleMockMode').mockResolvedValue(undefined);
    const setMockModeSpy = vi.spyOn(useSettingsStore.getState(), 'setMockMode');

    render(<Dashboard />);
    fireEvent.click(screen.getByRole('button', { name: /Mock Mode: OFF/i }));

    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith(false);
    });
    expect(setMockModeSpy).not.toHaveBeenCalled();
  });

  it('logs async toggleMockMode failures via logger.error without unhandled rejection', async () => {
    const toggleError = new Error('Mock toggle IDB failure');
    vi.spyOn(CharacterService, 'toggleMockMode').mockRejectedValue(toggleError);
    const unhandledListener = vi.fn();
    process.on('unhandledRejection', unhandledListener);

    try {
      render(<Dashboard />);
      fireEvent.click(screen.getByRole('button', { name: /Mock Mode: OFF/i }));

      await waitFor(() => {
        expect(logger.error).toHaveBeenCalledWith(
          '[Dashboard] Failed to toggle mock mode:',
          toggleError
        );
      });
      expect(unhandledListener).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandledListener);
    }
  });
});
