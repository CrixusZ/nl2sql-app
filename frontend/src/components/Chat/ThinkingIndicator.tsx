export function ThinkingIndicator() {
  return (
    <div className="flex items-center gap-2 py-1 text-slate-400">
      <span className="flex gap-1">
        <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.2s]" />
        <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:-0.1s]" />
        <span className="inline-block h-2 w-2 animate-bounce rounded-full bg-violet-400" />
      </span>
      <span className="text-xs">思考中…</span>
    </div>
  )
}
