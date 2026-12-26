import { create } from 'zustand';

const DEFAULT_DURATION = 5000;
const RESET_UI_STORES_EVENT = 'clonebay:reset-ui-stores';

export type ToastType = 'default' | 'error' | 'success' | 'warning';

export interface Toast {
  id: string;
  title?: string;
  description?: string;
  type?: ToastType;
  duration?: number;
}

interface ToastStore {
  toasts: Toast[];
  addToast: (toast: Omit<Toast, 'id'>) => void;
  removeToast: (id: string) => void;
  clearToasts: () => void;
}

let count = 0;
const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearToastTimer(id: string) {
  const timer = toastTimers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    toastTimers.delete(id);
  }
}

export const useToastStore = create<ToastStore>((set) => ({
  toasts: [],
  addToast: (toast) => {
    const id = `toast-${count++}`;
    set((state) => ({ toasts: [...state.toasts, { ...toast, id }] }));

    const timer = setTimeout(() => {
      toastTimers.delete(id);
      set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
    }, toast.duration ?? DEFAULT_DURATION);
    toastTimers.set(id, timer);
  },
  removeToast: (id) => {
    clearToastTimer(id);
    set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) }));
  },
  clearToasts: () => {
    for (const timer of toastTimers.values()) {
      clearTimeout(timer);
    }
    toastTimers.clear();
    set({ toasts: [] });
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener(RESET_UI_STORES_EVENT, () => {
    useToastStore.getState().clearToasts();
  });
}

export const toast = (props: Omit<Toast, 'id'>) => useToastStore.getState().addToast(props);
