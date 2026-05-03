import { create } from 'zustand'

export type ToastVariant = 'info' | 'error' | 'success'

export interface ToastItem {
  id: string
  message: string
  variant: ToastVariant
  /** auto-dismiss ms; 0 = no auto */
  duration: number
}

interface ToastState {
  toasts: ToastItem[]
  push: (message: string, variant?: ToastVariant, duration?: number) => void
  dismiss: (id: string) => void
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],

  push: (message, variant = 'info', duration = 4200) => {
    const id = `t-${crypto.randomUUID()}`
    const item: ToastItem = { id, message, variant, duration }
    set((s) => ({ toasts: [...s.toasts, item] }))
    if (duration > 0) {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) }))
      }, duration)
    }
  },

  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}))

/** 在非 React 模块（如 api 错误回调）中调用 */
export function showToast(message: string, variant: ToastVariant = 'info', duration?: number) {
  useToastStore.getState().push(message, variant, duration ?? (variant === 'error' ? 5200 : 4200))
}
