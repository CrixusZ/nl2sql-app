import { MagnifyingGlassIcon } from '@heroicons/react/24/outline'

import { NewChatButton } from './NewChatButton'
import { ConversationList } from './ConversationList'
import { useConversationStore } from '../../stores/conversationStore'

export function Sidebar() {
  const searchQuery = useConversationStore((s) => s.searchQuery)
  const setSearchQuery = useConversationStore((s) => s.setSearchQuery)

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
      <NewChatButton />
      <div className="relative">
        <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="搜索会话…"
          className="w-full rounded-lg border border-slate-700/80 bg-slate-950/80 py-2 pl-8 pr-3 text-sm text-slate-200 placeholder:text-slate-500 outline-none focus:border-violet-500/60"
        />
      </div>
      <ConversationList />
    </div>
  )
}
