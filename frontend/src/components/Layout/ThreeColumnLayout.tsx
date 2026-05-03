import { Bars3Icon, ChartPieIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { useState } from 'react'

import { useIsNarrowScreen } from '../../hooks/useIsNarrowScreen'
import { Sidebar } from '../Sidebar/Sidebar'
import { ChatContainer } from '../Chat/ChatContainer'
import { ChartPanel } from '../Visualization/ChartPanel'

export function ThreeColumnLayout() {
  const narrow = useIsNarrowScreen()
  const [leftOpen, setLeftOpen] = useState(true)
  const [rightOpen, setRightOpen] = useState(true)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [mobileVizOpen, setMobileVizOpen] = useState(false)

  return (
    <div className="flex h-svh w-full overflow-hidden bg-slate-950 text-slate-200 dark:bg-slate-950">
      {!narrow ? (
        <aside
          className={
            'panel-resize flex shrink-0 flex-col border-r border-slate-800/80 bg-slate-900/50 ' +
            (leftOpen ? 'w-[280px]' : 'w-12')
          }
        >
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-800/80 px-3 text-left text-sm text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
            title={leftOpen ? '收起会话栏' : '展开会话栏'}
          >
            <Bars3Icon className="h-5 w-5 shrink-0" />
            {leftOpen && <span className="truncate">会话</span>}
          </button>
          {leftOpen && <Sidebar />}
        </aside>
      ) : null}

      <main className="flex min-h-0 min-w-0 flex-1 flex-col bg-slate-950">
        {narrow ? (
          <div className="flex h-11 shrink-0 items-center gap-2 border-b border-slate-800/80 bg-slate-950 px-2">
            <button
              type="button"
              onClick={() => {
                setMobileVizOpen(false)
                setMobileNavOpen(true)
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/80 hover:text-slate-200"
              title="会话列表"
              aria-label="打开会话列表"
            >
              <Bars3Icon className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <p className="truncate text-xs font-medium text-slate-200">NL2SQL</p>
              <p className="truncate text-[10px] text-slate-500">数据分析助理</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false)
                setMobileVizOpen(true)
              }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800/80 hover:text-slate-200"
              title="可视化"
              aria-label="打开图表"
            >
              <ChartPieIcon className="h-5 w-5" />
            </button>
          </div>
        ) : null}
        <ChatContainer compactHeader={narrow} />
      </main>

      {!narrow ? (
        <aside
          className={
            'panel-resize flex shrink-0 flex-col border-l border-slate-800/80 bg-slate-900/40 ' +
            (rightOpen ? 'w-[420px]' : 'w-12')
          }
        >
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            className="flex h-11 shrink-0 items-center justify-end gap-2 border-b border-slate-800/80 px-3 text-right text-sm text-slate-400 hover:bg-slate-800/40 hover:text-slate-200"
            title={rightOpen ? '收起图表栏' : '展开图表栏'}
          >
            {rightOpen && <span className="truncate">可视化</span>}
            <Bars3Icon className="h-5 w-5 shrink-0 rotate-180" />
          </button>
          {rightOpen && <ChartPanel />}
        </aside>
      ) : null}

      {narrow && mobileNavOpen ? (
        <>
          <button
            type="button"
            className="drawer-backdrop fixed inset-0 z-40 cursor-default bg-black/50"
            aria-label="关闭会话抽屉"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="fixed bottom-0 left-0 top-0 z-50 flex w-[min(288px,88vw)] flex-col border-r border-slate-800/80 bg-slate-900 shadow-xl">
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-800/80 px-3">
              <span className="text-sm font-medium text-slate-200">会话</span>
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                onClick={() => setMobileNavOpen(false)}
                aria-label="关闭"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <Sidebar />
          </aside>
        </>
      ) : null}

      {narrow && mobileVizOpen ? (
        <>
          <button
            type="button"
            className="drawer-backdrop fixed inset-0 z-40 cursor-default bg-black/50"
            aria-label="关闭图表抽屉"
            onClick={() => setMobileVizOpen(false)}
          />
          <aside className="fixed bottom-0 right-0 top-0 z-50 flex w-[min(420px,92vw)] flex-col border-l border-slate-800/80 bg-slate-900 shadow-xl">
            <div className="flex h-11 shrink-0 items-center justify-between border-b border-slate-800/80 px-3">
              <span className="text-sm font-medium text-slate-200">可视化</span>
              <button
                type="button"
                className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-slate-200"
                onClick={() => setMobileVizOpen(false)}
                aria-label="关闭"
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>
            <ChartPanel />
          </aside>
        </>
      ) : null}
    </div>
  )
}
