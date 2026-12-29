import { Download, Play, Plus, Square, Trash2, Upload, Zap } from "lucide-react"
import { useState } from "react"

import { Button } from "@/components/ui/button"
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
  const [name, setName] = useState("Local API Proxy")
  const [protocol, setProtocol] = useState<ProxyProtocol>("http")
  const [listenPort, setListenPort] = useState("9000")
  const [targetHost, setTargetHost] = useState("127.0.0.1")
  const [targetPort, setTargetPort] = useState("3000")
  const [err, setErr] = useState("")

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    setErr("")
    const lp = Number(listenPort)
    const tp = Number(targetPort)
    if (!Number.isInteger(lp) || lp < 1 || lp > 65535) {
      setErr("Listen port must be 1–65535")
      return
    }
    if (!Number.isInteger(tp) || tp < 1 || tp > 65535) {
      setErr("Target port must be 1–65535")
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
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : String(e2))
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
          setErr("Invalid rules JSON: missing listeners array")
          return
        }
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
        }
        setErr("")
      } catch (e2) {
        setErr(e2 instanceof Error ? e2.message : "Failed to import rules JSON")
      }
    }
    input.click()
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto p-4">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Proxy Listeners &amp; Chaos Rules
            </h2>
            <p className="text-xs text-muted-foreground">
              Forward local HTTP or raw TCP traffic through Paceman to capture,
              replay, throttle, or inject errors in real time.
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2 text-xs"
              onClick={handleImportRules}
            >
              <Upload className="size-3" />
              Import JSON
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 gap-1 px-2 text-xs"
              onClick={() => void handleExportRules()}
            >
              <Download className="size-3" />
              Export JSON
            </Button>
          </div>
        </div>

        {/* Create listener form */}
        <form
          onSubmit={handleCreate}
          className="grid grid-cols-1 gap-2 rounded-lg border bg-card p-3 sm:grid-cols-6"
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Listener name"
            className="h-8 text-xs sm:col-span-2"
          />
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
          <Input
            value={listenPort}
            onChange={(e) => setListenPort(e.target.value)}
            placeholder="Listen :9000"
            className="h-8 font-mono text-xs"
          />
          <Input
            value={targetPort}
            onChange={(e) => setTargetPort(e.target.value)}
            placeholder="Target :3000"
            className="h-8 font-mono text-xs"
          />
          <Button type="submit" size="sm" className="h-8 gap-1 text-xs">
            <Plus className="size-3.5" />
            Add
          </Button>
          <div className="flex items-center gap-2 sm:col-span-6">
            <span className="text-[11px] text-muted-foreground">
              Target host:
            </span>
            <Input
              value={targetHost}
              onChange={(e) => setTargetHost(e.target.value)}
              className="h-7 w-40 font-mono text-[11px]"
            />
            {err && <span className="text-xs text-rose-400">{err}</span>}
          </div>
        </form>

        {/* Active / saved listeners */}
        <div className="space-y-3">
          {listeners.length === 0 ? (
            <div className="rounded-lg border border-dashed p-8 text-center text-xs text-muted-foreground">
              No proxy listeners configured yet. Add one above (for example{" "}
              <code className="rounded bg-accent px-1 py-0.5 font-mono">
                :9000 → :3000
              </code>
              ).
            </div>
          ) : (
            listeners.map((l) => {
              const active = runningIds.has(l.id)
              return (
                <ListenerRuleCard
                  key={l.id}
                  listener={l}
                  active={active}
                  onToggle={() => onToggleListener(l)}
                  onDelete={() => onDeleteListener(l.id)}
                  onUpdateChaos={(delayMs, dropRatePct, forceStatus) =>
                    onUpdateChaos(l.id, delayMs, dropRatePct, forceStatus)
                  }
                />
              )
            })
          )}
        </div>
      </div>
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

  return (
    <div className="rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            className={`size-2 rounded-full ${active ? "bg-emerald-400" : "bg-muted-foreground/40"}`}
          />
          <span className="text-sm font-medium text-foreground">
            {listener.name}
          </span>
          <span className="rounded bg-accent px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-foreground">
            {listener.protocol}
          </span>
          <span className="font-mono text-xs text-muted-foreground">
            127.0.0.1:{listener.listenPort} → {listener.targetHost}:
            {listener.targetPort}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant={active ? "outline" : "default"}
            className="h-7 gap-1 px-2.5 text-xs"
            onClick={onToggle}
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
            className="h-7 px-2 text-xs text-rose-400 hover:text-rose-300"
            onClick={onDelete}
            aria-label="Delete listener"
          >
            <Trash2 className="size-3" />
          </Button>
        </div>
      </div>

      {/* Chaos controls */}
      <div className="mt-3 flex flex-wrap items-end gap-3 border-t pt-3">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-amber-300">
          <Zap className="size-3.5" />
          Chaos
        </div>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted-foreground">
            Delay (ms)
          </span>
          <Input
            type="number"
            min={0}
            value={delayMs}
            onChange={(e) => setDelayMs(e.target.value)}
            className="h-7 w-24 font-mono text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted-foreground">
            Drop (%)
          </span>
          <Input
            type="number"
            min={0}
            max={100}
            value={dropRate}
            onChange={(e) => setDropRate(e.target.value)}
            className="h-7 w-20 font-mono text-xs"
          />
        </label>
        <label className="space-y-1">
          <span className="block text-[10px] text-muted-foreground">
            Force Status
          </span>
          <Select
            value={forceStatus}
            onValueChange={(v) => {
              if (v) setForceStatus(v)
            }}
          >
            <SelectTrigger className="h-7 w-40 bg-background font-mono text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="0">Off</SelectItem>
              <SelectItem value="429">429 Too Many Req</SelectItem>
              <SelectItem value="500">500 Server Error</SelectItem>
              <SelectItem value="502">502 Bad Gateway</SelectItem>
              <SelectItem value="503">503 Unavailable</SelectItem>
            </SelectContent>
          </Select>
        </label>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs"
          onClick={() =>
            onUpdateChaos(
              Math.max(0, Number(delayMs) || 0),
              Math.min(100, Math.max(0, Number(dropRate) || 0)),
              Number(forceStatus) || 0,
            )
          }
        >
          Apply Live
        </Button>
      </div>
    </div>
  )
}
