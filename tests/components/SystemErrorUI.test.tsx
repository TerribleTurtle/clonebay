import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { SystemErrorUI } from '../../src/components/SystemErrorUI';

describe('SystemErrorUI', () => {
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
});
