import { ChatInput } from './ChatInput'
import { MessageList } from './MessageList'

export function ChatContainer({ compactHeader = false }: { compactHeader?: boolean }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {!compactHeader ? (
        <header className="shrink-0 border-b border-slate-800/80 px-4 py-3">
          <h1 className="text-base font-semibold tracking-tight text-slate-100">
            NL2SQL · 智能数据分析助理
          </h1>
          <p className="text-xs text-slate-500">
            前后端联调 · Vite 代理 /api → 后端 SSE（需配置豆包 Key）
          </p>
        </header>
      ) : null}
      <MessageList />
      <ChatInput />
    </div>
  )
}
