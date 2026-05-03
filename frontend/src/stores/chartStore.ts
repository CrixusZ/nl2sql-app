import { create } from 'zustand'

import type { ApiMessage } from '../services/api'
import { parseChartConfigJson } from '../services/api'
import type { EChartsOption } from '../types'

const now = () => Date.now()

export const EMPTY_CHART_OPTION: EChartsOption = {
  title: {
    text: '暂无图表',
    left: 'center',
    top: 'middle',
    textStyle: { fontSize: 13, color: '#64748b' },
  },
  series: [],
}

export type ChartKind = 'bar' | 'line' | 'pie'

export interface ChartHistoryItem {
  id: string
  label: string
  option: EChartsOption
  createdAt: number
}

function normalizeSeries(opt: EChartsOption): Record<string, unknown>[] {
  const s = opt.series
  if (Array.isArray(s)) return s.filter(Boolean) as Record<string, unknown>[]
  if (s && typeof s === 'object') return [s as Record<string, unknown>]
  return []
}

export function inferChartKindFromOption(opt: EChartsOption): ChartKind {
  const series = normalizeSeries(opt)
  const t = typeof series[0]?.type === 'string' ? String(series[0].type) : ''
  if (t === 'line') return 'line'
  if (t === 'pie') return 'pie'
  return 'bar'
}

function isEmptyPlaceholder(opt: EChartsOption): boolean {
  const series = normalizeSeries(opt)
  if (series.length > 0) return false
  const te = opt.title
  const text =
    typeof te === 'object' && te !== null && 'text' in te
      ? String((te as { text?: string }).text ?? '')
      : ''
  return text.includes('暂无') || text.includes('尚无')
}

function pieToBarOption(
  opt: EChartsOption,
  s0: { data?: { name?: string; value?: number }[] },
): EChartsOption {
  const data = s0.data ?? []
  const categories = data.map((d) => String(d.name ?? ''))
  const values = data.map((d) => Number(d.value))
  return {
    title: opt.title,
    tooltip: { trigger: 'axis' },
    xAxis: { type: 'category', data: categories },
    yAxis: { type: 'value' },
    series: [{ type: 'bar', data: values }],
  }
}

function lineToPieOption(opt: EChartsOption, s0: { data?: unknown[] }): EChartsOption | null {
  const x = opt.xAxis as { data?: string[] } | undefined
  const categories = x?.data
  const nums = s0.data as unknown[] | undefined
  if (!categories?.length || !nums?.length) return null
  if (categories.length > 12) return null
  return {
    title: opt.title,
    tooltip: { trigger: 'item' },
    series: [
      {
        type: 'pie',
        radius: '65%',
        data: categories.map((name, i) => ({
          name,
          value: Number(nums[i] ?? 0),
        })),
      },
    ],
  }
}

export interface ChartState {
  currentOption: EChartsOption
  chartKind: ChartKind
  history: ChartHistoryItem[]
  isFullscreen: boolean
  setFullscreen: (v: boolean) => void
  setOption: (option: EChartsOption, label?: string) => void
  cycleChartKind: () => void
  pickHistory: (id: string) => void
  /** 切换会话或加载历史消息时，从后端消息里的 chart_config 恢复图表区 */
  restoreFromApiMessages: (messages: ApiMessage[]) => void
}

export const useChartStore = create<ChartState>((set, get) => ({
  currentOption: EMPTY_CHART_OPTION,
  chartKind: 'bar',
  history: [],
  isFullscreen: false,

  setFullscreen: (isFullscreen) => set({ isFullscreen }),

  setOption: (option, label) => {
    const id = `h-${crypto.randomUUID()}`
    const item: ChartHistoryItem = {
      id,
      label: label ?? '图表快照',
      option,
      createdAt: now(),
    }
    set((s) => ({
      currentOption: option,
      chartKind: inferChartKindFromOption(option),
      history: [item, ...s.history].slice(0, 12),
    }))
  },

  cycleChartKind: () => {
    const opt = get().currentOption
    if (isEmptyPlaceholder(opt)) return
    const series = normalizeSeries(opt)
    if (!series.length) return
    const s0 = series[0]!
    const t = typeof s0.type === 'string' ? s0.type : 'bar'

    let next: EChartsOption
    let kind: ChartKind

    if (t === 'pie') {
      next = pieToBarOption(opt, s0 as { data?: { name?: string; value?: number }[] })
      kind = 'bar'
    } else if (t === 'bar') {
      next = {
        ...opt,
        series: [{ ...s0, type: 'line', smooth: true, areaStyle: { opacity: 0.12 } }],
      }
      kind = 'line'
    } else if (t === 'line') {
      const pie = lineToPieOption(opt, s0 as { data?: unknown[] })
      if (pie) {
        next = pie
        kind = 'pie'
      } else {
        const barSeries = { ...s0, type: 'bar' } as Record<string, unknown>
        delete barSeries.areaStyle
        delete barSeries.smooth
        next = {
          ...opt,
          series: [barSeries],
        }
        kind = 'bar'
      }
    } else {
      return
    }

    set({ currentOption: next, chartKind: kind })
  },

  pickHistory: (id) => {
    const item = get().history.find((h) => h.id === id)
    if (item) {
      set({
        currentOption: item.option,
        chartKind: inferChartKindFromOption(item.option),
      })
    }
  },

  restoreFromApiMessages: (messages) => {
    const items: ChartHistoryItem[] = []
    for (const m of messages) {
      if (m.role !== 'assistant') continue
      const p = parseChartConfigJson(m.chart_config)
      if (!p?.option) continue
      const series = normalizeSeries(p.option)
      if (series.length === 0 && !p.option.dataset) continue
      items.push({
        id: `h-${m.id}`,
        label: p.chart_type || '图表',
        option: p.option,
        createdAt: new Date(m.created_at).getTime(),
      })
    }
    const newestFirst = [...items].reverse()
    const last = newestFirst[0]
    set({
      currentOption: last?.option ?? EMPTY_CHART_OPTION,
      chartKind: last ? inferChartKindFromOption(last.option) : 'bar',
      history: newestFirst.slice(0, 12),
    })
  },
}))
