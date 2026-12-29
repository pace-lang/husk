import {
  ArrowUpRight,
  Check,
  Copy,
  Loader2,
  Play,
  RefreshCw,
  RotateCw,
  Search,
  Square,
  Trash2,
} from "lucide-react"
import { useCallback, useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  invokeHusk,
  subscribeHuskEvent,
  type HttpSendResponse,
  type ProxyEventDetail,
  type ProxyEventSummary,
  type ProxyListenerItem,
  type WsFrameItem,
} from "@/lib/husk"
import {
  computeLineDiff,
  toCurlSnippet,
  toFetchSnippet,
  toPaceHttpSnippet,
} from "@/lib/snippets"

const METHOD_BADGE: Record<string, string> = {
  GET: "text-emerald-400",
  POST: "text-amber-400",
  PUT: "text-sky-400",
  PATCH: "text-violet-400",
  DELETE: "text-rose-400",
  WS: "text-fuchsia-400",
  TCP: "text-cyan-400",
  UDP: "text-teal-400",
  ERR: "text-rose-500",
}

function statusClass(status: number): string {
  if (status >= 200 && status < 300) return "text-emerald-400"
  if (status >= 300 && status < 400) return "text-sky-400"
  if (status >= 400 && status < 500) return "text-amber-400"
  if (status >= 500) return "text-rose-400"
  return "text-muted-foreground"
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / (1024 * 1024)).toFixed(2)} MB`
}

function formatTime(tsMs: number): string {
  if (!tsMs) return ""
  try {
    return new Date(tsMs).toLocaleTimeString([], {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
  } catch {
    return ""
  }
}

function flattenHeaders(
  headers: Record<string, string | string[]>,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of Object.entries(headers || {})) {
    out[k] = Array.isArray(v) ? v.join(", ") : String(v)
  }
  return out
}

export function TrafficPanel({
  ipcConnected,
  listeners,
  runningIds,
  events,
  onToggleListener,
  onRefreshEvents,
  onClearEvents,
  onOpenInClient,
  onGoToRules,
}: {
  ipcConnected: boolean
  listeners: ProxyListenerItem[]
  runningIds: Set<number>
  events: ProxyEventSummary[]
  onToggleListener: (listener: ProxyListenerItem) => void
  onRefreshEvents: (filterText: string, protocol: string) => void
  onClearEvents: () => void
  onOpenInClient: (detail: ProxyEventDetail) => void
  onGoToRules: () => void
}) {
  const [filterText, setFilterText] = useState("")
  const [protocol, setProtocol] = useState<
    "all" | "http" | "ws" | "tcp" | "udp"
  >("all")
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [detail, setDetail] = useState<ProxyEventDetail | null>(null)
  const [loadingDetail, setLoadingDetail] = useState(false)
  const [detailTab, setDetailTab] = useState<
    "request" | "response" | "ws" | "hex" | "diff"
  >("response")
  const [wsFrames, setWsFrames] = useState<WsFrameItem[]>([])
  const [injectDir, setInjectDir] = useState<"c2s" | "s2c">("c2s")
  const [injectPayload, setInjectPayload] = useState("")
  const [isInjecting, setIsInjecting] = useState(false)
  const [copiedKind, setCopiedKind] = useState<string | null>(null)

  async function copySnippet(kind: "curl" | "fetch" | "pace") {
    if (!detail) return
    const text =
      kind === "curl"
        ? toCurlSnippet(detail, replayBody)
        : kind === "fetch"
          ? toFetchSnippet(detail, replayBody)
          : toPaceHttpSnippet(detail, replayBody)
    try {
      await navigator.clipboard.writeText(text)
      setCopiedKind(kind)
      setTimeout(() => setCopiedKind(null), 1500)
    } catch {
      // ignore clipboard errors
    }
  }
  const [replayBody, setReplayBody] = useState("")
  const [replayRes, setReplayRes] = useState<HttpSendResponse | null>(null)
  const [isReplaying, setIsReplaying] = useState(false)
  const [errorMsg, setErrorMsg] = useState("")

  useEffect(() => {
    if (!ipcConnected || !selectedId) return
    return subscribeHuskEvent("proxy:wsFrame", (payload) => {
      const f = payload as WsFrameItem
      if (!f || f.eventId !== selectedId) return
      setWsFrames((prev) => [f, ...prev].slice(0, 300))
    })
  }, [ipcConnected, selectedId])

  const loadDetail = useCallback(
    async (id: number) => {
      if (!ipcConnected || id <= 0) return
      setSelectedId(id)
      setLoadingDetail(true)
      setReplayRes(null)
      setWsFrames([])
      setErrorMsg("")
      try {
        const res = await invokeHusk<ProxyEventDetail>("proxy_getEvent", { id })
        setDetail(res)
        setReplayBody(res.requestBody ?? "")
        if (res.protocol === "ws") {
          setDetailTab("ws")
          const frames = await invokeHusk<WsFrameItem[]>("proxy_listWsFrames", {
            eventId: id,
            limit: 200,
          })
          setWsFrames(frames ?? [])
        } else if (res.protocol === "tcp" || res.protocol === "udp") {
          setDetailTab("hex")
        } else {
          setDetailTab("response")
        }
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : String(e))
      } finally {
        setLoadingDetail(false)
      }
    },
    [ipcConnected],
  )

  const handleInjectFrame = useCallback(async () => {
    if (!detail || detail.protocol !== "ws" || !injectPayload) return
    setIsInjecting(true)
    setErrorMsg("")
    try {
      await invokeHusk("proxy_wsInject", {
        eventId: detail.id,
        direction: injectDir,
        payload: injectPayload,
        isBinary: false,
      })
      setInjectPayload("")
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setIsInjecting(false)
    }
  }, [detail, injectDir, injectPayload])

  useEffect(() => {
    const timer = setTimeout(() => {
      onRefreshEvents(filterText, protocol)
    }, 150)
    return () => clearTimeout(timer)
  }, [filterText, protocol, onRefreshEvents])

  const handleReplay = useCallback(async () => {
    if (!detail || detail.protocol !== "http") return
    setIsReplaying(true)
    setErrorMsg("")
    try {
      const targetUrl = detail.target.startsWith("http")
        ? `${detail.target}${detail.path}`
        : `http://${detail.target}${detail.path}`
      const res = await invokeHusk<HttpSendResponse>("proxy_replay", {
        method: detail.method,
        url: targetUrl,
        headers: flattenHeaders(detail.requestHeaders),
        body: replayBody,
      })
      setReplayRes(res)
      setDetailTab("diff")
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setIsReplaying(false)
    }
  }, [detail, replayBody])

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Listeners quick bar */}
      <div className="flex flex-wrap items-center gap-2 border-b bg-card/60 px-3 py-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          Listeners
        </span>
        {listeners.length === 0 ? (
          <button
            type="button"
            onClick={onGoToRules}
            className="text-[11px] font-medium text-sky-400 hover:underline"
          >
            + Add your first proxy listener in Rules
          </button>
        ) : (
          listeners.map((l) => {
            const active = runningIds.has(l.id)
            return (
              <button
                key={l.id}
                type="button"
                onClick={() => onToggleListener(l)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-border bg-background text-muted-foreground hover:text-foreground"
                }`}
              >
                {active ? (
                  <Square className="size-2.5 fill-current" />
                ) : (
                  <Play className="size-2.5 fill-current" />
                )}
                <span>{l.name}</span>
                <span className="font-mono text-[10px] opacity-80">
                  :{l.listenPort}→:{l.targetPort}
                </span>
                {(l.delayMs > 0 || l.dropRatePct > 0 || l.forceStatus > 0) && (
                  <span className="rounded bg-amber-500/20 px-1 text-[9px] text-amber-300">
                    CHAOS
                  </span>
                )}
              </button>
            )
          })
        )}
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter path, method, body, target..."
            className="h-7 pl-8 text-xs"
          />
        </div>
        <div className="flex items-center gap-0.5 rounded-md border bg-background p-0.5">
          {(["all", "http", "ws", "tcp", "udp"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProtocol(p)}
              className={`rounded px-2 py-0.5 text-[11px] font-medium uppercase ${
                protocol === p
                  ? "bg-accent text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="text-[11px] text-muted-foreground">
            {events.length} events
          </span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 px-2 text-xs"
            onClick={() => onRefreshEvents(filterText, protocol)}
          >
            <RefreshCw className="size-3" />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 gap-1 px-2 text-xs text-rose-400 hover:text-rose-300"
            onClick={() => {
              onClearEvents()
              setSelectedId(null)
              setDetail(null)
              setReplayRes(null)
            }}
          >
            <Trash2 className="size-3" />
            Clear
          </Button>
        </div>
      </div>

      {/* Main split: Event waterfall + Detail inspector */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-2">
        {/* Waterfall table */}
        <div className="min-h-0 overflow-auto border-b lg:border-r lg:border-b-0">
          {events.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
              <p className="text-sm font-medium text-foreground">
                No captured traffic yet
              </p>
              <p className="max-w-xs text-xs">
                Start a proxy listener in Rules and send requests to{" "}
                <code className="rounded bg-accent px-1 py-0.5 font-mono text-[11px]">
                  http://127.0.0.1:&lt;port&gt;
                </code>{" "}
                to inspect live traffic here.
              </p>
            </div>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b bg-card text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                <tr>
                  <th className="px-3 py-1.5">Time</th>
                  <th className="px-2 py-1.5">Method</th>
                  <th className="px-2 py-1.5">Path / Target</th>
                  <th className="px-2 py-1.5 text-right">Status</th>
                  <th className="px-2 py-1.5 text-right">Time</th>
                  <th className="px-3 py-1.5 text-right">Size</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50 font-mono text-[11px]">
                {events.map((ev) => {
                  const isSelected = selectedId === ev.id
                  return (
                    <tr
                      key={`${ev.id}-${ev.createdAt}`}
                      onClick={() => loadDetail(ev.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-accent/80"
                          : "hover:bg-accent/40"
                      }`}
                    >
                      <td className="px-3 py-1.5 text-muted-foreground">
                        {formatTime(ev.createdAt)}
                      </td>
                      <td
                        className={`px-2 py-1.5 font-semibold ${METHOD_BADGE[ev.method] ?? "text-foreground"}`}
                      >
                        {ev.method}
                      </td>
                      <td className="max-w-[220px] truncate px-2 py-1.5 text-foreground">
                        {ev.path}
                      </td>
                      <td
                        className={`px-2 py-1.5 text-right font-semibold ${statusClass(ev.status)}`}
                      >
                        {ev.status > 0 ? ev.status : "DROP"}
                      </td>
                      <td className="px-2 py-1.5 text-right text-muted-foreground">
                        {ev.durationMs}ms
                      </td>
                      <td className="px-3 py-1.5 text-right text-muted-foreground">
                        {formatBytes(ev.sizeBytes)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Detail inspector */}
        <div className="flex min-h-0 flex-col">
          {loadingDetail ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading captured event...
            </div>
          ) : !detail ? (
            <div className="flex flex-1 items-center justify-center p-8 text-xs text-muted-foreground">
              Select a captured event to inspect headers, body, hex dump, or
              replay it.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card/50 px-3 py-2">
                <div className="flex min-w-0 items-center gap-2 font-mono text-xs">
                  <span
                    className={`font-semibold ${METHOD_BADGE[detail.method] ?? "text-foreground"}`}
                  >
                    {detail.method}
                  </span>
                  <span className="truncate text-foreground">{detail.path}</span>
                  <span className={`font-semibold ${statusClass(detail.status)}`}>
                    {detail.status > 0 ? detail.status : "DROP"}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {detail.durationMs}ms
                  </span>
                </div>
                {detail.protocol === "http" && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(["curl", "fetch", "pace"] as const).map((kind) => (
                      <Button
                        key={kind}
                        size="sm"
                        variant="ghost"
                        className="h-7 gap-1 px-2 text-[11px]"
                        onClick={() => void copySnippet(kind)}
                      >
                        {copiedKind === kind ? (
                          <Check className="size-3 text-emerald-400" />
                        ) : (
                          <Copy className="size-3" />
                        )}
                        {kind === "curl" ? "curl" : kind === "fetch" ? "fetch()" : "Pace"}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 gap-1 px-2 text-xs"
                      onClick={() => onOpenInClient(detail)}
                    >
                      <ArrowUpRight className="size-3" />
                      Open in Client
                    </Button>
                    <Button
                      size="sm"
                      className="h-7 gap-1 px-2.5 text-xs"
                      onClick={handleReplay}
                      disabled={isReplaying}
                    >
                      {isReplaying ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <RotateCw className="size-3" />
                      )}
                      Replay
                    </Button>
                  </div>
                )}
              </div>

              {/* Latency breakdown bar (P6) */}
              {detail.protocol === "http" && (
                <div className="flex items-center gap-3 border-b bg-background/40 px-3 py-1.5 text-[10px] text-muted-foreground">
                  <span className="shrink-0 font-medium">Latency</span>
                  <div className="flex h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full bg-sky-500/80"
                      style={{
                        width: `${Math.min(100, Math.max(4, (detail.durationMs / Math.max(detail.durationMs, replayRes?.durationMs ?? 1, 50)) * 100))}%`,
                      }}
                    />
                  </div>
                  <span className="shrink-0 tabular-nums text-foreground">
                    {detail.durationMs} ms
                    {replayRes ? ` (replay: ${replayRes.durationMs} ms)` : ""}
                  </span>
                </div>
              )}

              {errorMsg && (
                <div className="border-b bg-rose-500/10 px-3 py-1.5 text-xs text-rose-300">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center gap-1 border-b px-3 py-1.5">
                {(
                  [
                    { id: "response", label: "Response" },
                    { id: "request", label: "Request & Replay" },
                    ...(detail.protocol === "ws"
                      ? [{ id: "ws" as const, label: `WS Frames (${wsFrames.length})` }]
                      : []),
                    { id: "hex", label: "Hex Preview" },
                    { id: "diff", label: "Replay Diff" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`rounded px-2 py-1 text-[11px] font-medium ${
                      detailTab === t.id
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[11px]">
                {detailTab === "response" && (
                  <div className="space-y-3">
                    {detail.error && (
                      <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300">
                        {detail.error}
                      </div>
                    )}
                    <div>
                      <p className="mb-1 font-sans text-[11px] font-semibold text-muted-foreground">
                        Response Headers
                      </p>
                      <pre className="overflow-x-auto rounded border bg-background p-2 text-[11px]">
                        {JSON.stringify(detail.responseHeaders, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <p className="mb-1 font-sans text-[11px] font-semibold text-muted-foreground">
                        Response Body
                      </p>
                      <pre className="max-h-[420px] overflow-auto rounded border bg-background p-2 whitespace-pre-wrap break-all">
                        {detail.responseBody || "(empty)"}
                      </pre>
                    </div>
                  </div>
                )}

                {detailTab === "request" && (
                  <div className="space-y-3">
                    <div>
                      <p className="mb-1 font-sans text-[11px] font-semibold text-muted-foreground">
                        Request Headers
                      </p>
                      <pre className="overflow-x-auto rounded border bg-background p-2 text-[11px]">
                        {JSON.stringify(detail.requestHeaders, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <p className="mb-1 font-sans text-[11px] font-semibold text-muted-foreground">
                        Request Body (editable for Replay)
                      </p>
                      <Textarea
                        value={replayBody}
                        onChange={(e) => setReplayBody(e.target.value)}
                        className="min-h-[160px] font-mono text-[11px]"
                        placeholder="(empty body)"
                      />
                    </div>
                  </div>
                )}

                {detailTab === "ws" && (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2">
                      <select
                        value={injectDir}
                        onChange={(e) =>
                          setInjectDir(e.target.value as "c2s" | "s2c")
                        }
                        className="h-7 rounded-md border bg-background px-2 font-sans text-[11px] text-foreground"
                      >
                        <option value="c2s">To Server (C→S)</option>
                        <option value="s2c">To Client (S→C)</option>
                      </select>
                      <Input
                        value={injectPayload}
                        onChange={(e) => setInjectPayload(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleInjectFrame()
                        }}
                        placeholder="Inject WebSocket text frame..."
                        className="h-7 flex-1 font-mono text-[11px]"
                      />
                      <Button
                        size="sm"
                        className="h-7 text-xs"
                        disabled={isInjecting || !injectPayload}
                        onClick={() => void handleInjectFrame()}
                      >
                        Send Frame
                      </Button>
                    </div>

                    {wsFrames.length === 0 ? (
                      <p className="font-sans text-xs text-muted-foreground">
                        No WebSocket frames captured yet for this tunnel.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {wsFrames.map((f) => {
                          const isOut =
                            f.direction === "c2s" ||
                            f.direction === "inject_c2s"
                          const isInjected = f.direction.startsWith("inject_")
                          return (
                            <div
                              key={`${f.id}-${f.createdAt}`}
                              className="rounded border bg-background p-2"
                            >
                              <div className="mb-1 flex items-center justify-between font-sans text-[10px]">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`font-semibold ${isOut ? "text-amber-400" : "text-emerald-400"}`}
                                  >
                                    {isOut ? "→ C2S" : "← S2C"}
                                  </span>
                                  {isInjected && (
                                    <span className="rounded bg-fuchsia-500/20 px-1 text-[9px] text-fuchsia-300">
                                      INJECTED
                                    </span>
                                  )}
                                  <span className="text-muted-foreground">
                                    {f.opcode === 2
                                      ? "BINARY"
                                      : f.opcode === 8
                                        ? "CLOSE"
                                        : "TEXT"}
                                  </span>
                                </div>
                                <span className="text-muted-foreground">
                                  {formatBytes(f.sizeBytes)} ·{" "}
                                  {formatTime(f.createdAt)}
                                </span>
                              </div>
                              <pre className="whitespace-pre-wrap break-all text-[11px]">
                                {f.opcode === 2
                                  ? f.hexPreview
                                  : f.payload || "(empty)"}
                              </pre>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {detailTab === "hex" && (
                  <div>
                    <p className="mb-1 font-sans text-[11px] font-semibold text-muted-foreground">
                      Hex Dump (first 256 bytes)
                    </p>
                    <pre className="rounded border bg-background p-3 leading-6 whitespace-pre-wrap break-all text-cyan-300">
                      {detail.hexPreview || "(no bytes captured)"}
                    </pre>
                  </div>
                )}

                {detailTab === "diff" && (
                  <div>
                    {!replayRes ? (
                      <p className="font-sans text-xs text-muted-foreground">
                        Click <strong>Replay</strong> to re-send this request
                        and inspect a line-by-line diff.
                      </p>
                    ) : replayRes.error ? (
                      <div className="rounded border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300">
                        REPLAY ERROR: {replayRes.error}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between font-sans text-[11px]">
                          <div className="flex items-center gap-3">
                            <span className={statusClass(detail.status)}>
                              Original: {detail.status} · {detail.durationMs}ms
                            </span>
                            <span className={statusClass(replayRes.status)}>
                              Replay: {replayRes.status} · {replayRes.durationMs}ms
                            </span>
                          </div>
                          {(() => {
                            const lines = computeLineDiff(
                              detail.responseBody || "",
                              replayRes.body || "",
                            )
                            const added = lines.filter((l) => l.type === "add").length
                            const removed = lines.filter((l) => l.type === "del").length
                            return (
                              <span className="tabular-nums text-muted-foreground">
                                <span className="text-emerald-400">+{added}</span>{" "}
                                <span className="text-rose-400">-{removed}</span>
                              </span>
                            )
                          })()}
                        </div>
                        <div className="max-h-[420px] overflow-auto rounded border bg-background">
                          {computeLineDiff(
                            detail.responseBody || "",
                            replayRes.body || "",
                          ).map((line, idx) => (
                            <div
                              key={idx}
                              className={`flex gap-2 px-2 py-0.5 whitespace-pre-wrap break-all ${
                                line.type === "add"
                                  ? "bg-emerald-500/15 text-emerald-200"
                                  : line.type === "del"
                                    ? "bg-rose-500/15 text-rose-200"
                                    : "text-muted-foreground"
                              }`}
                            >
                              <span className="w-8 shrink-0 select-none text-right opacity-50 tabular-nums">
                                {line.oldLine ?? ""}
                              </span>
                              <span className="w-8 shrink-0 select-none text-right opacity-50 tabular-nums">
                                {line.newLine ?? ""}
                              </span>
                              <span className="w-3 shrink-0 select-none font-bold">
                                {line.type === "add"
                                  ? "+"
                                  : line.type === "del"
                                    ? "-"
                                    : " "}
                              </span>
                              <span className="flex-1">{line.text || " "}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
