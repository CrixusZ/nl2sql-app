import { create } from 'zustand'

import {
  parseChartConfigJson,
  parseQueryResultJson,
  type ApiMessage,
} from '../services/api'
import type { UiMessage } from '../types'
import { useChartStore } from './chartStore'

const now = () => Date.now()

function mapApiToUi(m: ApiMessage): UiMessage {
  return {
    id: m.id,
    role: m.role as 'user' | 'assistant',
    createdAt: new Date(m.created_at).getTime(),
    content: m.content,
    sql: m.sql_query ?? undefined,
    table: parseQueryResultJson(m.query_result),
    thinking: false,
  }
}

export interface ChatState {
  messagesByConv: Record<string, UiMessage[]>
  getMessages: (conversationId: string | null) => UiMessage[]
  setMessagesForConversation: (conversationId: string, messages: UiMessage[]) => void
  loadMessagesFromApi: (conversationId: string, apiMessages: ApiMessage[]) => void
  appendUserMessage: (conversationId: string, text: string) => string
  appendAssistantStreamStart: (conversationId: string) => string
  patchMessage: (
    conversationId: string,
    messageId: string,
    patch: Partial<UiMessage> & { appendContent?: string },
  ) => void
  seedForNewConversation: (conversationId: string) => void
  clearConversationMessages: (conversationId: string) => void
}

export const useChatStore = create<ChatState>((set, get) => ({
  messagesByConv: {},

  getMessages: (conversationId) => {
    if (!conversationId) return []
    return get().messagesByConv[conversationId] ?? []
  },

  setMessagesForConversation: (conversationId, messages) =>
    set((s) => ({
      messagesByConv: { ...s.messagesByConv, [conversationId]: messages },
    })),

  loadMessagesFromApi: (conversationId, apiMessages) => {
    const mapped = apiMessages.map(mapApiToUi)
    set((s) => ({
      messagesByConv: { ...s.messagesByConv, [conversationId]: mapped },
    }))
    useChartStore.getState().restoreFromApiMessages(apiMessages)
  },

  appendUserMessage: (conversationId, text) => {
    const trimmed = text.trim()
    if (!trimmed) return ''
    const id = `m-${crypto.randomUUID()}`
    const msg: UiMessage = {
      id,
      role: 'user',
      createdAt: now(),
      content: trimmed,
    }
    set((s) => ({
      messagesByConv: {
        ...s.messagesByConv,
        [conversationId]: [...(s.messagesByConv[conversationId] ?? []), msg],
      },
    }))
    return id
  },

  appendAssistantStreamStart: (conversationId) => {
    const id = `m-${crypto.randomUUID()}`
    const msg: UiMessage = {
      id,
      role: 'assistant',
      createdAt: now(),
      thinking: true,
      thinkingStep: '连接大模型…',
      content: '',
    }
    set((s) => ({
      messagesByConv: {
        ...s.messagesByConv,
        [conversationId]: [...(s.messagesByConv[conversationId] ?? []), msg],
      },
    }))
    return id
  },

  patchMessage: (conversationId, messageId, patch) =>
    set((s) => {
      const arr = s.messagesByConv[conversationId] ?? []
      const next = arr.map((m) => {
        if (m.id !== messageId) return m
        const { appendContent, ...rest } = patch
        if (appendContent !== undefined) {
          return {
            ...m,
            ...rest,
            content: (m.content ?? '') + appendContent,
            thinking: false,
          }
        }
        return { ...m, ...rest }
      })
      return { messagesByConv: { ...s.messagesByConv, [conversationId]: next } }
    }),

  seedForNewConversation: (conversationId) =>
    set((s) => {
      if (s.messagesByConv[conversationId]) return s
      return {
        messagesByConv: { ...s.messagesByConv, [conversationId]: [] },
      }
    }),

  clearConversationMessages: (conversationId) =>
    set((s) => {
      const { [conversationId]: _, ...rest } = s.messagesByConv
      return { messagesByConv: rest }
    }),
}))

export { mapApiToUi, parseQueryResultJson, parseChartConfigJson }
