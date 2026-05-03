import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useRef } from 'react'

import type { UiMessage } from '../../types'
import { useChatStore } from '../../stores/chatStore'
import { useConversationStore } from '../../stores/conversationStore'
import { MessageBubble } from './MessageBubble'

/** 稳定空数组，避免 selector 每次返回新 [] 导致多余渲染 */
const NO_MESSAGES: UiMessage[] = []

const VIRTUAL_THRESHOLD = 36

export function MessageList() {
  const activeId = useConversationStore((s) => s.activeId)
  const messages = useChatStore((s) =>
    activeId ? (s.messagesByConv[activeId] ?? NO_MESSAGES) : NO_MESSAGES,
  )
  const parentRef = useRef<HTMLDivElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)

  const useVirtual = messages.length > VIRTUAL_THRESHOLD

  useEffect(() => {
    if (!useVirtual) bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, activeId, useVirtual])

  const virtualizer = useVirtualizer({
    count: useVirtual ? messages.length : 0,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 96,
    overscan: 6,
  })

  const vRef = useRef(virtualizer)
  vRef.current = virtualizer

  useEffect(() => {
    if (!useVirtual || !messages.length) return
    vRef.current.scrollToIndex(messages.length - 1, { align: 'end', behavior: 'smooth' })
  }, [messages.length, useVirtual])

  if (!activeId) {
    return (
      <div className="flex flex-1 items-center justify-center px-4 text-center text-sm text-slate-500">
        选择左侧会话开始；窄屏下点击左上角图标打开会话列表
      </div>
    )
  }

  if (!useVirtual) {
    return (
      <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        <div className="mx-auto flex max-w-3xl flex-col gap-3">
          {messages.length === 0 ? (
            <p className="text-center text-sm text-slate-500">
              暂无消息，在下方输入问题开始对话
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="msg-enter">
                <MessageBubble message={m} />
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>
      </div>
    )
  }

  const items = virtualizer.getVirtualItems()

  return (
    <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
      <div
        className="mx-auto max-w-3xl"
        style={{ height: `${virtualizer.getTotalSize()}px`, position: 'relative' }}
      >
        {items.map((vi) => {
          const m = messages[vi.index]!
          return (
            <div
              key={m.id}
              ref={virtualizer.measureElement}
              data-index={vi.index}
              className="msg-enter absolute left-0 top-0 w-full pb-3"
              style={{ transform: `translateY(${vi.start}px)` }}
            >
              <MessageBubble message={m} />
            </div>
          )
        })}
      </div>
    </div>
  )
}
