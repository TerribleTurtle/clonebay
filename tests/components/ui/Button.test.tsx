import { createRef } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { Button } from '../../../src/components/ui/Button';

describe('Button', () => {
  it('defaults to type="button" with secondary styling', () => {
    render(<Button>Click me</Button>);
    const btn = screen.getByRole('button', { name: 'Click me' });
    expect(btn).toBeInTheDocument();
    expect(btn).toHaveAttribute('type', 'button');
    expect(btn).toHaveClass('bg-panel', 'border-control', 'text-ink-primary');
  });

  it('renders primary filled accent variant', () => {
    render(<Button variant="primary">Add Pilot</Button>);
    const btn = screen.getByRole('button', { name: 'Add Pilot' });
    expect(btn).toHaveClass('bg-accent', 'text-canvas');
  });

  it('renders destructive variant', () => {
    render(<Button variant="destructive">Delete</Button>);
    const btn = screen.getByRole('button', { name: 'Delete' });
    expect(btn).toHaveClass('text-status-red');
  });

  it('renders ghost variant', () => {
    render(<Button variant="ghost">Ghost</Button>);
    const btn = screen.getByRole('button', { name: 'Ghost' });
    expect(btn).toHaveClass('text-ink-secondary');
  });

  it('supports size="sm", loading state, and React 19 ref prop', () => {
    const ref = createRef<HTMLButtonElement>();
    render(
      <Button ref={ref} size="sm" loading>
        Syncing
      </Button>
    );
    const btn = screen.getByRole('button', { name: 'Syncing' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
    expect(btn).toHaveClass('min-h-[36px]');
    expect(ref.current).toBe(btn);
  });
});
