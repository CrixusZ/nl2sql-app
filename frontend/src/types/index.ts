import type { EChartsOption } from 'echarts'

export interface Conversation {
  id: string
  title: string
  updatedAt: number
}

export interface QueryTable {
  columns: string[]
  rows: (string | number | null)[][]
}

export interface UiMessage {
  id: string
  role: 'user' | 'assistant'
  createdAt: number
  /** 主文案（Markdown） */
  content?: string
  sql?: string
  table?: QueryTable
  /** 为 true 时展示思考动画占位 */
  thinking?: boolean
  /** 流式阶段展示的步骤文案 */
  thinkingStep?: string
}

export type SSEEventType =
  | 'thinking'
  | 'sql'
  | 'text'
  | 'data'
  | 'chart'
  | 'done'
  | 'error'

export interface ChartConfigPayload {
  chart_type: string
  option: EChartsOption
}

export type { EChartsOption }
