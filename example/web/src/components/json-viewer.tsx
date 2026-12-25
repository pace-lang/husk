import { Fragment, useMemo } from "react"

function highlightJsonLine(line: string, lineIndex: number) {
  const nodes: React.ReactNode[] = []
  const tokenRegex =
    /("(?:\\.|[^"\\])*")(\s*:)?|(\btrue\b|\bfalse\b|\bnull\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

  let lastIndex = 0
  let match: RegExpExecArray | null = null
  let tokenIdx = 0

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        <span key={`${lineIndex}-t-${tokenIdx++}`} className="text-[#8f8c86]">
          {line.slice(lastIndex, match.index)}
        </span>,
      )
    }

    const [full, str, colon, boolNull, num] = match
    if (str !== undefined) {
      if (colon !== undefined) {
        nodes.push(
          <span key={`${lineIndex}-k-${tokenIdx++}`} className="text-[#79b8ff]">
            {str}
          </span>,
        )
        nodes.push(
          <span key={`${lineIndex}-c-${tokenIdx++}`} className="text-[#8f8c86]">
            {colon}
          </span>,
        )
      } else {
        nodes.push(
          <span key={`${lineIndex}-s-${tokenIdx++}`} className="text-[#d9a773]">
            {str}
          </span>,
        )
      }
    } else if (boolNull !== undefined) {
      nodes.push(
        <span key={`${lineIndex}-b-${tokenIdx++}`} className="text-[#e87979]">
          {boolNull}
        </span>,
      )
    } else if (num !== undefined) {
      nodes.push(
        <span key={`${lineIndex}-n-${tokenIdx++}`} className="text-[#b5e48c]">
          {num}
        </span>,
      )
    } else {
      nodes.push(<Fragment key={`${lineIndex}-f-${tokenIdx++}`}>{full}</Fragment>)
    }

    lastIndex = match.index + full.length
  }

  if (lastIndex < line.length) {
    nodes.push(
      <span key={`${lineIndex}-e-${tokenIdx}`} className="text-[#8f8c86]">
        {line.slice(lastIndex)}
      </span>,
    )
  }

  return nodes
}

const MAX_HIGHLIGHT_CHARS = 200_000

export function CodeViewer({
  content,
  highlightJson = true,
  className = "",
}: {
  content: string
  highlightJson?: boolean
  className?: string
}) {
  const isLarge = content.length > MAX_HIGHLIGHT_CHARS
  const lines = useMemo(
    () => (isLarge ? [] : content.split("\n")),
    [content, isLarge],
  )
  const gutterWidth = Math.max(2, String(lines.length).length)

  if (isLarge) {
    return (
      <div
        className={`overflow-auto font-mono text-[12.5px] leading-[1.6] ${className}`}
      >
        <div className="border-b border-border/60 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-300">
          Response exceeds 200 KB; showing plain text without syntax highlighting.
        </div>
        <pre className="p-3 whitespace-pre text-[#e6e4e0]">{content}</pre>
      </div>
    )
  }

  return (
    <div
      className={`overflow-auto font-mono text-[12.5px] leading-[1.6] ${className}`}
    >
      <table className="w-full border-collapse">
        <tbody>
          {lines.map((line, i) => (
            <tr key={i} className="hover:bg-white/[0.025]">
              <td
                className="sticky left-0 select-none bg-[#1c1c1c] pr-4 pl-3 text-right align-top text-[11px] text-[#5e5b55]"
                style={{ width: `${gutterWidth + 2}ch` }}
              >
                {i + 1}
              </td>
              <td className="pr-4 whitespace-pre text-[#e6e4e0]">
                {highlightJson ? highlightJsonLine(line, i) : line || " "}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
