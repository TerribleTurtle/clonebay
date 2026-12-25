import { render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import '@testing-library/jest-dom';
import Home from '../../src/routes/HomePage';

vi.mock('../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

test('renders the Dashboard', () => {
  render(<Home />);
  expect(screen.getByText(/NO CLONES CONNECTED/i)).toBeInTheDocument();
});
