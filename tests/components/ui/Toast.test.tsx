import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { Toast } from '../../../src/components/ui/Toast';
import { useToastStore } from '../../../src/hooks/use-toast';

describe('Toast', () => {
  beforeEach(() => {
    useToastStore.setState({ toasts: [] });
  });

  it('renders title and description with break-words and root with pr-10', () => {
    const { container } = render(
      <Toast id="t1" title="Notification Title" description="Notification details here" />
    );

    const root = container.firstElementChild;
    expect(root).toHaveClass('pr-10', 'rounded-none');

    const titleEl = screen.getByText('Notification Title');
    expect(titleEl).toHaveClass('break-words');

    const descEl = screen.getByText('Notification details here');
    expect(descEl).toHaveClass('break-words');
  });

  it('applies error styling classes for error type', () => {
    const { container } = render(
      <Toast id="t2" title="Error Title" type="error" />
    );
    const root = container.firstElementChild;
    expect(root).toHaveClass('border-status-red', 'text-status-red');
  });

  it('calls removeToast when close button is clicked', () => {
    useToastStore.setState({
      toasts: [{ id: 't-close', title: 'To Close' }]
    });

    render(<Toast id="t-close" title="To Close" />);
    const closeBtn = screen.getByRole('button', { name: /Close/i });
    fireEvent.click(closeBtn);

    expect(useToastStore.getState().toasts).toEqual([]);
  });
});
