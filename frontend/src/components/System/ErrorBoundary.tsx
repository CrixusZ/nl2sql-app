import { Component, type ErrorInfo, type ReactNode } from 'react'

import { showToast } from '../../stores/toastStore'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  message: string | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: null }

  static getDerivedStateFromError(e: Error): State {
    return { hasError: true, message: e.message || '未知错误' }
  }

  componentDidCatch(e: Error, info: ErrorInfo) {
    console.error('ErrorBoundary', e, info.componentStack)
    showToast(`界面出错：${e.message}`, 'error', 8000)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-slate-950 px-6 text-center text-slate-200">
          <p className="text-lg font-medium">出了一点问题</p>
          <p className="max-w-md text-sm text-slate-400">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
          >
            刷新页面
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
