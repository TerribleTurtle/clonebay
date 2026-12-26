import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { GlobalHeader } from '../../src/components/GlobalHeader';

describe('GlobalHeader', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('renders brand link without an h1, primary navigation links, and local-only badge', () => {
    render(<GlobalHeader />);

    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    const brandLink = screen.getByRole('link', { name: /CLONE_BAY/i });
    expect(brandLink).toHaveAttribute('href', '/');

    const fleetLink = screen.getByRole('link', { name: /^Fleet$/i });
    expect(fleetLink).toHaveAttribute('href', '/');
    expect(fleetLink).toHaveAttribute('aria-current', 'page');

    expect(screen.getByRole('link', { name: /^Trust & Legal$/i })).toHaveAttribute('href', '/trust');
    expect(screen.getByRole('link', { name: /^Settings$/i })).toHaveAttribute('href', '/settings');
    expect(screen.getByRole('link', { name: /Local-only/i })).toHaveAttribute('href', '/trust');
  });

  it('toggles mobile navigation with aria-expanded, aria-controls, and closes on Escape', () => {
    render(<GlobalHeader />);

    const toggle = screen.getByRole('button', { name: /Toggle mobile menu/i });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'mobile-nav');
    expect(screen.queryByRole('navigation', { name: /Mobile Navigation/i })).not.toBeInTheDocument();

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('navigation', { name: /Mobile Navigation/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('navigation', { name: /Mobile Navigation/i })).not.toBeInTheDocument();
  });
});
