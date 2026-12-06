import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TrustPage from '../../../src/app/trust/page';
import { metadata as trustMetadata } from '../../../src/app/trust/layout';
import { useDataWipe } from '../../../src/hooks/useDataWipe';

vi.mock('../../../src/hooks/useDataWipe', () => ({
  useDataWipe: vi.fn()
}));

describe('TrustPage', () => {
  it('calls handleWipeData on Execute Terminal Wipe', () => {
    const mockHandleWipeData = vi.fn();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: mockHandleWipeData });

    render(<TrustPage />);
    const wipeBtn = screen.getByRole('button', { name: /Execute Terminal Wipe/i });
    fireEvent.click(wipeBtn);

    expect(mockHandleWipeData).toHaveBeenCalledWith(expect.stringContaining('Are you sure?'));
  });

  it('renders production host without literal backticks and exports route metadata', () => {
    const mockHandleWipeData = vi.fn();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: mockHandleWipeData });

    const { container } = render(<TrustPage />);
    expect(screen.getByText('clonebay.terribleturtles.dev')).toBeInTheDocument();
    expect(container.textContent).not.toContain('`');
    expect(trustMetadata.title).toBe('Trust & Legal | Clone Bay (Unofficial)');
    expect(trustMetadata.alternates?.canonical).toBe('/trust/');
  });
});

