import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { Toast } from '../../../src/components/ui/Toast';
import { Toaster } from '../../../src/components/ui/Toaster';
import { useToastStore } from '../../../src/hooks/use-toast';

describe('Toast & Toaster', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('renders status role, title, and description with break-words and pr-12', () => {
    const { container } = render(
      <Toast id="t1" title="Notification Title" description="Notification details here" />
    );

    const root = container.firstElementChild;
    expect(root).toHaveAttribute('role', 'status');
    expect(root).toHaveClass('pr-12', 'rounded-sm');

    const titleEl = screen.getByText('Notification Title');
    expect(titleEl).toHaveClass('break-words');

    const descEl = screen.getByText('Notification details here');
    expect(descEl).toHaveClass('break-words');
  });

  it('applies alert role and error styling for error type', () => {
    const { container } = render(
      <Toast id="t2" title="Error Title" type="error" />
    );
    const root = container.firstElementChild;
    expect(root).toHaveAttribute('role', 'alert');
    expect(root).toHaveClass('border-l-status-red', 'text-status-red');
  });

  it('calls removeToast when close button is clicked', () => {
    useToastStore.setState({
      toasts: [{ id: 't-close', title: 'To Close' }],
    });

    render(<Toast id="t-close" title="To Close" />);
    const closeBtn = screen.getByRole('button', { name: /Close/i });
    fireEvent.click(closeBtn);

    expect(useToastStore.getState().toasts).toEqual([]);
  });

  it('renders Toaster with an accessible polite notifications region', () => {
    useToastStore.setState({
      toasts: [{ id: 't-live', title: 'Synced', type: 'success' }],
    });

    render(<Toaster />);
    const region = screen.getByRole('region', { name: 'Notifications' });
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Synced')).toBeInTheDocument();
  });
});
