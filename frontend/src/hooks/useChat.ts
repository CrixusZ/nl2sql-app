import { useCallback, useEffect, useRef, useState } from 'react'

import type { ChartConfigPayload } from '../types'
import {
  IncompleteStreamError,
  streamChat,
  type SseDataPayload,
  type SseErrorPayload,
  type SseSqlPayload,
  type SseTextPayload,
  type SseThinkingPayload,
} from '../services/api'
import { useChartStore } from '../stores/chartStore'
import { useChatStore } from '../stores/chatStore'
import { useConversationStore } from '../stores/conversationStore'
import { showToast } from '../stores/toastStore'

export function useChat() {
  const activeId = useConversationStore((s) => s.activeId)
  const touchConversation = useConversationStore((s) => s.touchConversation)
  const refreshConversationMeta = useConversationStore((s) => s.refreshConversationMeta)
  const appendUserMessage = useChatStore((s) => s.appendUserMessage)
  const appendAssistantStreamStart = useChatStore((s) => s.appendAssistantStreamStart)

  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)
  const inFlightRef = useRef(false)

  const isAbort = (e: unknown) =>
    (e instanceof DOMException && e.name === 'AbortError') ||
    (e instanceof Error && e.name === 'AbortError')

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
      abortRef.current = null
    }
  }, [activeId])

  const sendMessage = useCallback(
    async (rawText: string) => {
      if (!activeId || !rawText.trim()) return
      if (inFlightRef.current) return
      const q = rawText.trim()
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac

      appendUserMessage(activeId, q)
      const assistantId = appendAssistantStreamStart(activeId)
      touchConversation(activeId)

      inFlightRef.current = true
      setBusy(true)
      try {
        await streamChat(
          activeId,
          q,
          (ev, data) => {
            const chat = useChatStore.getState()
            if (ev === 'thinking' && data && typeof data === 'object' && 'step' in data) {
              chat.patchMessage(activeId, assistantId, {
                thinkingStep: String((data as SseThinkingPayload).step),
              })
            }
            if (ev === 'sql' && data && typeof data === 'object' && 'query' in data) {
              chat.patchMessage(activeId, assistantId, {
                sql: String((data as SseSqlPayload).query),
              })
            }
            if (ev === 'text' && data && typeof data === 'object' && 'content' in data) {
              chat.patchMessage(activeId, assistantId, {
                appendContent: String((data as SseTextPayload).content),
              })
            }
            if (
              ev === 'data' &&
              data &&
              typeof data === 'object' &&
              'columns' in data &&
              'rows' in data
            ) {
              const d = data as SseDataPayload
              chat.patchMessage(activeId, assistantId, {
                table: { columns: d.columns, rows: d.rows },
              })
            }
            if (ev === 'chart' && data && typeof data === 'object' && 'option' in data) {
              const payload = data as ChartConfigPayload
              useChartStore.getState().setOption(payload.option, payload.chart_type)
            }
            if (ev === 'error' && data && typeof data === 'object' && 'message' in data) {
              chat.patchMessage(activeId, assistantId, {
                thinking: false,
                content: `**错误**：${String((data as SseErrorPayload).message)}`,
              })
            }
          },
          { signal: ac.signal },
        )
        if (ac.signal.aborted) return
        useChatStore.getState().patchMessage(activeId, assistantId, { thinking: false })
        try {
          await refreshConversationMeta(activeId)
        } catch {
          /* 标题同步失败不影响主流程 */
        }
      } catch (e) {
        if (isAbort(e)) return
        const msg = e instanceof Error ? e.message : String(e)
        if (e instanceof IncompleteStreamError) {
          showToast(msg, 'error')
        } else {
          showToast(`请求失败：${msg}`, 'error')
        }
        useChatStore.getState().patchMessage(activeId, assistantId, {
          thinking: false,
          content: `**请求失败**：${msg}`,
        })
      } finally {
        inFlightRef.current = false
        if (abortRef.current === ac) abortRef.current = null
        setBusy(false)
      }
    },
    [
      activeId,
      appendAssistantStreamStart,
      appendUserMessage,
      refreshConversationMeta,
      touchConversation,
    ],
  )

  return { sendMessage, busy }
}
