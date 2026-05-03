import { useEffect } from 'react'

import { ThreeColumnLayout } from './components/Layout/ThreeColumnLayout'
import { ErrorBoundary } from './components/System/ErrorBoundary'
import { Toaster } from './components/System/Toaster'
import { useConversationStore } from './stores/conversationStore'
import { showToast } from './stores/toastStore'

export default function App() {
  const bootstrapFromApi = useConversationStore((s) => s.bootstrapFromApi)
  const bootstrapped = useConversationStore((s) => s.bootstrapped)
  const bootstrapError = useConversationStore((s) => s.bootstrapError)

  useEffect(() => {
    void bootstrapFromApi()
  }, [bootstrapFromApi])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      if (e.key.toLowerCase() !== 'n') return
      const t = e.target as HTMLElement | null
      if (
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)
      ) {
        return
      }
      e.preventDefault()
      void useConversationStore
        .getState()
        .createConversation()
        .then(() => showToast('已创建新对话', 'success', 2600))
        .catch((err) =>
          showToast(err instanceof Error ? err.message : '新建会话失败', 'error'),
        )
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <ErrorBoundary>
      <>
        {bootstrapped && bootstrapError ? (
          <div className="border-b border-amber-500/40 bg-amber-950/90 px-4 py-2 text-center text-xs text-amber-200">
            无法连接后端会话接口：{bootstrapError}。请确认后端已启动（默认 http://localhost:8000）。
          </div>
        ) : null}
        <ThreeColumnLayout />
        <Toaster />
      </>
    </ErrorBoundary>
  )
}
