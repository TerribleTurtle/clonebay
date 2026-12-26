import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Footer } from '../../src/components/Footer';
import { CCP_LEGAL_NOTICE, REPO_URL, UNOFFICIAL_NOTICE } from '../../src/config/constants';

describe('Footer', () => {
  it('renders unofficial fan project notice, accessible navigation links, and CCP legal notice', () => {
    render(<Footer />);

    expect(screen.getByText(UNOFFICIAL_NOTICE)).toBeInTheDocument();

    const privacyLink = screen.getByRole('link', { name: /^Privacy$/i });
    expect(privacyLink).toHaveAttribute('href', '/privacy');
    expect(privacyLink).toHaveClass('min-h-[44px]');

    const trustLink = screen.getByRole('link', { name: /^Trust & Legal$/i });
    expect(trustLink).toHaveAttribute('href', '/trust');
    expect(trustLink).toHaveClass('min-h-[44px]');

    const githubLink = screen.getByRole('link', { name: /^GitHub$/i });
    expect(githubLink).toHaveAttribute('href', REPO_URL);
    expect(githubLink).toHaveClass('min-h-[44px]');

    expect(screen.getByText(CCP_LEGAL_NOTICE)).toBeInTheDocument();
  });
});
