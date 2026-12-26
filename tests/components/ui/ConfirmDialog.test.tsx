import { fireEvent, render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ConfirmDialog, ConfirmDialogHost } from '../../../src/components/ui/ConfirmDialog';
import { StatusGlyph } from '../../../src/components/ui/StatusGlyph';
import { requestConfirm } from '../../../src/hooks/useConfirm';

describe('ConfirmDialog', () => {
  it('opens a native modal dialog with closedby="closerequest", focuses Cancel, and invokes confirm/cancel', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Remove Pilot"
        description="Removes local tokens and cached data for this pilot."
        confirmLabel="Remove"
        cancelLabel="Cancel"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    const dialog = document.querySelector('dialog');
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute('closedby', 'closerequest');
    expect(dialog).not.toHaveAttribute('role');
    expect(dialog).not.toHaveAttribute('aria-modal');

    const cancelBtn = screen.getByRole('button', { name: 'Cancel' });
    expect(cancelBtn).toHaveFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('calls onCancel on native dialog close (e.g. Escape) without double firing', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();

    render(
      <ConfirmDialog
        open
        title="Confirm Wipe"
        description="Purges all local data."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    const dialog = document.querySelector('dialog');
    expect(dialog).not.toBeNull();
    fireEvent(dialog!, new Event('close'));

    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('resolves requestConfirm through ConfirmDialogHost', async () => {
    render(<ConfirmDialogHost />);

    const pending = requestConfirm({
      title: 'Confirm Action',
      description: 'Proceed with test action?',
      confirmLabel: 'Proceed',
    });

    const confirmBtn = await screen.findByRole('button', { name: 'Proceed' });
    fireEvent.click(confirmBtn);

    await expect(pending).resolves.toBe(true);
  });
});

describe('StatusGlyph', () => {
  it('renders distinct geometric shapes and accessible screen-reader labels for every status', () => {
    const { container } = render(
      <div>
        <StatusGlyph status="red" />
        <StatusGlyph status="yellow" />
        <StatusGlyph status="green" quiet />
        <StatusGlyph status="offline" />
      </div>
    );

    expect(screen.getByText('Critical')).toHaveClass('sr-only');
    expect(screen.getByText('Warning')).toHaveClass('sr-only');
    expect(screen.getByText('Nominal')).toHaveClass('sr-only');
    expect(screen.getByText('Offline')).toHaveClass('sr-only');

    expect(container.querySelectorAll('polygon')).toHaveLength(2);
    expect(container.querySelectorAll('circle')).toHaveLength(1);
    expect(container.querySelectorAll('rect')).toHaveLength(1);
  });
});
