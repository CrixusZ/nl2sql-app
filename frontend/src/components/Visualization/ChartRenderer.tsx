import 'echarts/theme/dark.js'

import type { ECharts } from 'echarts'
import ReactECharts from 'echarts-for-react'
import { useEffect, useRef } from 'react'

import type { EChartsOption } from '../../types'

export function ChartRenderer({
  option,
  onChartReady,
}: {
  option: EChartsOption
  onChartReady?: (inst: ECharts | null) => void
}) {
  const compRef = useRef<ReactECharts | null>(null)

  useEffect(() => {
    const inst = compRef.current?.getEchartsInstance?.() ?? null
    onChartReady?.(inst)
  }, [option, onChartReady])

  return (
    <ReactECharts
      ref={compRef}
      option={option}
      theme="dark"
      style={{ height: '100%', minHeight: 260 }}
      opts={{ renderer: 'canvas' }}
      lazyUpdate
    />
  )
}
