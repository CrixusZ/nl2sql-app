import hljs from 'highlight.js/lib/core'
import sql from 'highlight.js/lib/languages/sql'
import { ClipboardDocumentIcon, CheckIcon } from '@heroicons/react/24/outline'
import clsx from 'clsx'
import { useCallback, useState } from 'react'

import { showToast } from '../../stores/toastStore'

import 'highlight.js/styles/github-dark.css'

hljs.registerLanguage('sql', sql)

export function SQLCodeBlock({ sql: code, className }: { sql: string; className?: string }) {
  const html = hljs.highlight(code, { language: 'sql' }).value
  const [copied, setCopied] = useState(false)

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
      showToast('SQL 已复制', 'success', 2200)
    } catch {
      showToast('复制失败，请手动选择文本', 'error')
    }
  }, [code])

  return (
    <div className={clsx('overflow-hidden rounded-lg border border-slate-700/80', className)}>
      <div className="flex items-center justify-between gap-2 bg-slate-800/80 px-2 py-1">
        <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">SQL</p>
        <button
          type="button"
          onClick={() => void onCopy()}
          className="flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium text-slate-400 hover:bg-slate-700/80 hover:text-slate-200"
          title="复制 SQL"
        >
          {copied ? (
            <>
              <CheckIcon className="h-3.5 w-3.5 text-emerald-400" />
              已复制
            </>
          ) : (
            <>
              <ClipboardDocumentIcon className="h-3.5 w-3.5" />
              复制
            </>
          )}
        </button>
      </div>
      <pre className="m-0 max-h-64 overflow-auto bg-slate-950/90 p-3 text-xs leading-relaxed">
        <code dangerouslySetInnerHTML={{ __html: html }} />
      </pre>
    </div>
  )
}
