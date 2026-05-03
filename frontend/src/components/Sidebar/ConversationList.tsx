import { useConversationStore, useFilteredConversations } from '../../stores/conversationStore'
import { ConversationItem } from './ConversationItem'

export function ConversationList() {
  const rows = useFilteredConversations()
  const all = useConversationStore((s) => s.conversations)
  const search = useConversationStore((s) => s.searchQuery.trim())
  const bootstrapped = useConversationStore((s) => s.bootstrapped)

  const emptyAll = bootstrapped && all.length === 0
  const emptyFilter = !emptyAll && rows.length === 0 && search.length > 0

  return (
    <div className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-slate-800/60 bg-slate-950/30">
      {emptyAll ? (
        <div className="p-4 text-center text-sm text-slate-500">
          <p>还没有会话</p>
          <p className="mt-2 text-xs text-slate-600">点击「新建对话」开始，或确认后端已在运行</p>
        </div>
      ) : emptyFilter ? (
        <p className="p-4 text-center text-sm text-slate-500">没有匹配的会话，换个关键词试试</p>
      ) : (
        <ul className="divide-y divide-slate-800/50">
          {rows.map((c) => (
            <ConversationItem key={c.id} conversation={c} />
          ))}
        </ul>
      )}
    </div>
  )
}
