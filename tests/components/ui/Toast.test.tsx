import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Toast } from '../../../src/components/ui/Toast';
import { Toaster } from '../../../src/components/ui/Toaster';
import { useToastStore } from '../../../src/hooks/use-toast';

describe('Toast & Toaster', () => {
  beforeEach(() => {
    useToastStore.getState().clearToasts();
  });

  afterEach(() => {
    act(() => {
      useToastStore.getState().clearToasts();
    });
    vi.useRealTimers();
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

  it('tracks and cancels pending toast timers on removeToast and clearToasts and respects duration: 0', () => {
    vi.useFakeTimers();
    const clearSpy = vi.spyOn(globalThis, 'clearTimeout');

    useToastStore.getState().addToast({ title: 'Instant', duration: 0 });
    expect(useToastStore.getState().toasts).toHaveLength(1);
    vi.advanceTimersByTime(0);
    expect(useToastStore.getState().toasts).toHaveLength(0);

    useToastStore.getState().addToast({ title: 'Manual Close', duration: 5000 });
    const addedId = useToastStore.getState().toasts[0]!.id;
    useToastStore.getState().removeToast(addedId);
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(useToastStore.getState().toasts).toEqual([]);

    useToastStore.getState().addToast({ title: 'Bulk Clear', duration: 5000 });
    useToastStore.getState().clearToasts();
    expect(clearSpy).toHaveBeenCalledTimes(2);
    expect(useToastStore.getState().toasts).toEqual([]);
    clearSpy.mockRestore();
  });
});
