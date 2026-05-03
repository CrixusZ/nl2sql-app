/** Backend API + SSE（`/api` 由 Vite 代理到后端）。字段名与 FastAPI 返回 JSON 一致（snake_case）。 */

import { readSseEvents } from '../hooks/useSSE'
import type { ChartConfigPayload } from '../types'
import type { QueryTable } from '../types'

const API_PREFIX = '/api'

// --- REST：与 backend app/schemas、app/api 一致 ---

/** GET /api/health */
export interface ApiHealthResponse {
  status: string
  service: string
}

/** GET /api/database/tables */
export interface ApiDatabaseTablesResponse {
  tables: string[]
}

/** GET /api/database/tables/{name} */
export interface ApiDatabaseTableDetailResponse {
  name: string
  ddl: string | null
  columns: string | null
}

export interface ApiMessage {
  id: string
  role: string
  content: string
  sql_query: string | null
  query_result: string | null
  chart_config: string | null
  created_at: string
}

export interface ApiConversationListItem {
  id: string
  title: string
  updated_at: string
}

export interface ApiConversationWithMessages {
  id: string
  title: string
  summary: string | null
  created_at: string
  updated_at: string
  messages: ApiMessage[]
}

/** POST /api/chat/stream 请求体 — 对应 backend ChatStreamRequest */
export interface ChatStreamRequestBody {
  conversation_id: string | null
  message: string
}

/**
 * SSE `data:` JSON，与 backend app/api/chat.py 推送一致（非方舟原始 chunk）。
 */
export interface SseThinkingPayload {
  step: string
}

export interface SseSqlPayload {
  query: string
}

export interface SseTextPayload {
  content: string
}

export interface SseDataPayload {
  columns: string[]
  rows: (string | number | null)[][]
}

export interface SseDonePayload {
  conversation_id: string
}

export interface SseErrorPayload {
  message: string
}

export class IncompleteStreamError extends Error {
  constructor() {
    super('流式连接在未正常结束前中断，请检查网络或稍后重试')
    this.name = 'IncompleteStreamError'
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms))
}

function isTransientNetworkError(e: unknown): boolean {
  return e instanceof TypeError
}

async function readJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const t = await res.text()
    throw new Error(t || res.statusText)
  }
  return res.json() as Promise<T>
}

export async function getHealth(): Promise<ApiHealthResponse> {
  const res = await fetch(`${API_PREFIX}/health`)
  return readJson(res)
}

export async function listDatabaseTables(): Promise<ApiDatabaseTablesResponse> {
  const res = await fetch(`${API_PREFIX}/database/tables`)
  return readJson(res)
}

export async function getDatabaseTableDetail(name: string): Promise<ApiDatabaseTableDetailResponse> {
  const res = await fetch(`${API_PREFIX}/database/tables/${encodeURIComponent(name)}`)
  return readJson(res)
}

export async function listConversations(): Promise<ApiConversationListItem[]> {
  const res = await fetch(`${API_PREFIX}/conversations`)
  return readJson(res)
}

export async function createConversation(title?: string): Promise<ApiConversationWithMessages> {
  const res = await fetch(`${API_PREFIX}/conversations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: title ?? undefined }),
  })
  return readJson(res)
}

export async function getConversation(id: string): Promise<ApiConversationWithMessages> {
  const res = await fetch(`${API_PREFIX}/conversations/${id}`)
  return readJson(res)
}

export async function patchConversation(id: string, title: string): Promise<ApiConversationWithMessages> {
  const res = await fetch(`${API_PREFIX}/conversations/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  })
  return readJson(res)
}

export async function deleteConversation(id: string): Promise<void> {
  const res = await fetch(`${API_PREFIX}/conversations/${id}`, { method: 'DELETE' })
  if (!res.ok) {
    const t = await res.text()
    throw new Error(t || res.statusText)
  }
}

export type StreamHandler = (event: string, data: unknown) => void

export interface StreamChatOptions {
  signal?: AbortSignal
  /** 首次连接失败（网络、5xx）时的额外重试次数，默认 2 */
  maxInitRetries?: number
}

/** @returns 服务端 `done` 里的 conversation_id（新建会话时与本地一致） */
export async function streamChat(
  conversationId: string | null,
  message: string,
  onEvent: StreamHandler,
  options?: StreamChatOptions,
): Promise<string | null> {
  const maxInit = options?.maxInitRetries ?? 2
  const body: ChatStreamRequestBody = { conversation_id: conversationId, message }

  let res: Response | undefined
  let lastErr: unknown
  for (let attempt = 0; attempt <= maxInit; attempt++) {
    if (options?.signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError')
    }
    try {
      const r = await fetch(`${API_PREFIX}/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify(body),
        signal: options?.signal,
      })
      if (r.ok) {
        res = r
        break
      }
      const t = await r.text()
      if (r.status >= 500 && attempt < maxInit) {
        await sleep(320 * (attempt + 1))
        continue
      }
      throw new Error(t || r.statusText)
    } catch (e) {
      lastErr = e
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      if (attempt < maxInit && isTransientNetworkError(e)) {
        await sleep(320 * (attempt + 1))
        continue
      }
      throw e
    }
  }

  if (!res?.ok) {
    throw lastErr instanceof Error ? lastErr : new Error('流式请求失败')
  }

  let lastConvId: string | null = conversationId
  let sawDone = false
  try {
    for await (const { type, data } of readSseEvents(res, options?.signal)) {
      onEvent(type, data)
      if (type === 'done' && data && typeof data === 'object' && 'conversation_id' in data) {
        sawDone = true
        const cid = (data as SseDonePayload).conversation_id
        if (cid) lastConvId = cid
      }
    }
  } catch (e) {
    if (options?.signal?.aborted) throw e instanceof Error ? e : new Error(String(e))
    if (!sawDone) throw new IncompleteStreamError()
    throw e
  }

  if (!options?.signal?.aborted && !sawDone) {
    throw new IncompleteStreamError()
  }
  return lastConvId
}

/** 将 query_result JSON 字符串解析为表格 */
export function parseQueryResultJson(s: string | null): QueryTable | undefined {
  if (!s) return undefined
  try {
    const o = JSON.parse(s) as { columns?: string[]; rows?: (string | number | null)[][] }
    if (o.columns && Array.isArray(o.rows)) return { columns: o.columns, rows: o.rows }
  } catch {
    /* ignore */
  }
  return undefined
}

export function parseChartConfigJson(s: string | null): ChartConfigPayload | undefined {
  if (!s) return undefined
  try {
    return JSON.parse(s) as ChartConfigPayload
  } catch {
    return undefined
  }
}
