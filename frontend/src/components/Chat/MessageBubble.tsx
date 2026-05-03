import clsx from 'clsx'
import ReactMarkdown from 'react-markdown'

import type { UiMessage } from '../../types'
import { DataTable } from './DataTable'
import { SQLCodeBlock } from './SQLCodeBlock'
import { ThinkingIndicator } from './ThinkingIndicator'

export function MessageBubble({ message }: { message: UiMessage }) {
  const isUser = message.role === 'user'

  return (
    <div
      className={clsx('flex', isUser ? 'justify-end' : 'justify-start')}
    >
      <div
        className={clsx(
          'max-w-[min(100%,42rem)] rounded-2xl px-3 py-2 text-sm shadow-sm',
          isUser
            ? 'bg-violet-600 text-white'
            : 'border border-slate-700/80 bg-slate-900/80 text-slate-200',
        )}
      >
        {message.thinking ? (
          <>
            <ThinkingIndicator />
            {message.thinkingStep ? (
              <p className="mt-2 max-w-md text-xs text-slate-500">{message.thinkingStep}</p>
            ) : null}
          </>
        ) : (
          <>
            {message.content && (
              <div
                className={clsx(
                  'text-sm leading-relaxed [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold',
                  isUser ? 'text-white [&_*]:text-white' : 'text-slate-200',
                )}
              >
                <ReactMarkdown>{message.content}</ReactMarkdown>
              </div>
            )}
            {message.sql && (
              <SQLCodeBlock sql={message.sql} className={message.content ? 'mt-3' : ''} />
            )}
            {message.table && (
              <DataTable table={message.table} className="mt-3" />
            )}
          </>
        )}
      </div>
    </div>
  )
}
