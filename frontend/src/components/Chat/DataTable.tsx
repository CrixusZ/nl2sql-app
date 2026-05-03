import clsx from 'clsx'

import type { QueryTable } from '../../types'

export function DataTable({
  table,
  className,
}: {
  table: QueryTable
  className?: string
}) {
  return (
    <div className={clsx('overflow-x-auto rounded-lg border border-slate-700/80', className)}>
      <table className="w-full min-w-[240px] border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-slate-700/80 bg-slate-800/60">
            {table.columns.map((c) => (
              <th key={c} className="whitespace-nowrap px-2 py-2 font-medium text-slate-300">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={ri} className="border-b border-slate-800/80 last:border-0">
              {row.map((cell, ci) => (
                <td key={ci} className="px-2 py-1.5 text-slate-200">
                  {cell === null || cell === undefined ? '—' : String(cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
