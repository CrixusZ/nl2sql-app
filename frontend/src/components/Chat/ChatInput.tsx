import { PaperAirplaneIcon } from '@heroicons/react/24/solid'
import { useRef, useState } from 'react'

import { useChat } from '../../hooks/useChat'
import { useConversationStore } from '../../stores/conversationStore'

const SEND_DEBOUNCE_MS = 420

export function ChatInput() {
  const activeId = useConversationStore((s) => s.activeId)
  const { sendMessage, busy } = useChat()

  const [text, setText] = useState('')
  const lastSendAt = useRef(0)

  const send = async () => {
    if (!activeId || !text.trim() || busy) return
    const now = Date.now()
    if (now - lastSendAt.current < SEND_DEBOUNCE_MS) return
    lastSendAt.current = now
    const q = text.trim()
    setText('')
    await sendMessage(q)
  }

  return (
    <div className="shrink-0 border-t border-slate-800/80 bg-slate-900/30 p-4">
      <div className="mx-auto flex max-w-3xl gap-2">
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
          rows={2}
          placeholder={
            activeId
              ? '输入问题…（Enter 发送，Shift+Enter 换行；Ctrl+N 新建对话）'
              : '请先选择或新建会话（Ctrl+N）'
          }
          disabled={!activeId || busy}
          className="min-h-[44px] flex-1 resize-y rounded-xl border border-slate-700/80 bg-slate-950/80 px-3 py-2 text-sm text-slate-200 placeholder:text-slate-600 outline-none focus:border-violet-500/50 disabled:opacity-50"
        />
        <button
          type="button"
          onClick={() => void send()}
          disabled={!activeId || !text.trim() || busy}
          className="flex h-11 w-11 shrink-0 items-center justify-center self-end rounded-xl bg-violet-600 text-white shadow hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
          title="发送"
        >
          <PaperAirplaneIcon className="h-5 w-5 -rotate-45 translate-x-0.5" />
        </button>
      </div>
    </div>
  )
}
