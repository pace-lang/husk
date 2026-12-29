import {
  Activity,
  ArrowRight,
  Check,
  Copy,
  Download,
  Play,
  Plus,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Upload,
  X,
  Zap,
} from "lucide-react"
import { useEffect, useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  type ProxyListenerItem,
  type ProxyProtocol,
} from "@/lib/husk"
import { cn } from "@/lib/utils"

const PROTOCOL_META: Record<
  ProxyProtocol,
  { label: string; badgeClass: string; scheme: string }
> = {
  http: {
    label: "HTTP",
    badgeClass:
      "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    scheme: "http://",
  },
  ws: {
    label: "WS",
    badgeClass:
      "border-fuchsia-500/30 bg-fuchsia-500/10 text-fuchsia-300",
    scheme: "ws://",
  },
  tcp: {
    label: "TCP",
    badgeClass: "border-cyan-500/30 bg-cyan-500/10 text-cyan-300",
    scheme: "",
  },
  udp: {
    label: "UDP",
    badgeClass: "border-teal-500/30 bg-teal-500/10 text-teal-300",
    scheme: "",
  },
}

const LISTENER_PRESETS: Array<{
  label: string
  name: string
  protocol: ProxyProtocol
  listenPort: string
  targetHost: string
  targetPort: string
}> = [
  {
    label: "API :9000 → :3000",
    name: "Local API Proxy",
    protocol: "http",
    listenPort: "9000",
    targetHost: "127.0.0.1",
    targetPort: "3000",
  },
  {
    label: "Vite :8080 → :5173",
    name: "Frontend Dev Proxy",
    protocol: "http",
    listenPort: "8080",
    targetHost: "127.0.0.1",
    targetPort: "5173",
  },
  {
    label: "Python :8888 → :8000",
    name: "Backend Service",
    protocol: "http",
    listenPort: "8888",
    targetHost: "127.0.0.1",
    targetPort: "8000",
  },
  {
    label: "WS :9001 → :4000",
    name: "WebSocket Proxy",
    protocol: "ws",
    listenPort: "9001",
    targetHost: "127.0.0.1",
    targetPort: "4000",
  },
]

const DELAY_PRESETS = [
  { label: "0ms", value: 0 },
  { label: "250ms", value: 250 },
  { label: "1s", value: 1000 },
  { label: "3s", value: 3000 },
]

function hasChaos(l: {
  delayMs: number
  dropRatePct: number
  forceStatus: number
}) {
  return l.delayMs > 0 || l.dropRatePct > 0 || l.forceStatus > 0
}

export function RulesPanel({
  listeners,
  runningIds,
  onSaveListener,
  onDeleteListener,
  onToggleListener,
  onUpdateChaos,
}: {
  listeners: ProxyListenerItem[]
  runningIds: Set<number>
  onSaveListener: (payload: {
    id: number
    name: string
    protocol: ProxyProtocol
    listenPort: number
    targetHost: string
    targetPort: number
    delayMs: number
    dropRatePct: number
    forceStatus: number
  }) => Promise<void>
  onDeleteListener: (id: number) => Promise<void>
  onToggleListener: (listener: ProxyListenerItem) => Promise<void>
  onUpdateChaos: (
    id: number,
    delayMs: number,
    dropRatePct: number,
    forceStatus: number,
  ) => Promise<void>
}) {
  const [dialogOpen, setDialogOpen] = useState(false)
  const [name, setName] = useState("Local API Proxy")
  const [protocol, setProtocol] = useState<ProxyProtocol>("http")
  const [listenPort, setListenPort] = useState("9000")
  const [targetHost, setTargetHost] = useState("127.0.0.1")
  const [targetPort, setTargetPort] = useState("3000")
  const [formErr, setFormErr] = useState("")
  const [notice, setNotice] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const [query, setQuery] = useState("")
  const [protocolFilter, setProtocolFilter] = useState<ProxyProtocol | "all">(
    "all",
  )
  const [runningOnly, setRunningOnly] = useState(false)

  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 4000)
    return () => window.clearTimeout(t)
  }, [notice])

  const stats = useMemo(() => {
    const running = listeners.filter((l) => runningIds.has(l.id)).length
    const chaos = listeners.filter(hasChaos).length
    return { total: listeners.length, running, chaos }
  }, [listeners, runningIds])

  const filteredListeners = useMemo(() => {
    const q = query.trim().toLowerCase()
    return listeners.filter((l) => {
      if (protocolFilter !== "all" && l.protocol !== protocolFilter) {
        return false
      }
      if (runningOnly && !runningIds.has(l.id)) {
        return false
      }
      if (!q) return true
      return (
        l.name.toLowerCase().includes(q) ||
        l.protocol.toLowerCase().includes(q) ||
        l.targetHost.toLowerCase().includes(q) ||
        String(l.listenPort).includes(q) ||
        String(l.targetPort).includes(q)
      )
    })
  }, [listeners, query, protocolFilter, runningOnly, runningIds])

  const duplicatePort = useMemo(() => {
    const lp = Number(listenPort)
    if (!Number.isInteger(lp) || lp < 1 || lp > 65535) return false
    return listeners.some((l) => l.listenPort === lp)
  }, [listenPort, listeners])

  function applyPreset(preset: (typeof LISTENER_PRESETS)[number]) {
    setName(preset.name)
    setProtocol(preset.protocol)
    setListenPort(preset.listenPort)
    setTargetHost(preset.targetHost)
    setTargetPort(preset.targetPort)
    setFormErr("")
  }

  function openCreateDialog(preset?: (typeof LISTENER_PRESETS)[number]) {
    if (preset) applyPreset(preset)
    setFormErr("")
    setDialogOpen(true)
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setFormErr("")
    const lp = Number(listenPort)
    const tp = Number(targetPort)
    if (!Number.isInteger(lp) || lp < 1 || lp > 65535) {
      setFormErr("Listen port must be between 1 and 65535.")
      return
    }
    if (!Number.isInteger(tp) || tp < 1 || tp > 65535) {
      setFormErr("Target port must be between 1 and 65535.")
      return
    }
    try {
      await onSaveListener({
        id: 0,
        name: name.trim() || "Local Proxy",
        protocol,
        listenPort: lp,
        targetHost: targetHost.trim() || "127.0.0.1",
        targetPort: tp,
        delayMs: 0,
        dropRatePct: 0,
        forceStatus: 0,
      })
      setDialogOpen(false)
      setNotice({
        type: "success",
        text: `Added listener "${name.trim() || "Local Proxy"}" on :${lp}`,
      })
    } catch (e2) {
      setFormErr(e2 instanceof Error ? e2.message : String(e2))
    }
  }

  async function handleExportRules() {
    const exported = {
      version: 1,
      listeners: listeners.map((l) => ({
        name: l.name,
        protocol: l.protocol,
        listenPort: l.listenPort,
        targetHost: l.targetHost,
        targetPort: l.targetPort,
        delayMs: l.delayMs,
        dropRatePct: l.dropRatePct,
        forceStatus: l.forceStatus,
      })),
    }
    const blob = new Blob([JSON.stringify(exported, null, 2)], {
      type: "application/json",
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = "paceman-rules.json"
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice({
      type: "success",
      text: `Exported ${listeners.length} rule${listeners.length === 1 ? "" : "s"} to paceman-rules.json`,
    })
  }

  function handleImportRules() {
    const input = document.createElement("input")
    input.type = "file"
    input.accept = ".json"
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return
      try {
        const parsed = JSON.parse(await file.text()) as {
          listeners?: Array<{
            name?: string
            protocol?: ProxyProtocol
            listenPort?: number
            targetHost?: string
            targetPort?: number
            delayMs?: number
            dropRatePct?: number
            forceStatus?: number
          }>
        }
        if (!Array.isArray(parsed.listeners)) {
          setNotice({
            type: "error",
            text: "Invalid rules JSON: missing listeners array.",
          })
          return
        }
        let imported = 0
        for (const l of parsed.listeners) {
          if (!l.listenPort || !l.targetPort) continue
          await onSaveListener({
            id: 0,
            name: l.name || "Imported Proxy",
            protocol: l.protocol || "http",
            listenPort: l.listenPort,
            targetHost: l.targetHost || "127.0.0.1",
            targetPort: l.targetPort,
            delayMs: l.delayMs ?? 0,
            dropRatePct: l.dropRatePct ?? 0,
            forceStatus: l.forceStatus ?? 0,
          })
          imported++
        }
        setNotice({
          type: "success",
          text: `Imported ${imported} listener rule${imported === 1 ? "" : "s"}.`,
        })
      } catch (e2) {
        setNotice({
          type: "error",
          text:
            e2 instanceof Error ? e2.message : "Failed to import rules JSON.",
        })
      }
    }
    input.click()
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
      <div className="mx-auto max-w-4xl space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold tracking-tight text-foreground">
              Proxy Listeners &amp; Chaos Rules
            </h2>
            <p className="text-xs text-muted-foreground">
              Route local HTTP, WebSocket, TCP, or UDP traffic through Paceman
              to inspect, replay, throttle, or inject failures live.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 px-2.5 text-xs"
              onClick={handleImportRules}
            >
              <Upload className="size-3.5" />
              Import
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 px-2.5 text-xs"
              disabled={listeners.length === 0}
              onClick={() => void handleExportRules()}
            >
              <Download className="size-3.5" />
              Export
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 px-3 text-xs"
              onClick={() => openCreateDialog()}
            >
              <Plus className="size-3.5" />
              New Listener
            </Button>
          </div>
        </div>

        {/* Notice banner */}
        {notice && (
          <div
            className={cn(
              "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
              notice.type === "error"
                ? "border-rose-500/30 bg-rose-500/10 text-rose-300"
                : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
            )}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              className="opacity-70 hover:opacity-100"
              onClick={() => setNotice(null)}
              aria-label="Dismiss message"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}

        {/* Stats strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="flex items-center justify-between rounded-lg border bg-card px-3.5 py-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              Total Rules
            </span>
            <span className="font-mono text-sm font-semibold text-foreground">
              {stats.total}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-card px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <span
                className={cn(
                  "size-2 rounded-full",
                  stats.running > 0
                    ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]"
                    : "bg-muted-foreground/35",
                )}
              />
              Running
            </span>
            <span
              className={cn(
                "font-mono text-sm font-semibold",
                stats.running > 0 ? "text-emerald-300" : "text-foreground",
              )}
            >
              {stats.running}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-card px-3.5 py-2.5">
            <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
              <Zap
                className={cn(
                  "size-3.5",
                  stats.chaos > 0
                    ? "text-amber-400"
                    : "text-muted-foreground/50",
                )}
              />
              Chaos Active
            </span>
            <span
              className={cn(
                "font-mono text-sm font-semibold",
                stats.chaos > 0 ? "text-amber-300" : "text-foreground",
              )}
            >
              {stats.chaos}
            </span>
          </div>
        </div>

        {/* Search & filters */}
        {listeners.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, host, or port…"
                className="h-8 bg-card pl-8 pr-7 text-xs"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Clear search"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(["all", "http", "ws", "tcp", "udp"] as const).map((proto) => {
                const selected = protocolFilter === proto
                return (
                  <button
                    key={proto}
                    type="button"
                    onClick={() => setProtocolFilter(proto)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                      selected
                        ? "border-foreground/25 bg-accent text-foreground"
                        : "border-transparent bg-transparent text-muted-foreground hover:bg-card hover:text-foreground",
                    )}
                  >
                    {proto === "all" ? "All" : PROTOCOL_META[proto].label}
                  </button>
                )
              })}
              <span className="mx-1 h-4 w-px bg-border" />
              <button
                type="button"
                onClick={() => setRunningOnly((v) => !v)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  runningOnly
                    ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-300"
                    : "border-transparent text-muted-foreground hover:bg-card hover:text-foreground",
                )}
              >
                <Activity className="size-3" />
                Running only
              </button>
            </div>
          </div>
        )}

        {/* Listener list */}
        <div className="space-y-3">
          {listeners.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 rounded-xl border border-dashed bg-card/40 px-6 py-12 text-center">
              <div className="flex size-10 items-center justify-center rounded-full border bg-card">
                <Activity className="size-4 text-muted-foreground" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  No proxy listeners configured yet
                </p>
                <p className="max-w-sm text-xs text-muted-foreground">
                  Start with a quick preset or create a custom listener to
                  capture and inject chaos into local traffic.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {LISTENER_PRESETS.map((preset) => (
                  <Button
                    key={preset.label}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 font-mono text-[11px]"
                    onClick={() => openCreateDialog(preset)}
                  >
                    {preset.label}
                  </Button>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                className="h-8 gap-1.5 px-3 text-xs"
                onClick={() => openCreateDialog()}
              >
                <Plus className="size-3.5" />
                Create Listener
              </Button>
            </div>
          ) : filteredListeners.length === 0 ? (
            <div className="rounded-lg border border-dashed bg-card/30 px-6 py-8 text-center text-xs text-muted-foreground">
              No listeners match your current filter.{" "}
              <button
                type="button"
                className="underline hover:text-foreground"
                onClick={() => {
                  setQuery("")
                  setProtocolFilter("all")
                  setRunningOnly(false)
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredListeners.map((l) => (
              <ListenerRuleCard
                key={l.id}
                listener={l}
                active={runningIds.has(l.id)}
                onToggle={() => onToggleListener(l)}
                onDelete={() => onDeleteListener(l.id)}
                onUpdateChaos={(delayMs, dropRatePct, forceStatus) =>
                  onUpdateChaos(l.id, delayMs, dropRatePct, forceStatus)
                }
              />
            ))
          )}
        </div>
      </div>

      {/* Create Listener Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">
              New Proxy Listener
            </DialogTitle>
            <DialogDescription className="text-xs">
              Forward traffic from a local port to your upstream service.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-muted-foreground">
                Quick presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {LISTENER_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    className="rounded-md border bg-background px-2 py-1 font-mono text-[10px] text-muted-foreground transition-colors hover:border-foreground/25 hover:text-foreground"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1 sm:col-span-2">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Name
                </span>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Local API Proxy"
                  className="h-8 text-xs"
                  autoFocus
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Protocol
                </span>
                <Select
                  value={protocol}
                  onValueChange={(v) => {
                    if (v) setProtocol(v as ProxyProtocol)
                  }}
                >
                  <SelectTrigger className="h-8 w-full bg-background text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="http">HTTP / WS</SelectItem>
                    <SelectItem value="ws">WebSocket</SelectItem>
                    <SelectItem value="tcp">TCP (Hex)</SelectItem>
                    <SelectItem value="udp">UDP (Hex)</SelectItem>
                  </SelectContent>
                </Select>
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Listen Port
                </span>
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  value={listenPort}
                  onChange={(e) => setListenPort(e.target.value)}
                  placeholder="9000"
                  className="h-8 font-mono text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Target Host
                </span>
                <Input
                  value={targetHost}
                  onChange={(e) => setTargetHost(e.target.value)}
                  placeholder="127.0.0.1"
                  className="h-8 font-mono text-xs"
                />
              </label>

              <label className="space-y-1">
                <span className="block text-[11px] font-medium text-muted-foreground">
                  Target Port
                </span>
                <Input
                  type="number"
                  min={1}
                  max={65535}
                  value={targetPort}
                  onChange={(e) => setTargetPort(e.target.value)}
                  placeholder="3000"
                  className="h-8 font-mono text-xs"
                />
              </label>
            </div>

            <div className="flex items-center justify-center gap-2 rounded-lg border bg-background/70 px-3 py-2 font-mono text-[11px] text-muted-foreground">
              <span className="text-foreground">
                {PROTOCOL_META[protocol].scheme}127.0.0.1:
                {listenPort || "—"}
              </span>
              <ArrowRight className="size-3.5 text-muted-foreground/70" />
              <span className="text-foreground">
                {PROTOCOL_META[protocol].scheme}
                {targetHost.trim() || "127.0.0.1"}:{targetPort || "—"}
              </span>
            </div>

            {duplicatePort && (
              <p className="text-[11px] text-amber-300">
                Another listener is already configured on port {listenPort}.
              </p>
            )}
            {formErr && <p className="text-[11px] text-rose-400">{formErr}</p>}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" className="h-8 gap-1.5 text-xs">
                <Plus className="size-3.5" />
                Create Listener
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ListenerRuleCard({
  listener,
  active,
  onToggle,
  onDelete,
  onUpdateChaos,
}: {
  listener: ProxyListenerItem
  active: boolean
  onToggle: () => Promise<void>
  onDelete: () => Promise<void>
  onUpdateChaos: (
    delayMs: number,
    dropRatePct: number,
    forceStatus: number,
  ) => Promise<void>
}) {
  const [delayMs, setDelayMs] = useState(String(listener.delayMs))
  const [dropRate, setDropRate] = useState(String(listener.dropRatePct))
  const [forceStatus, setForceStatus] = useState(String(listener.forceStatus))
  const [copied, setCopied] = useState(false)
  const [savedFlash, setSavedFlash] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    setDelayMs(String(listener.delayMs))
    setDropRate(String(listener.dropRatePct))
    setForceStatus(String(listener.forceStatus))
  }, [listener.delayMs, listener.dropRatePct, listener.forceStatus])

  const meta = PROTOCOL_META[listener.protocol]
  const listenUrl = `${meta.scheme}127.0.0.1:${listener.listenPort}`

  const parsedDelay = Math.max(0, Number(delayMs) || 0)
  const parsedDrop = Math.min(100, Math.max(0, Number(dropRate) || 0))
  const parsedStatus = Number(forceStatus) || 0

  const isDirty =
    parsedDelay !== listener.delayMs ||
    parsedDrop !== listener.dropRatePct ||
    parsedStatus !== listener.forceStatus

  const chaosEnabled = hasChaos(listener)

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(listenUrl)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  }

  async function handleApply(d = parsedDelay, r = parsedDrop, s = parsedStatus) {
    setSaving(true)
    try {
      await onUpdateChaos(d, r, s)
      setSavedFlash(true)
      window.setTimeout(() => setSavedFlash(false), 1600)
    } finally {
      setSaving(false)
    }
  }

  async function handleResetChaos() {
    setDelayMs("0")
    setDropRate("0")
    setForceStatus("0")
    await handleApply(0, 0, 0)
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-xl border bg-card transition-colors",
        active && "border-emerald-500/30",
      )}
    >
      {/* Top row: identity + controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                "size-2 shrink-0 rounded-full",
                active
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]"
                  : "bg-muted-foreground/35",
              )}
            />
            <span className="truncate text-sm font-semibold text-foreground">
              {listener.name}
            </span>
            <Badge
              variant="outline"
              className={cn(
                "h-5 rounded px-1.5 font-mono text-[10px] font-semibold uppercase",
                meta.badgeClass,
              )}
            >
              {meta.label}
            </Badge>
            <span
              className={cn(
                "text-[11px] font-medium",
                active ? "text-emerald-300" : "text-muted-foreground",
              )}
            >
              {active ? "Running" : "Stopped"}
            </span>
            {chaosEnabled && (
              <Badge
                variant="outline"
                className="h-5 gap-1 rounded border-amber-500/30 bg-amber-500/10 px-1.5 text-[10px] font-medium text-amber-300"
              >
                <Zap className="size-2.5" />
                Chaos
              </Badge>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-muted-foreground">
            <button
              type="button"
              onClick={() => void handleCopyUrl()}
              className="inline-flex items-center gap-1.5 rounded-md border bg-background/70 px-2 py-0.5 text-foreground transition-colors hover:border-foreground/25"
              title="Copy proxy URL"
            >
              <span>{listenUrl}</span>
              {copied ? (
                <Check className="size-3 text-emerald-400" />
              ) : (
                <Copy className="size-3 text-muted-foreground" />
              )}
            </button>
            <ArrowRight className="size-3 text-muted-foreground/60" />
            <span>
              {meta.scheme}
              {listener.targetHost}:{listener.targetPort}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Button
            size="sm"
            variant={active ? "outline" : "default"}
            className="h-8 gap-1.5 px-3 text-xs"
            onClick={() => void onToggle()}
          >
            {active ? (
              <>
                <Square className="size-3 fill-current" />
                Stop
              </>
            ) : (
              <>
                <Play className="size-3 fill-current" />
                Start
              </>
            )}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 px-2.5 text-xs text-muted-foreground hover:border-rose-500/40 hover:text-rose-300"
            onClick={() => void onDelete()}
            aria-label="Delete listener"
            title="Delete listener"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* Chaos section */}
      <div className="border-t bg-background/35 px-4 py-3">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
              <Zap className="size-3.5" />
              Chaos Injection
            </span>
            {chaosEnabled && (
              <div className="flex flex-wrap items-center gap-1">
                {listener.delayMs > 0 && (
                  <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    +{listener.delayMs}ms
                  </span>
                )}
                {listener.dropRatePct > 0 && (
                  <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {listener.dropRatePct}% drop
                  </span>
                )}
                {listener.forceStatus > 0 && (
                  <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] text-rose-300">
                    HTTP {listener.forceStatus}
                  </span>
                )}
              </div>
            )}
            {isDirty && (
              <span className="inline-flex items-center gap-1 text-[10px] font-medium text-amber-300">
                <span className="size-1.5 rounded-full bg-amber-400" />
                Unsaved
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {(chaosEnabled || isDirty) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 gap-1 px-2 text-[11px] text-muted-foreground hover:text-foreground"
                disabled={saving}
                onClick={() => void handleResetChaos()}
              >
                <RotateCcw className="size-3" />
                Reset
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant={isDirty ? "default" : "outline"}
              className="h-7 gap-1 px-2.5 text-[11px]"
              disabled={saving}
              onClick={() => void handleApply()}
            >
              {savedFlash ? (
                <>
                  <Check className="size-3" />
                  Applied
                </>
              ) : (
                "Apply Live"
              )}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Latency */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-muted-foreground">
                Latency (ms)
              </span>
              <div className="flex items-center gap-1">
                {DELAY_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setDelayMs(String(p.value))}
                    className={cn(
                      "rounded px-1 py-0.5 font-mono text-[9px] transition-colors",
                      parsedDelay === p.value
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="relative">
              <Input
                type="number"
                min={0}
                value={delayMs}
                onChange={(e) => setDelayMs(e.target.value)}
                className="h-7 bg-background pr-8 font-mono text-xs"
              />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] text-muted-foreground">
                ms
              </span>
            </div>
          </div>

          {/* Drop rate */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-medium text-muted-foreground">
                Drop Rate
              </span>
              <span className="font-mono text-[10px] text-foreground">
                {parsedDrop}%
              </span>
            </div>
            <div className="flex h-7 items-center gap-2">
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={parsedDrop}
                onChange={(e) => setDropRate(e.target.value)}
                className="h-1.5 flex-1 cursor-pointer accent-amber-400"
                aria-label="Drop rate percentage"
              />
              <Input
                type="number"
                min={0}
                max={100}
                value={dropRate}
                onChange={(e) => setDropRate(e.target.value)}
                className="h-7 w-16 bg-background font-mono text-xs"
              />
            </div>
          </div>

          {/* Force status */}
          <div className="space-y-1.5">
            <span className="block text-[10px] font-medium text-muted-foreground">
              Force HTTP Status
            </span>
            <Select
              value={forceStatus}
              onValueChange={(v) => {
                if (v) setForceStatus(v)
              }}
            >
              <SelectTrigger className="h-7 w-full bg-background font-mono text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Off (Pass-through)</SelectItem>
                <SelectItem value="429">429 Too Many Req</SelectItem>
                <SelectItem value="500">500 Server Error</SelectItem>
                <SelectItem value="502">502 Bad Gateway</SelectItem>
                <SelectItem value="503">503 Unavailable</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>
    </div>
  )
}
