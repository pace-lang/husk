import {
  ChevronDown,
  ChevronRight,
  FolderPlus,
  History as HistoryIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react"
import { memo, useCallback, useMemo, useState } from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type {
  CollectionItem,
  HistorySummaryItem,
  SavedRequestItem,
} from "@/lib/husk"

const METHOD_TEXT_CLASSES: Record<string, string> = {
  GET: "text-emerald-400",
  POST: "text-amber-400",
  PUT: "text-sky-400",
  PATCH: "text-violet-400",
  DELETE: "text-rose-400",
  HEAD: "text-cyan-400",
  OPTIONS: "text-muted-foreground",
}

const METHOD_SHORT_LABELS: Record<string, string> = {
  DELETE: "DEL",
  OPTIONS: "OPT",
}

function formatMethodLabel(method: string): string {
  return METHOD_SHORT_LABELS[method] ?? method
}

function statusPillClass(status: number): string {
  if (status >= 200 && status < 300) {
    return "border-emerald-500/25 bg-emerald-500/12 text-emerald-400"
  }
  if (status >= 300 && status < 400) {
    return "border-sky-500/25 bg-sky-500/12 text-sky-400"
  }
  if (status >= 400 && status < 500) {
    return "border-amber-500/25 bg-amber-500/12 text-amber-400"
  }
  return "border-rose-500/25 bg-rose-500/12 text-rose-400"
}

function formatRelativeTime(tsMs: number): string {
  if (!tsMs) return ""
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000))
  if (diffSec < 10) return "just now"
  if (diffSec < 60) return `${diffSec}s ago`
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return `${Math.floor(diffHr / 24)}d ago`
}

function formatShortUrl(raw: string): string {
  try {
    const u = new URL(raw)
    return `${u.host}${u.pathname}${u.search}`
  } catch {
    return raw
  }
}

const RequestRow = memo(function RequestRow({
  item,
  active,
  onSelect,
  onDelete,
}: {
  item: SavedRequestItem
  active: boolean
  onSelect: (item: SavedRequestItem) => void
  onDelete: (id: number) => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(item)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onSelect(item)
        }
      }}
      className={`group relative flex cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-xs transition-colors ${
        active
          ? "border-primary/30 bg-primary/10 text-foreground"
          : "border-transparent text-muted-foreground hover:bg-accent/60 hover:text-foreground"
      }`}
    >
      {active && (
        <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-primary" />
      )}
      <div className="flex min-w-0 items-center gap-2">
        <span
          className={`w-9 shrink-0 font-mono text-[10px] font-bold tracking-wide ${
            METHOD_TEXT_CLASSES[item.method] ?? "text-muted-foreground"
          }`}
        >
          {formatMethodLabel(item.method)}
        </span>
        <span className="truncate font-medium">{item.name}</span>
      </div>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={`Delete ${item.name}`}
        onClick={(e) => {
          e.stopPropagation()
          onDelete(item.id)
        }}
        className="opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
      >
        <Trash2 className="size-3" />
      </Button>
    </div>
  )
})

const CollectionGroup = memo(function CollectionGroup({
  collection,
  requests,
  activeId,
  collapsed,
  onToggle,
  onAddRequest,
  onSelect,
  onDelete,
}: {
  collection: CollectionItem
  requests: SavedRequestItem[]
  activeId: number
  collapsed: boolean
  onToggle: (id: number) => void
  onAddRequest: (collectionId: number) => void
  onSelect: (item: SavedRequestItem) => void
  onDelete: (id: number) => void
}) {
  return (
    <div className="space-y-0.5">
      <div className="group/col flex w-full items-center justify-between rounded-md px-1.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground transition-colors hover:bg-accent/40 hover:text-foreground">
        <button
          type="button"
          onClick={() => onToggle(collection.id)}
          className="flex min-w-0 flex-1 items-center gap-1 text-left"
        >
          {collapsed ? (
            <ChevronRight className="size-3.5 shrink-0" />
          ) : (
            <ChevronDown className="size-3.5 shrink-0" />
          )}
          <span className="truncate">{collection.name}</span>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            title={`New request in ${collection.name}`}
            aria-label={`New request in ${collection.name}`}
            onClick={(e) => {
              e.stopPropagation()
              onAddRequest(collection.id)
            }}
            className="inline-flex size-4 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Plus className="size-3" />
          </button>
          <span className="rounded bg-muted/70 px-1.5 py-0 font-mono text-[10px] font-medium text-muted-foreground">
            {requests.length}
          </span>
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-0.5 pl-1.5">
          {requests.map((r) => (
            <RequestRow
              key={r.id}
              item={r}
              active={activeId === r.id}
              onSelect={onSelect}
              onDelete={onDelete}
            />
          ))}
          {requests.length === 0 && (
            <p className="px-2 py-1.5 text-[11px] text-muted-foreground/70">
              Empty collection
            </p>
          )}
        </div>
      )}
    </div>
  )
})

const HistoryRow = memo(function HistoryRow({
  item,
  active,
  onSelect,
  onDelete,
}: {
  item: HistorySummaryItem
  active: boolean
  onSelect: (id: number) => void
  onDelete: (id: number) => void
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onSelect(item.id)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onSelect(item.id)
        }
      }}
      className={`group relative flex w-full cursor-pointer flex-col gap-1.5 rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
        active
          ? "border-primary/30 bg-primary/10"
          : "border-transparent hover:border-border/60 hover:bg-accent/60"
      }`}
    >
      {active && (
        <span className="absolute top-2 bottom-2 left-0 w-0.5 rounded-full bg-primary" />
      )}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`font-mono text-[10px] font-bold tracking-wide ${
            METHOD_TEXT_CLASSES[item.method] ?? "text-muted-foreground"
          }`}
        >
          {formatMethodLabel(item.method)}
        </span>

        <div className="flex items-center gap-1">
          <Badge
            variant="outline"
            className={`px-1.5 py-0 font-mono text-[10px] ${statusPillClass(
              item.status,
            )}`}
          >
            {item.status || "ERR"} · {item.durationMs}ms
          </Badge>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Delete history entry"
            onClick={(e) => {
              e.stopPropagation()
              onDelete(item.id)
            }}
            className="size-5 opacity-0 transition-opacity hover:text-destructive group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Trash2 className="size-3" />
          </Button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span
          title={item.url}
          className="min-w-0 truncate font-mono text-[11px] text-foreground/85"
        >
          {formatShortUrl(item.url)}
        </span>
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground/80">
          {formatRelativeTime(item.createdAt)}
        </span>
      </div>
    </div>
  )
})

export function StudioSidebar({
  ipcConnected,
  collections,
  requests,
  history,
  historyLoading,
  historyFetching,
  activeRequestId,
  activeHistoryId,
  onSelectRequest,
  onDeleteRequest,
  onNewRequest,
  onNewRequestInCollection,
  onOpenNewCollection,
  onSelectHistory,
  onDeleteHistory,
  onClearHistory,
  onRefreshHistory,
}: {
  ipcConnected: boolean
  collections: CollectionItem[]
  requests: SavedRequestItem[]
  history: HistorySummaryItem[]
  historyLoading: boolean
  historyFetching: boolean
  activeRequestId: number
  activeHistoryId: number | null
  onSelectRequest: (item: SavedRequestItem) => void
  onDeleteRequest: (id: number) => void
  onNewRequest: () => void
  onNewRequestInCollection: (collectionId: number) => void
  onOpenNewCollection: () => void
  onSelectHistory: (id: number) => void
  onDeleteHistory: (id: number) => void
  onClearHistory: () => void
  onRefreshHistory: () => void
}) {
  const [sidebarTab, setSidebarTab] = useState("collections")
  const [search, setSearch] = useState("")
  const [collapsedCols, setCollapsedCols] = useState<Record<number, boolean>>(
    {},
  )

  const toggleCollection = useCallback((id: number) => {
    setCollapsedCols((prev) => ({ ...prev, [id]: !prev[id] }))
  }, [])

  const handleAddRequestInCollection = useCallback(
    (collectionId: number) => {
      setCollapsedCols((prev) => ({ ...prev, [collectionId]: false }))
      onNewRequestInCollection(collectionId)
    },
    [onNewRequestInCollection],
  )

  const q = search.trim().toLowerCase()

  const groupedRequests = useMemo(() => {
    const map = new Map<number, SavedRequestItem[]>()
    for (const c of collections) {
      map.set(c.id, [])
    }
    for (const r of requests) {
      if (
        q &&
        !r.name.toLowerCase().includes(q) &&
        !r.url.toLowerCase().includes(q) &&
        !r.method.toLowerCase().includes(q)
      ) {
        continue
      }
      const bucket = map.get(r.collectionId)
      if (bucket) {
        bucket.push(r)
      } else {
        map.set(r.collectionId, [r])
      }
    }
    return map
  }, [collections, requests, q])

  const filteredHistory = useMemo(() => {
    if (!q) return history
    return history.filter(
      (h) =>
        h.url.toLowerCase().includes(q) ||
        h.method.toLowerCase().includes(q) ||
        String(h.status).includes(q),
    )
  }, [history, q])

  return (
    <aside className="flex w-76 shrink-0 flex-col border-r bg-card/25">
      <Tabs
        value={sidebarTab}
        onValueChange={setSidebarTab}
        className="flex min-h-0 flex-1 flex-col gap-0"
      >
        <div className="space-y-2 border-b p-2">
          <TabsList className="w-full">
            <TabsTrigger value="collections" className="flex-1 text-xs">
              <Layers className="size-3.5" />
              Collections
              <Badge variant="secondary" className="ml-1 px-1.5 text-[10px]">
                {requests.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger value="history" className="flex-1 text-xs">
              <HistoryIcon className="size-3.5" />
              History
              <Badge variant="secondary" className="ml-1 px-1.5 text-[10px]">
                {history.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                sidebarTab === "collections"
                  ? "Filter requests..."
                  : "Filter history..."
              }
              className="h-7 pr-7 pl-7 text-xs"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear filter"
                onClick={() => setSearch("")}
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" />
              </button>
            )}
          </div>
        </div>

        <TabsContent
          value="collections"
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="flex items-center justify-between border-b px-2.5 py-1.5">
            <Button variant="secondary" size="xs" onClick={onNewRequest}>
              <Plus className="size-3" /> New Request
            </Button>
            <Button
              variant="ghost"
              size="xs"
              onClick={onOpenNewCollection}
              disabled={!ipcConnected}
            >
              <FolderPlus className="size-3" /> Collection
            </Button>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-2.5 p-2">
              {collections.map((col) => {
                const colReqs = groupedRequests.get(col.id) ?? []
                if (q && colReqs.length === 0) return null
                return (
                  <CollectionGroup
                    key={col.id}
                    collection={col}
                    requests={colReqs}
                    activeId={activeRequestId}
                    collapsed={Boolean(collapsedCols[col.id]) && !q}
                    onToggle={toggleCollection}
                    onAddRequest={handleAddRequestInCollection}
                    onSelect={onSelectRequest}
                    onDelete={onDeleteRequest}
                  />
                )
              })}

              {collections.length === 0 && (
                <div className="flex flex-col items-center gap-1.5 px-3 py-8 text-center">
                  <Layers className="size-5 text-muted-foreground/50" />
                  <p className="text-xs text-muted-foreground">
                    {ipcConnected
                      ? "No saved requests yet."
                      : "Start via `pace run` to connect SQLite."}
                  </p>
                </div>
              )}

              {q &&
                collections.length > 0 &&
                collections.every(
                  (c) => (groupedRequests.get(c.id) ?? []).length === 0,
                ) && (
                  <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                    No requests match "{search}".
                  </p>
                )}
            </div>
          </ScrollArea>
        </TabsContent>

        <TabsContent value="history" className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b px-2.5 py-1.5">
            <span className="text-[11px] text-muted-foreground">
              {historyFetching ? "Syncing..." : "Recent requests"}
            </span>
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label="Refresh history"
                onClick={onRefreshHistory}
                disabled={!ipcConnected || historyFetching}
              >
                <RefreshCw
                  className={`size-3 ${historyFetching ? "animate-spin" : ""}`}
                />
              </Button>
              <Button
                variant="ghost"
                size="xs"
                onClick={onClearHistory}
                disabled={!ipcConnected || history.length === 0}
              >
                <Trash2 className="size-3" /> Clear
              </Button>
            </div>
          </div>

          <ScrollArea className="min-h-0 flex-1">
            <div className="space-y-1 p-2">
              {historyLoading ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin" />
                  Loading history...
                </div>
              ) : filteredHistory.length > 0 ? (
                filteredHistory.map((h) => (
                  <HistoryRow
                    key={h.id}
                    item={h}
                    active={activeHistoryId === h.id}
                    onSelect={onSelectHistory}
                    onDelete={onDeleteHistory}
                  />
                ))
              ) : (
                <div className="flex flex-col items-center gap-1.5 px-3 py-8 text-center">
                  <HistoryIcon className="size-5 text-muted-foreground/50" />
                  <p className="text-xs text-muted-foreground">
                    {q
                      ? `No history matches "${search}".`
                      : "Send a request to record history."}
                  </p>
                </div>
              )}
            </div>
          </ScrollArea>
        </TabsContent>
      </Tabs>
    </aside>
  )
}
