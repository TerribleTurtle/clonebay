import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import TrustPage, { metadata as trustMetadata } from '../../../src/routes/TrustPage';
import { PI_SCOPE_READ_ONLY_NOTE } from '../../../src/config/scopePacks';
import { useDataWipe } from '../../../src/hooks/useDataWipe';

vi.mock('../../../src/hooks/useDataWipe', () => ({
  useDataWipe: vi.fn()
}));

describe('TrustPage', () => {
  it('calls handleWipeData on Wipe All Local Browser Data', () => {
    const mockHandleWipeData = vi.fn();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: mockHandleWipeData });

    render(<TrustPage />);
    expect(screen.getByRole('heading', { level: 1, name: /Trust & Legal Protocol/i })).toBeInTheDocument();
    const wipeBtn = screen.getByRole('button', { name: /Wipe All Local Browser Data/i });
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
    expect(trustMetadata.alternates?.canonical).toBe('/trust');
  });

  it('renders progressive scope packs, static script-src CSP, and candid AI disclosure', () => {
    const mockHandleWipeData = vi.fn();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: mockHandleWipeData });

    render(<TrustPage />);
    expect(screen.getByText('Core Chores')).toBeInTheDocument();
    expect(screen.getByText('Intel & Comms')).toBeInTheDocument();
    expect(screen.getByText('Corp Director')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(PI_SCOPE_READ_ONLY_NOTE, 'i'))).toBeInTheDocument();
    expect(screen.getByText(/default-src 'self'; script-src 'self';/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Transparency/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Revoke on CCP Portal/i })).toHaveAttribute(
      'href',
      'https://developers.eveonline.com/authorized-apps'
    );
  });
});
