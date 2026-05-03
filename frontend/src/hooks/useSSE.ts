/**
 * SSE 解析（供 streamChat 与测试使用）。非 React hook，文件名与规划一致。
 */

export function parseSseBlock(block: string): { type: string; data: unknown } | null {
  let event = 'message'
  const dataLines: string[] = []
  for (const line of block.split(/\r?\n/)) {
    if (line.startsWith('event:')) event = line.slice(6).trim()
    else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
  }
  if (dataLines.length === 0) return null
  const raw = dataLines.join('\n')
  try {
    return { type: event, data: JSON.parse(raw) }
  } catch {
    return { type: event, data: raw }
  }
}

export async function* readSseEvents(
  response: Response,
  signal?: AbortSignal,
): AsyncGenerator<{ type: string; data: unknown }> {
  if (!response.body) return
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      if (signal?.aborted) {
        await reader.cancel()
        return
      }
      const { done, value } = await reader.read()
      if (done) {
        if (buffer.trim()) {
          const ev = parseSseBlock(buffer)
          if (ev) yield ev
        }
        break
      }
      buffer += decoder.decode(value, { stream: true })
      let sep: number
      while ((sep = buffer.indexOf('\n\n')) !== -1) {
        const block = buffer.slice(0, sep)
        buffer = buffer.slice(sep + 2)
        const ev = parseSseBlock(block)
        if (ev) yield ev
      }
    }
  } finally {
    reader.releaseLock()
  }
}
