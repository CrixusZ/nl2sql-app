import clsx from 'clsx'
import { useEffect, useRef, useState } from 'react'

import { useChartStore } from '../../stores/chartStore'

function HistoryItem({
  label,
  onPick,
  eager,
}: {
  label: string
  onPick: () => void
  eager: boolean
}) {
  const ref = useRef<HTMLButtonElement>(null)
  const [showLabel, setShowLabel] = useState(eager)

  useEffect(() => {
    if (eager) return
    const el = ref.current
    if (!el) return
    const ob = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) setShowLabel(true)
      },
      { root: el.parentElement ?? undefined, rootMargin: '48px', threshold: 0.01 },
    )
    ob.observe(el)
    return () => ob.disconnect()
  }, [eager])

  return (
    <button
      ref={ref}
      type="button"
      onClick={onPick}
      className={clsx(
        'shrink-0 rounded-lg border px-2 py-1.5 text-left text-[11px] transition',
        'border-slate-700/80 bg-slate-900/50 text-slate-300 hover:border-violet-500/40 hover:bg-slate-800/80',
      )}
      title={label}
    >
      <span className="line-clamp-2 max-w-[7rem]">
        {showLabel ? label : '···'}
      </span>
    </button>
  )
}

export function ChartHistory() {
  const history = useChartStore((s) => s.history)
  const pickHistory = useChartStore((s) => s.pickHistory)

  if (history.length === 0) {
    return (
      <div className="border-t border-slate-800/80 px-3 py-3">
        <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-slate-500">
          历史图表
        </p>
        <p className="text-center text-xs text-slate-600">本轮对话生成图表后将出现在这里</p>
      </div>
    )
  }

  return (
    <div className="border-t border-slate-800/80 px-3 py-2">
      <p className="mb-2 text-[10px] font-medium uppercase tracking-wide text-slate-500">
        历史图表
      </p>
      <div className="flex max-h-24 gap-2 overflow-x-auto pb-1">
        {history.map((h, i) => (
          <HistoryItem
            key={h.id}
            label={h.label}
            eager={i < 6}
            onPick={() => pickHistory(h.id)}
          />
        ))}
      </div>
    </div>
  )
}
