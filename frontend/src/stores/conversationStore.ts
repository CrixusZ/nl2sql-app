import { create } from 'zustand'

import type { ApiConversationListItem } from '../services/api'
import * as api from '../services/api'
import type { Conversation } from '../types'
import { useChatStore } from './chatStore'

const now = () => Date.now()

function sortConversations(list: Conversation[]) {
  return [...list].sort((a, b) => b.updatedAt - a.updatedAt)
}

function mapListItem(x: ApiConversationListItem): Conversation {
  return {
    id: x.id,
    title: x.title,
    updatedAt: new Date(x.updated_at).getTime(),
  }
}

export interface ConversationState {
  conversations: Conversation[]
  activeId: string | null
  searchQuery: string
  bootstrapped: boolean
  bootstrapError: string | null
  setSearchQuery: (q: string) => void
  setActiveId: (id: string | null) => void
  /** 初次打开从后端拉会话列表并加载首条消息 */
  bootstrapFromApi: () => Promise<void>
  createConversation: () => Promise<string>
  deleteConversation: (id: string) => Promise<void>
  renameConversation: (id: string, title: string) => Promise<void>
  touchConversation: (id: string) => void
  upsertConversationListItem: (c: Conversation) => void
  /** 流式结束后或需同步服务端自动标题时拉取元数据 */
  refreshConversationMeta: (id: string) => Promise<void>
}

export const useConversationStore = create<ConversationState>((set, get) => ({
  conversations: [],
  activeId: null,
  searchQuery: '',
  bootstrapped: false,
  bootstrapError: null,

  setSearchQuery: (searchQuery) => set({ searchQuery }),

  setActiveId: (activeId) => set({ activeId }),

  bootstrapFromApi: async () => {
    try {
      const rows = await api.listConversations()
      const list = rows.map(mapListItem)
      const sorted = sortConversations(list)
      const first = sorted[0]?.id ?? null
      set({ conversations: sorted, activeId: first, bootstrapped: true, bootstrapError: null })
      if (first) {
        const full = await api.getConversation(first)
        useChatStore.getState().loadMessagesFromApi(first, full.messages)
      }
    } catch (e) {
      set({
        bootstrapped: true,
        bootstrapError: e instanceof Error ? e.message : '加载会话失败',
      })
    }
  },

  createConversation: async () => {
    const data = await api.createConversation('新对话')
    const c = mapListItem({
      id: data.id,
      title: data.title,
      updated_at: data.updated_at,
    })
    set((s) => ({
      conversations: sortConversations([c, ...s.conversations]),
      activeId: data.id,
    }))
    useChatStore.getState().loadMessagesFromApi(data.id, data.messages)
    return data.id
  },

  deleteConversation: async (id) => {
    await api.deleteConversation(id)
    const { conversations, activeId } = get()
    const next = conversations.filter((c) => c.id !== id)
    let nextActive = activeId
    if (activeId === id) nextActive = next[0]?.id ?? null
    set({ conversations: next, activeId: nextActive })
    useChatStore.getState().clearConversationMessages(id)
    if (nextActive) {
      const full = await api.getConversation(nextActive)
      useChatStore.getState().loadMessagesFromApi(nextActive, full.messages)
    }
  },

  renameConversation: async (id, title) => {
    const trimmed = title.trim()
    if (!trimmed) return
    await api.patchConversation(id, trimmed)
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, title: trimmed, updatedAt: now() } : c,
      ),
    }))
  },

  touchConversation: (id) => {
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, updatedAt: now() } : c,
      ),
    }))
  },

  upsertConversationListItem: (c) => {
    set((s) => {
      const rest = s.conversations.filter((x) => x.id !== c.id)
      return { conversations: sortConversations([c, ...rest]) }
    })
  },

  refreshConversationMeta: async (id) => {
    const full = await api.getConversation(id)
    set((s) => ({
      conversations: sortConversations(
        s.conversations.map((c) =>
          c.id === id
            ? {
                ...c,
                title: full.title,
                updatedAt: new Date(full.updated_at).getTime(),
              }
            : c,
        ),
      ),
    }))
  },
}))

export function useFilteredConversations() {
  const list = useConversationStore((s) => s.conversations)
  const q = useConversationStore((s) => s.searchQuery.trim().toLowerCase())
  if (!q) return list
  return list.filter((c) => c.title.toLowerCase().includes(q))
}
