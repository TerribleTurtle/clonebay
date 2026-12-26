import { create } from 'zustand';

const RESET_UI_STORES_EVENT = 'clonebay:reset-ui-stores';

export interface ConfirmOptions {
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'destructive' | 'primary';
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

interface ConfirmStore {
  pending: PendingConfirm | null;
  openConfirm: (options: ConfirmOptions) => Promise<boolean>;
  respond: (confirmed: boolean) => void;
  reset: () => void;
}

export const useConfirmStore = create<ConfirmStore>((set, get) => ({
  pending: null,
  openConfirm: (options) => {
    const existing = get().pending;
    if (existing) {
      existing.resolve(false);
    }
    return new Promise<boolean>((resolve) => {
      set({
        pending: {
          ...options,
          resolve,
        },
      });
    });
  },
  respond: (confirmed) => {
    const current = get().pending;
    if (!current) return;
    set({ pending: null });
    current.resolve(confirmed);
  },
  reset: () => {
    const current = get().pending;
    if (!current) return;
    set({ pending: null });
    current.resolve(false);
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener(RESET_UI_STORES_EVENT, () => {
    useConfirmStore.getState().reset();
  });
}

export const requestConfirm = (options: ConfirmOptions): Promise<boolean> =>
  useConfirmStore.getState().openConfirm(options);
