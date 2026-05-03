import {
  ArrowsRightLeftIcon,
  ArrowsPointingOutIcon,
  PhotoIcon,
} from '@heroicons/react/24/outline'
import type { ECharts } from 'echarts'

import { useChartStore } from '../../stores/chartStore'

export function ChartToolbar({ chart }: { chart: ECharts | null }) {
  const cycleChartKind = useChartStore((s) => s.cycleChartKind)
  const setFullscreen = useChartStore((s) => s.setFullscreen)
  const isFullscreen = useChartStore((s) => s.isFullscreen)

  const downloadPng = () => {
    if (!chart) return
    const url = chart.getDataURL({
      type: 'png',
      pixelRatio: window.devicePixelRatio || 2,
      backgroundColor: '#020617',
    })
    const a = document.createElement('a')
    a.href = url
    a.download = `nl2sql-chart-${Date.now()}.png`
    a.click()
  }

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-slate-800/80 px-3 py-2">
      <button
        type="button"
        onClick={() => setFullscreen(!isFullscreen)}
        className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
        title="全屏"
      >
        <ArrowsPointingOutIcon className="h-4 w-4" />
        {isFullscreen ? '退出' : '全屏'}
      </button>
      <button
        type="button"
        onClick={downloadPng}
        disabled={!chart}
        className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
        title="导出 PNG"
      >
        <PhotoIcon className="h-4 w-4" />
        PNG
      </button>
      <button
        type="button"
        onClick={cycleChartKind}
        className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/60 px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
        title="在当前数据上切换柱状 / 折线 / 饼图"
      >
        <ArrowsRightLeftIcon className="h-4 w-4" />
        切换类型
      </button>
      <span className="ml-auto text-[10px] uppercase tracking-wide text-slate-500">ECharts</span>
    </div>
  )
}
