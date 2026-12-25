// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import DebugPage, { metadata } from '../../../src/routes/DebugPage';
import { StatePersistenceService } from '../../../src/services/StatePersistenceService';
import { useLogStore } from '../../../src/store/useLogStore';

describe('DebugPage metadata & diagnostics', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    useLogStore.setState({ logs: [] });
    StatePersistenceService.cleanup();
  });

  afterEach(() => {
    StatePersistenceService.cleanup();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('sets noindex and nofollow robots metadata for /debug', () => {
    expect(metadata.robots).toEqual({
      index: false,
      follow: false,
    });

    render(React.createElement(DebugPage));
    const robotsMeta = document.head.querySelector('meta[name="robots"]');
    expect(robotsMeta).not.toBeNull();
    expect(robotsMeta?.getAttribute('content')).toBe('noindex, nofollow');
  });

  it('synchronously flushes cleared logs to localStorage when Purge Logs is clicked', () => {
    StatePersistenceService.subscribe();
    useLogStore.getState().addLog({
      id: 'debug-log-1',
      timestamp: 1700000000000,
      level: 'warn',
      message: 'Diagnostic entry',
      source: 'main',
    });
    StatePersistenceService.flush();

    render(React.createElement(DebugPage));
    const purgeButton = screen.getByRole('button', { name: /Purge Logs/i });
    fireEvent.click(purgeButton);

    expect(useLogStore.getState().logs).toEqual([]);
    const persisted = localStorage.getItem('eve-log-store');
    expect(persisted).not.toBeNull();
    expect(JSON.parse(persisted!).state.logs).toEqual([]);
  });
});
