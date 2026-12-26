import { useEffect, useId, useRef } from 'react';
import { useConfirmStore } from '../../hooks/useConfirm';
import { Button } from './Button';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string | undefined;
  cancelLabel?: string | undefined;
  variant?: 'destructive' | 'primary' | undefined;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'destructive',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const resolvedRef = useRef(false);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.setAttribute('closedby', 'closerequest');

    if (open) {
      resolvedRef.current = false;
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', '');
        }
      }
      cancelBtnRef.current?.focus();
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (dialog) {
      dialog.returnValue = '';
    }
    if (!resolvedRef.current) {
      resolvedRef.current = true;
      onCancel();
    }
  };

  const handleCancelClick = () => {
    resolvedRef.current = true;
    const dialog = dialogRef.current;
    if (dialog && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close('cancel');
      } else {
        dialog.removeAttribute('open');
      }
      dialog.returnValue = '';
    }
    onCancel();
  };

  const handleConfirmClick = () => {
    resolvedRef.current = true;
    const dialog = dialogRef.current;
    if (dialog && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close('confirm');
      } else {
        dialog.removeAttribute('open');
      }
      dialog.returnValue = '';
    }
    onConfirm();
  };

  const accentBarClass = variant === 'destructive' ? 'bg-status-red' : 'bg-accent';

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onClose={handleClose}
      className="cb-dialog m-auto w-[calc(100%-2rem)] max-w-md border border-control bg-panel p-0 text-ink-primary rounded-none"
    >
      <div className="relative p-6">
        <div className={`absolute top-0 left-0 right-0 h-0.5 ${accentBarClass}`} aria-hidden="true" />
        <h2
          id={titleId}
          className="font-sans text-base font-semibold tracking-tight text-ink-primary"
        >
          {title}
        </h2>
        <p
          id={descriptionId}
          className="mt-2.5 text-sm leading-relaxed text-ink-secondary"
        >
          {description}
        </p>

        <form method="dialog" className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
          <Button
            ref={cancelBtnRef}
            type="button"
            variant="secondary"
            autoFocus
            onClick={handleCancelClick}
          >
            {cancelLabel}
          </Button>
          <Button
            type="button"
            variant={variant}
            onClick={handleConfirmClick}
          >
            {confirmLabel}
          </Button>
        </form>
      </div>
    </dialog>
  );
}

export function ConfirmDialogHost() {
  const pending = useConfirmStore((s) => s.pending);
  const respond = useConfirmStore((s) => s.respond);

  return (
    <ConfirmDialog
      open={pending !== null}
      title={pending?.title ?? ''}
      description={pending?.description ?? ''}
      confirmLabel={pending?.confirmLabel}
      cancelLabel={pending?.cancelLabel}
      variant={pending?.variant}
      onConfirm={() => respond(true)}
      onCancel={() => respond(false)}
    />
  );
}
