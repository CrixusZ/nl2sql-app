import { XMarkIcon } from '@heroicons/react/24/outline'
import clsx from 'clsx'

import { useToastStore } from '../../stores/toastStore'

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts)
  const dismiss = useToastStore((s) => s.dismiss)

  if (toasts.length === 0) return null

  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex max-w-[min(100vw-2rem,22rem)] flex-col gap-2"
      role="region"
      aria-label="通知"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          className={clsx(
            'toast-enter pointer-events-auto flex items-start gap-2 rounded-xl border px-3 py-2.5 text-sm shadow-lg backdrop-blur-sm',
            t.variant === 'error' &&
              'border-rose-500/40 bg-rose-950/95 text-rose-100',
            t.variant === 'success' &&
              'border-emerald-500/40 bg-emerald-950/95 text-emerald-100',
            t.variant === 'info' &&
              'border-slate-600/60 bg-slate-900/95 text-slate-100',
          )}
        >
          <p className="min-w-0 flex-1 leading-snug">{t.message}</p>
          <button
            type="button"
            onClick={() => dismiss(t.id)}
            className="shrink-0 rounded p-0.5 opacity-70 hover:bg-white/10 hover:opacity-100"
            aria-label="关闭"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  )
}
