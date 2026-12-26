import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import '@testing-library/jest-dom';
import Home from '../../src/routes/HomePage';

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

vi.mock('../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useQueryParams: () => new URLSearchParams(),
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

test('renders the live Ops Desk cockpit with preview onboarding dock and Trust link', () => {
  render(<Home />);
  expect(screen.getByRole('heading', { level: 1, name: /^Ops Desk$/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Connect with EVE SSO/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Run Live Demo Worker/i })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Zero-Backend Proof/i })).toHaveAttribute('href', '/trust');
  expect(screen.getByRole('heading', { level: 2, name: /Expiry Timeline/i })).toBeInTheDocument();
});
