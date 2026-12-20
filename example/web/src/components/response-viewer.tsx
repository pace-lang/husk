import { Check, Copy, Loader2, Send } from "lucide-react"
import { useMemo, useState } from "react"

import { CodeViewer } from "@/components/json-viewer"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { HttpSendResponse } from "@/lib/husk"

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function tryFormatJson(raw: string): { formatted: string; isJson: boolean } {
  const trimmed = raw.trim()
  if (!trimmed) return { formatted: "", isJson: false }
  try {
    return { formatted: JSON.stringify(JSON.parse(trimmed), null, 2), isJson: true }
  } catch {
    return { formatted: raw, isJson: false }
  }
}

function statusTextClass(status: number): string {
  if (status >= 200 && status < 300) return "text-emerald-400"
  if (status >= 300 && status < 400) return "text-sky-400"
  if (status >= 400 && status < 500) return "text-amber-400"
  return "text-rose-400"
}

export function ResponseViewer({
  response,
  isSending,
  copied,
  onCopy,
}: {
  response: HttpSendResponse | null
  isSending: boolean
  copied: boolean
  onCopy: () => void
}) {
  const [tab, setTab] = useState<"response" | "headers">("response")
  const [pretty, setPretty] = useState(true)

  const headerEntries = useMemo(() => {
    if (!response?.headers) return []
    return Object.entries(response.headers)
  }, [response])

  const bodyInfo = useMemo(() => {
    if (!response?.body) return { formatted: "", isJson: false }
    return tryFormatJson(response.body)
  }, [response?.body])

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      {/* Response Toolbar */}
      <div className="flex h-10 shrink-0 items-center justify-between gap-2 border-b px-3">
        <div className="flex h-full items-center gap-4">
          <button
            type="button"
            onClick={() => setTab("response")}
            className={`relative flex h-full items-center text-xs font-medium transition-colors ${
              tab === "response"
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Response
            {tab === "response" && (
              <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-primary" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setTab("headers")}
            className={`relative flex h-full items-center gap-1.5 text-xs font-medium transition-colors ${
              tab === "headers"
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Headers
            {headerEntries.length > 0 && (
              <span className="text-[10px] text-muted-foreground tabular-nums">
                {headerEntries.length}
              </span>
            )}
            {tab === "headers" && (
              <span className="absolute right-0 bottom-0 left-0 h-[2px] rounded-full bg-primary" />
            )}
          </button>
        </div>

        <div className="flex items-center gap-2.5 text-xs">
          {response && (
            <>
              {bodyInfo.isJson && (
                <button
                  type="button"
                  onClick={() => setPretty((v) => !v)}
                  className="rounded border border-border bg-secondary/70 px-2 py-0.5 font-mono text-[11px] text-foreground transition-colors hover:bg-secondary"
                >
                  {pretty ? "{ } JSON" : "Raw"}
                </button>
              )}
              <span
                className={`font-semibold tabular-nums ${statusTextClass(response.status)}`}
              >
                {response.status} {response.statusText}
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {response.durationMs}ms
              </span>
              <span className="text-[11px] text-muted-foreground tabular-nums">
                {formatBytes(response.sizeBytes)}
              </span>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={onCopy}
                      className="inline-flex size-6 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                      aria-label="Copy response body"
                    >
                      {copied ? (
                        <Check className="size-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="size-3.5" />
                      )}
                    </button>
                  }
                />
                <TooltipContent side="bottom">Copy response</TooltipContent>
              </Tooltip>
            </>
          )}
        </div>
      </div>

      {/* Response Body */}
      <div className="min-h-0 flex-1 overflow-auto">
        {isSending ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-primary" />
            <span className="text-xs">Sending request…</span>
          </div>
        ) : !response ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-muted-foreground">
            <span className="inline-flex size-10 items-center justify-center rounded-full border border-border bg-card">
              <Send className="size-4 text-primary/80" />
            </span>
            <p className="text-xs font-medium text-foreground/80">
              No response yet
            </p>
            <p className="max-w-xs text-[11px]">
              Enter a URL and press Send (or Ctrl+Enter) to inspect the response.
            </p>
          </div>
        ) : response.error ? (
          <div className="p-4">
            <div className="rounded-md border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-xs text-rose-300">
              {response.error}
            </div>
          </div>
        ) : tab === "response" ? (
          response.body ? (
            <CodeViewer
              content={pretty && bodyInfo.isJson ? bodyInfo.formatted : response.body}
              highlightJson={pretty && bodyInfo.isJson}
              className="h-full py-2"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
              Empty response body
            </div>
          )
        ) : (
          <div className="divide-y divide-border/60 font-mono text-xs">
            {headerEntries.length === 0 ? (
              <div className="p-4 text-center text-muted-foreground">
                No response headers
              </div>
            ) : (
              headerEntries.map(([k, v]) => (
                <div
                  key={k}
                  className="grid grid-cols-[minmax(140px,35%)_1fr] gap-3 px-4 py-2 hover:bg-accent/30"
                >
                  <span className="truncate font-medium text-[#79b8ff]">{k}</span>
                  <span className="break-all text-foreground/90">
                    {Array.isArray(v) ? v.join(", ") : v}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}
