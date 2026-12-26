import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import '@testing-library/jest-dom';
import Home from '../../src/routes/HomePage';

vi.mock('../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useQueryParams: () => new URLSearchParams(),
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

test('renders the Dashboard onboarding hero with primary CTAs and Trust link', () => {
  render(<Home />);
  expect(
    screen.getByRole('heading', { level: 1, name: /Track skill queues, PI, and industry/i })
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Connect EVE Character/i })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Try Demo Fleet/i })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Verify OpSec & Scopes/i })).toHaveAttribute(
    'href',
    '/trust'
  );
});
