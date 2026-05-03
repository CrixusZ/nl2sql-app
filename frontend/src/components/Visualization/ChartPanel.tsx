import type { ECharts } from 'echarts'
import { useState } from 'react'
import clsx from 'clsx'

import { useChartStore } from '../../stores/chartStore'
import { ChartHistory } from './ChartHistory'
import { ChartRenderer } from './ChartRenderer'
import { ChartToolbar } from './ChartToolbar'

export function ChartPanel() {
  const currentOption = useChartStore((s) => s.currentOption)
  const isFullscreen = useChartStore((s) => s.isFullscreen)
  const [chart, setChart] = useState<ECharts | null>(null)

  return (
    <div
      className={clsx(
        'flex min-h-0 flex-1 flex-col',
        isFullscreen && 'fixed inset-0 z-[100] bg-slate-950',
      )}
    >
      <ChartToolbar chart={chart} />
      <div className="min-h-0 flex-1 px-2 py-2">
        <div className="h-full min-h-[280px] rounded-lg border border-slate-800/80 bg-slate-950/50 p-1">
          <ChartRenderer option={currentOption} onChartReady={setChart} />
        </div>
      </div>
      <ChartHistory />
    </div>
  )
}
