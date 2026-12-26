import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SystemErrorUI } from '../../src/components/SystemErrorUI';
import { useDataWipe } from '../../src/hooks/useDataWipe';

vi.mock('../../src/hooks/useDataWipe', () => ({
  useDataWipe: vi.fn(),
}));

describe('SystemErrorUI', () => {
  const mockHandleWipeData = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useDataWipe).mockReturnValue({
      handleWipeData: mockHandleWipeData,
    });
  });

  it('renders the error message, Reload View button, Diagnostic Logs link, and Clear Local Cache action', () => {
    const error = new Error('Test critical failure');
    const mockReset = vi.fn();

    render(<SystemErrorUI error={error} reset={mockReset} />);

    expect(screen.getByText(/Test critical failure/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Diagnostic Logs/i })).toHaveAttribute('href', '/debug');
    expect(screen.getByRole('button', { name: /Clear Local Cache/i })).toBeInTheDocument();

    const retryButton = screen.getByRole('button', { name: /Reload View/i });
    expect(retryButton).toBeInTheDocument();

    fireEvent.click(retryButton);
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('calls reset() after Clear Local Cache succeeds and skips reset() when cancelled or failed', async () => {
    const error = new Error('Corrupted cache');
    const mockReset = vi.fn();

    mockHandleWipeData.mockResolvedValueOnce(false);
    render(<SystemErrorUI error={error} reset={mockReset} />);
    fireEvent.click(screen.getByRole('button', { name: /Clear Local Cache/i }));

    await waitFor(() => {
      expect(mockHandleWipeData).toHaveBeenCalledTimes(1);
    });
    expect(mockReset).not.toHaveBeenCalled();

    mockHandleWipeData.mockResolvedValueOnce(true);
    fireEvent.click(screen.getByRole('button', { name: /Clear Local Cache/i }));

    await waitFor(() => {
      expect(mockReset).toHaveBeenCalledTimes(1);
    });
  });
});
