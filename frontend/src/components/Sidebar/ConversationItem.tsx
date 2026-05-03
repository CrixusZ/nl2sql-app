import {
  EllipsisVerticalIcon,
  PencilSquareIcon,
  TrashIcon,
} from '@heroicons/react/24/outline'
import clsx from 'clsx'
import { useCallback, useState } from 'react'

import type { Conversation } from '../../types'
import { getConversation } from '../../services/api'
import { useConversationStore } from '../../stores/conversationStore'
import { useChatStore } from '../../stores/chatStore'
import { showToast } from '../../stores/toastStore'

function formatTime(ts: number) {
  const d = new Date(ts)
  const now = Date.now()
  const diff = now - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (d.toDateString() === new Date().toDateString()) {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function ConversationItem({ conversation }: { conversation: Conversation }) {
  const activeId = useConversationStore((s) => s.activeId)
  const setActiveId = useConversationStore((s) => s.setActiveId)
  const deleteConversation = useConversationStore((s) => s.deleteConversation)
  const renameConversation = useConversationStore((s) => s.renameConversation)
  const touchConversation = useConversationStore((s) => s.touchConversation)
  const messagesByConv = useChatStore((s) => s.messagesByConv)

  const active = conversation.id === activeId
  const [menuOpen, setMenuOpen] = useState(false)

  const onRename = useCallback(() => {
    const next = window.prompt('重命名会话', conversation.title)
    if (next == null) return
    void renameConversation(conversation.id, next).catch((e) => {
      showToast(e instanceof Error ? e.message : '重命名失败', 'error')
    })
    setMenuOpen(false)
  }, [conversation.id, conversation.title, renameConversation])

  const onDelete = useCallback(() => {
    if (!window.confirm('删除此会话？')) return
    void deleteConversation(conversation.id).catch((e) => {
      showToast(e instanceof Error ? e.message : '删除失败', 'error')
    })
    setMenuOpen(false)
  }, [conversation.id, deleteConversation])

  return (
    <li>
      <div
        className={clsx(
          'group relative flex items-start gap-1 px-2 py-2 transition',
          active ? 'bg-violet-500/15' : 'hover:bg-slate-800/50',
        )}
      >
        <button
          type="button"
          onClick={() => {
            setActiveId(conversation.id)
            touchConversation(conversation.id)
            void getConversation(conversation.id)
              .then((full) => {
                useChatStore.getState().loadMessagesFromApi(conversation.id, full.messages)
              })
              .catch((e) => {
                showToast(e instanceof Error ? e.message : '加载会话失败', 'error')
              })
          }}
          className="min-w-0 flex-1 rounded-md px-1.5 py-1 text-left"
        >
          <p
            className={clsx(
              'truncate text-sm font-medium',
              active ? 'text-violet-200' : 'text-slate-200',
            )}
          >
            {conversation.title}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {formatTime(conversation.updatedAt)}
            {messagesByConv[conversation.id]
              ? ` · ${messagesByConv[conversation.id]!.length} 条`
              : ''}
          </p>
        </button>
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="rounded p-1 text-slate-500 opacity-0 transition hover:bg-slate-800 hover:text-slate-300 group-hover:opacity-100 data-[open=true]:opacity-100"
            data-open={menuOpen}
            aria-label="更多"
          >
            <EllipsisVerticalIcon className="h-5 w-5" />
          </button>
          {menuOpen && (
            <>
              <button
                type="button"
                className="fixed inset-0 z-10 cursor-default"
                aria-label="关闭菜单"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-full z-20 mt-1 w-36 rounded-lg border border-slate-700 bg-slate-900 py-1 shadow-xl">
                <button
                  type="button"
                  onClick={onRename}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800"
                >
                  <PencilSquareIcon className="h-4 w-4" />
                  重命名
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-rose-300 hover:bg-slate-800"
                >
                  <TrashIcon className="h-4 w-4" />
                  删除
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </li>
  )
}
