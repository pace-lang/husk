import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import {
  Download,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Upload,
  X,
} from "lucide-react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

import { KeyValueEditor, emptyKvRow } from "@/components/key-value-editor"
import { ResponseViewer } from "@/components/response-viewer"
import { RulesPanel } from "@/components/rules-panel"
import { StudioSidebar } from "@/components/sidebar"
import { Titlebar, type AppMode } from "@/components/titlebar"
import { TrafficPanel } from "@/components/traffic-panel"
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
import { Textarea } from "@/components/ui/textarea"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  hasHuskIpc,
  invokeHusk,
  subscribeHuskEvent,
  type AppStatePayload,
  type CollectionItem,
  type HistoryItem,
  type HistorySummaryItem,
  type HttpSendResponse,
  type KeyValueRow,
  type ProxyEventDetail,
  type ProxyEventSummary,
  type ProxyListenerItem,
  type ProxyListenersPayload,
  type ProxyProtocol,
  type SavedRequestItem,
} from "@/lib/husk"

export const Route = createFileRoute("/")({ component: PacemanApp })

const HTTP_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const

const METHOD_COLORS: Record<string, string> = {
  GET: "text-emerald-400",
  POST: "text-amber-400",
  PUT: "text-sky-400",
  PATCH: "text-violet-400",
  DELETE: "text-rose-400",
  HEAD: "text-cyan-400",
  OPTIONS: "text-muted-foreground",
}

const QUERY_KEYS = {
  appState: ["husk", "app-state"] as const,
  history: ["husk", "history"] as const,
}

type RequestSectionTab = "params" | "body" | "headers" | "auth"
type AuthMode = "none" | "bearer" | "basic"

interface RequestTabState {
  tabKey: string
  id: number
  historyId: number | null
  collectionId: number
  name: string
  method: string
  url: string
  headers: KeyValueRow[]
  params: KeyValueRow[]
  body: string
  reqTab: RequestSectionTab
  dirty: boolean
  authMode: AuthMode
  bearerToken: string
  basicUser: string
  basicPass: string
  response: HttpSendResponse | null
  isSending: boolean
}

let tabCounter = 1
function nextTabKey(): string {
  return `tab-${tabCounter++}`
}

function getDefaultCollectionId(collections: CollectionItem[]): number {
  const untitled = collections.find(
    (c) => c.name.trim().toLowerCase() === "untitled collection",
  )
  return untitled?.id ?? 0
}

function createBlankTab(collectionId: number): RequestTabState {
  return {
    tabKey: nextTabKey(),
    id: 0,
    historyId: null,
    collectionId,
    name: "Untitled Request",
    method: "GET",
    url: "",
    headers: [
      { key: "Accept", value: "application/json", enabled: true },
      emptyKvRow(),
    ],
    params: [emptyKvRow()],
    body: "",
    reqTab: "params",
    dirty: false,
    authMode: "none",
    bearerToken: "",
    basicUser: "",
    basicPass: "",
    response: null,
    isSending: false,
  }
}

function countActiveRows(rows: KeyValueRow[]): number {
  return rows.filter((r) => r.enabled && r.key.trim() !== "").length
}

function encodeBase64Utf8(value: string): string {
  const bytes = new TextEncoder().encode(value)
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function PacemanApp() {
  const queryClient = useQueryClient()
  const initializedRef = useRef(false)

  const [ipcConnected, setIpcConnected] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [splitLayout, setSplitLayout] = useState<"horizontal" | "vertical">(
    "horizontal",
  )
  const [isMaximized, setIsMaximized] = useState(true)
  const [statusNote, setStatusNote] = useState("Ready")
  const [copied, setCopied] = useState(false)

  // Multi-tab state
  const [tabs, setTabs] = useState<RequestTabState[]>(() => [
    {
      ...createBlankTab(1),
      url: "https://httpbin.org/get",
    },
  ])
  const [activeTabKey, setActiveTabKey] = useState<string>(
    () => tabs[0].tabKey,
  )

  const activeTab = useMemo(
    () => tabs.find((t) => t.tabKey === activeTabKey) ?? tabs[0],
    [tabs, activeTabKey],
  )

  const updateTab = useCallback(
    (tabKey: string, patch: Partial<RequestTabState>) => {
      setTabs((prev) =>
        prev.map((t) => (t.tabKey === tabKey ? { ...t, ...patch } : t)),
      )
    },
    [],
  )

  const updateActiveTab = useCallback(
    (patch: Partial<RequestTabState>) => {
      if (!activeTab) return
      updateTab(activeTab.tabKey, patch)
    },
    [activeTab, updateTab],
  )

  // New collection dialog
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false)
  const [newCollectionName, setNewCollectionName] = useState("")

  // App mode & WireTap proxy state
  const [appMode, setAppMode] = useState<AppMode>("client")
  const [proxyListeners, setProxyListeners] = useState<ProxyListenerItem[]>([])
  const [runningListenerIds, setRunningListenerIds] = useState<Set<number>>(
    () => new Set(),
  )
  const [proxyEvents, setProxyEvents] = useState<ProxyEventSummary[]>([])

  const refreshListeners = useCallback(async () => {
    if (!hasHuskIpc()) return
    try {
      const data = await invokeHusk<ProxyListenersPayload>(
        "proxy_listListeners",
      )
      setProxyListeners(data.listeners ?? [])
      setRunningListenerIds(new Set(data.runningIds ?? []))
    } catch {
      // ignore when outside Husk
    }
  }, [])

  const refreshProxyEvents = useCallback(
    async (filterText = "", protocol = "all") => {
      if (!hasHuskIpc()) return
      try {
        const list = await invokeHusk<ProxyEventSummary[]>("proxy_listEvents", {
          filterText,
          protocol,
          limit: 200,
        })
        setProxyEvents(list ?? [])
      } catch {
        // ignore
      }
    },
    [],
  )

  useEffect(() => {
    if (!ipcConnected) return
    void refreshListeners()
    void refreshProxyEvents()
    return subscribeHuskEvent("proxy:event", (payload) => {
      const ev = payload as ProxyEventSummary
      if (!ev || typeof ev !== "object") return
      setProxyEvents((prev) => [ev, ...prev].slice(0, 500))
    })
  }, [ipcConnected, refreshListeners, refreshProxyEvents])

  const handleSaveListener = useCallback(
    async (payload: {
      id: number
      name: string
      protocol: ProxyProtocol
      listenPort: number
      targetHost: string
      targetPort: number
      delayMs: number
      dropRatePct: number
      forceStatus: number
    }) => {
      await invokeHusk("proxy_saveListener", payload)
      await refreshListeners()
      setStatusNote(`Saved proxy listener "${payload.name}"`)
    },
    [refreshListeners],
  )

  const handleDeleteListener = useCallback(
    async (id: number) => {
      await invokeHusk("proxy_deleteListener", { id })
      await refreshListeners()
      setStatusNote("Deleted proxy listener")
    },
    [refreshListeners],
  )

  const handleToggleListener = useCallback(
    async (listener: ProxyListenerItem) => {
      const isActive = runningListenerIds.has(listener.id)
      if (isActive) {
        await invokeHusk("proxy_stopListener", { id: listener.id })
        setStatusNote(`Stopped proxy "${listener.name}"`)
      } else {
        await invokeHusk("proxy_startListener", {
          id: listener.id,
          protocol: listener.protocol,
          listenPort: listener.listenPort,
          targetHost: listener.targetHost,
          targetPort: listener.targetPort,
          delayMs: listener.delayMs,
          dropRatePct: listener.dropRatePct,
          forceStatus: listener.forceStatus,
        })
        setStatusNote(
          `Listening on 127.0.0.1:${listener.listenPort} → ${listener.targetHost}:${listener.targetPort}`,
        )
      }
      await refreshListeners()
    },
    [runningListenerIds, refreshListeners],
  )

  const handleUpdateChaos = useCallback(
    async (
      id: number,
      delayMs: number,
      dropRatePct: number,
      forceStatus: number,
    ) => {
      await invokeHusk("proxy_updateChaos", {
        id,
        delayMs,
        dropRatePct,
        forceStatus,
      })
      await refreshListeners()
      setStatusNote("Applied live chaos rules")
    },
    [refreshListeners],
  )

  const handleClearProxyEvents = useCallback(() => {
    void invokeHusk("proxy_clearEvents").then(() => {
      setProxyEvents([])
      setStatusNote("Cleared captured traffic")
    })
  }, [])

  // Subscribe to Husk native events
  useEffect(() => {
    setIpcConnected(hasHuskIpc())

    const unsub = subscribeHuskEvent("request:completed", () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.history })
    })

    return unsub
  }, [queryClient])

  const appStateQuery = useQuery({
    queryKey: QUERY_KEYS.appState,
    queryFn: () => invokeHusk<AppStatePayload>("app_getState"),
    enabled: ipcConnected,
  })

  const historyQuery = useQuery({
    queryKey: QUERY_KEYS.history,
    queryFn: () =>
      invokeHusk<HistorySummaryItem[]>("history_list", { limit: 60 }),
    enabled: ipcConnected,
  })

  const collections = appStateQuery.data?.collections ?? []
  const requests = appStateQuery.data?.requests ?? []
  const appVersion = appStateQuery.data?.version ?? ""
  const history = historyQuery.data ?? []

  const handleOpenCapturedInClient = useCallback(
    (detail: ProxyEventDetail) => {
      const fullUrl = detail.target.startsWith("http")
        ? `${detail.target}${detail.path}`
        : `http://${detail.target}${detail.path}`
      const hdrRows: KeyValueRow[] = Object.entries(
        detail.requestHeaders ?? {},
      ).map(([k, v]) => ({
        key: k,
        value: Array.isArray(v) ? v.join(", ") : String(v),
        enabled: true,
      }))
      hdrRows.push(emptyKvRow())
      const next: RequestTabState = {
        ...createBlankTab(getDefaultCollectionId(collections)),
        name: `${detail.method} ${detail.path}`,
        method: detail.method,
        url: fullUrl,
        headers: hdrRows,
        body: detail.requestBody ?? "",
        reqTab: detail.requestBody?.trim() ? "body" : "headers",
        dirty: true,
      }
      setTabs((prev) => [...prev, next])
      setActiveTabKey(next.tabKey)
      setAppMode("client")
      setStatusNote(`Loaded captured ${detail.method} ${detail.path} into Client`)
    },
    [collections],
  )

  // Open first saved request once on initial load
  useEffect(() => {
    if (!initializedRef.current && requests.length > 0) {
      initializedRef.current = true
      const first = requests[0]
      const initialTab: RequestTabState = {
        ...createBlankTab(first.collectionId),
        id: first.id,
        name: first.name,
        method: first.method,
        url: first.url,
        headers: [...(first.headers ?? []), emptyKvRow()],
        params: [...(first.params ?? []), emptyKvRow()],
        body: first.body ?? "",
        reqTab: first.body?.trim() ? "body" : "params",
      }
      setTabs([initialTab])
      setActiveTabKey(initialTab.tabKey)
    }
  }, [requests])

  const saveMutation = useMutation({
    mutationFn: (tab: RequestTabState) =>
      invokeHusk<{ id: number; collectionId: number }>("request_save", {
        id: tab.id,
        collectionId:
          tab.collectionId > 0
            ? tab.collectionId
            : getDefaultCollectionId(collections),
        name: tab.name.trim() || "Untitled Request",
        method: tab.method,
        url: tab.url.trim(),
        headers: tab.headers.filter((r) => r.key.trim() !== ""),
        params: tab.params.filter((r) => r.key.trim() !== ""),
        body: tab.body,
      }),
    onSuccess: (res, tab) => {
      updateTab(tab.tabKey, {
        id: res.id,
        collectionId: res.collectionId ?? tab.collectionId,
        dirty: false,
      })
      setStatusNote(`Saved "${tab.name.trim() || "Untitled Request"}"`)
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appState })
    },
    onError: (err) => {
      setStatusNote(err instanceof Error ? err.message : String(err))
    },
  })

  const deleteRequestMutation = useMutation({
    mutationFn: (id: number) => invokeHusk("request_delete", { id }),
    onSuccess: (_res, id) => {
      setTabs((prev) =>
        prev.map((t) => (t.id === id ? { ...t, id: 0, dirty: true } : t)),
      )
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appState })
    },
  })

  const createCollectionMutation = useMutation({
    mutationFn: (name: string) =>
      invokeHusk<CollectionItem>("collection_create", { name }),
    onSuccess: (col) => {
      updateActiveTab({ collectionId: col.id })
      setNewCollectionName("")
      setCollectionDialogOpen(false)
      setStatusNote(`Created collection "${col.name}"`)
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appState })
    },
  })

  const deleteHistoryMutation = useMutation({
    mutationFn: (id: number) => invokeHusk("history_delete", { id }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.history })
    },
  })

  const clearHistoryMutation = useMutation({
    mutationFn: () => invokeHusk("history_clear"),
    onSuccess: () => {
      setStatusNote("History cleared")
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.history })
    },
  })

  const handleNewTab = useCallback(
    (collectionId?: number) => {
      const targetCollectionId =
        collectionId && collectionId > 0
          ? collectionId
          : getDefaultCollectionId(collections)
      const newTab = createBlankTab(targetCollectionId)
      setTabs((prev) => [...prev, newTab])
      setActiveTabKey(newTab.tabKey)
    },
    [collections],
  )

  const handleNewRequestInCollection = useCallback(
    (collectionId: number) => {
      handleNewTab(collectionId)
    },
    [handleNewTab],
  )

  const handleCloseTab = useCallback(
    (tabKey: string) => {
      const target = tabs.find((t) => t.tabKey === tabKey)
      if (target?.dirty) {
        const label = target.name.trim() || "Untitled Request"
        const confirmed = window.confirm(
          `Discard unsaved changes to "${label}"?`,
        )
        if (!confirmed) return
      }
      setTabs((prev) => {
        if (prev.length === 1) {
          const fresh = createBlankTab(getDefaultCollectionId(collections))
          setActiveTabKey(fresh.tabKey)
          return [fresh]
        }
        const idx = prev.findIndex((t) => t.tabKey === tabKey)
        const next = prev.filter((t) => t.tabKey !== tabKey)
        if (tabKey === activeTabKey) {
          const fallback = next[Math.max(0, idx - 1)] ?? next[0]
          if (fallback) setActiveTabKey(fallback.tabKey)
        }
        return next
      })
    },
    [activeTabKey, collections],
  )

  const handleSelectRequest = useCallback(
    (item: SavedRequestItem) => {
      const existing = tabs.find((t) => t.id === item.id)
      if (existing) {
        setActiveTabKey(existing.tabKey)
        return
      }
      const newTab: RequestTabState = {
        ...createBlankTab(item.collectionId),
        id: item.id,
        name: item.name,
        method: item.method,
        url: item.url,
        headers: [...(item.headers ?? []), emptyKvRow()],
        params: [...(item.params ?? []), emptyKvRow()],
        body: item.body ?? "",
        reqTab: item.body?.trim() ? "body" : "params",
      }
      setTabs((prev) => [...prev, newTab])
      setActiveTabKey(newTab.tabKey)
    },
    [tabs],
  )

  const handleSelectHistory = useCallback(
    async (id: number) => {
      const existing = tabs.find((t) => t.historyId === id)
      if (existing) {
        setActiveTabKey(existing.tabKey)
        return
      }
      try {
        const item = await queryClient.fetchQuery({
          queryKey: ["husk", "history-item", id],
          queryFn: () => invokeHusk<HistoryItem>("history_get", { id }),
        })
        const headerRows = Object.entries(item.requestHeaders ?? {}).map(
          ([key, value]) => ({ key, value, enabled: true }),
        )
        const newTab: RequestTabState = {
          ...createBlankTab(getDefaultCollectionId(collections)),
          historyId: item.id,
          name: `${item.method} History`,
          method: item.method,
          url: item.url,
          headers: [...headerRows, emptyKvRow()],
          body: item.requestBody ?? "",
          response: {
            ok: !item.error,
            historyId: item.id,
            status: item.status,
            statusText: item.statusText,
            durationMs: item.durationMs,
            sizeBytes: item.sizeBytes,
            headers: item.responseHeaders ?? {},
            body: item.responseBody ?? "",
            error: item.error ?? "",
          },
        }
        setTabs((prev) => [...prev, newTab])
        setActiveTabKey(newTab.tabKey)
      } catch (err) {
        setStatusNote(err instanceof Error ? err.message : String(err))
      }
    },
    [collections, queryClient, tabs],
  )

  const handleSend = useCallback(async () => {
    if (!activeTab) return
    const trimmedUrl = activeTab.url.trim()
    if (!trimmedUrl) {
      setStatusNote("Enter a request URL first")
      return
    }
    if (!hasHuskIpc()) {
      setStatusNote("IPC not available in browser preview")
      return
    }

    const effectiveHeaders = [...activeTab.headers]
    const hasAuthHeader = effectiveHeaders.some(
      (r) => r.enabled && r.key.trim().toLowerCase() === "authorization",
    )
    if (!hasAuthHeader) {
      if (activeTab.authMode === "bearer" && activeTab.bearerToken.trim()) {
        effectiveHeaders.push({
          key: "Authorization",
          value: `Bearer ${activeTab.bearerToken.trim()}`,
          enabled: true,
        })
      } else if (
        activeTab.authMode === "basic" &&
        (activeTab.basicUser || activeTab.basicPass)
      ) {
        effectiveHeaders.push({
          key: "Authorization",
          value: `Basic ${encodeBase64Utf8(`${activeTab.basicUser}:${activeTab.basicPass}`)}`,
          enabled: true,
        })
      }
    }

    const targetTabKey = activeTab.tabKey
    updateTab(targetTabKey, { isSending: true })
    setStatusNote(`Sending ${activeTab.method} ${trimmedUrl}…`)
    try {
      const res = await invokeHusk<HttpSendResponse>("http_send", {
        method: activeTab.method,
        url: trimmedUrl,
        headers: effectiveHeaders.filter((r) => r.key.trim() !== ""),
        query: activeTab.params.filter((r) => r.key.trim() !== ""),
        body: activeTab.body,
        timeoutMs: 15000,
      })
      updateTab(targetTabKey, { response: res })
      setStatusNote(
        res.error
          ? `Error: ${res.error}`
          : `${res.status} ${res.statusText} · ${res.durationMs}ms`,
      )
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err))
    } finally {
      updateTab(targetTabKey, { isSending: false })
    }
  }, [activeTab, updateTab])

  const handlePrettifyBody = () => {
    const trimmed = activeTab.body.trim()
    if (!trimmed) return
    try {
      updateActiveTab({
        body: JSON.stringify(JSON.parse(trimmed), null, 2),
        dirty: true,
      })
      setStatusNote("Formatted JSON body")
    } catch {
      setStatusNote("Body is not valid JSON")
    }
  }

  const handleExport = async () => {
    try {
      const res = await invokeHusk<{ cancelled: boolean; path?: string }>(
        "export_requests",
      )
      if (!res.cancelled && res.path) {
        setStatusNote(`Exported to ${res.path}`)
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err))
    }
  }

  const handleImport = async () => {
    try {
      const res = await invokeHusk<{
        cancelled: boolean
        path?: string
        data?: {
          collections?: CollectionItem[]
          requests?: SavedRequestItem[]
        }
      }>("import_requests")
      if (!res.cancelled && res.data?.requests?.length) {
        const colIdMap = new Map<number, number>()
        for (const col of res.data.collections ?? []) {
          const created = await invokeHusk<CollectionItem>(
            "collection_create",
            { name: col.name || "Imported Collection" },
          )
          colIdMap.set(col.id, created.id)
        }
        const fallbackColId = getDefaultCollectionId(collections)
        for (const r of res.data.requests) {
          await invokeHusk("request_save", {
            id: 0,
            collectionId: colIdMap.get(r.collectionId) ?? fallbackColId,
            name: r.name || "Imported Request",
            method: r.method || "GET",
            url: r.url || "",
            headers: r.headers ?? [],
            params: r.params ?? [],
            body: r.body ?? "",
          })
        }
        setStatusNote(`Imported ${res.data.requests.length} request(s)`)
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.appState })
      }
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : String(err))
    }
  }

  const handleCopyBody = async () => {
    if (!activeTab.response?.body) return
    try {
      if (hasHuskIpc()) {
        await invokeHusk("clipboard_copy", activeTab.response.body)
      } else {
        await navigator.clipboard.writeText(activeTab.response.body)
      }
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      setStatusNote("Failed to copy response body")
    }
  }

  const handleWindowAction = async (
    action: "minimize" | "toggle_maximize" | "close",
  ) => {
    try {
      const res = await invokeHusk<{ maximized?: boolean }>("window_action", {
        action,
      })
      if (typeof res?.maximized === "boolean") {
        setIsMaximized(res.maximized)
      }
    } catch {
      // ignore
    }
  }

  // Keyboard shortcuts: Ctrl/Cmd+Enter to Send, Ctrl/Cmd+S to Save, Ctrl/Cmd+T for New Tab
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault()
        void handleSend()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault()
        if (ipcConnected && activeTab && !saveMutation.isPending) {
          saveMutation.mutate(activeTab)
        }
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "t") {
        e.preventDefault()
        handleNewTab()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [activeTab, handleNewTab, handleSend, ipcConnected, saveMutation])

  const activeParamsCount = useMemo(
    () => countActiveRows(activeTab.params),
    [activeTab.params],
  )
  const activeHeadersCount = useMemo(
    () => countActiveRows(activeTab.headers),
    [activeTab.headers],
  )

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* Bruno-style frameless titlebar with centered Paceman logo */}
      <Titlebar
        ipcConnected={ipcConnected}
        sidebarOpen={sidebarOpen}
        splitLayout={splitLayout}
        isMaximized={isMaximized}
        appMode={appMode}
        activeProxyCount={runningListenerIds.size}
        onChangeMode={setAppMode}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleSplit={() =>
          setSplitLayout((l) => (l === "horizontal" ? "vertical" : "horizontal"))
        }
        onWindowAction={handleWindowAction}
      />

      {/* Main Workspace */}
      {appMode === "traffic" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <TrafficPanel
            ipcConnected={ipcConnected}
            listeners={proxyListeners}
            runningIds={runningListenerIds}
            events={proxyEvents}
            onToggleListener={(l) => void handleToggleListener(l)}
            onRefreshEvents={(ft, proto) => void refreshProxyEvents(ft, proto)}
            onClearEvents={handleClearProxyEvents}
            onOpenInClient={handleOpenCapturedInClient}
            onGoToRules={() => setAppMode("rules")}
          />
        </div>
      ) : appMode === "rules" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <RulesPanel
            listeners={proxyListeners}
            runningIds={runningListenerIds}
            onSaveListener={handleSaveListener}
            onDeleteListener={handleDeleteListener}
            onToggleListener={handleToggleListener}
            onUpdateChaos={handleUpdateChaos}
          />
        </div>
      ) : (
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {sidebarOpen && (
          <StudioSidebar
            ipcConnected={ipcConnected}
            collections={collections}
            requests={requests}
            history={history}
            historyLoading={historyQuery.isLoading}
            historyFetching={historyQuery.isFetching}
            activeRequestId={activeTab.id}
            activeHistoryId={activeTab.historyId}
            onSelectRequest={handleSelectRequest}
            onDeleteRequest={(id) => deleteRequestMutation.mutate(id)}
            onNewRequest={() => handleNewTab()}
            onNewRequestInCollection={handleNewRequestInCollection}
            onOpenNewCollection={() => setCollectionDialogOpen(true)}
            onSelectHistory={(id) => void handleSelectHistory(id)}
            onDeleteHistory={(id) => deleteHistoryMutation.mutate(id)}
            onRefreshHistory={() => void historyQuery.refetch()}
            onClearHistory={() => clearHistoryMutation.mutate()}
          />
        )}

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
          {/* Multi-tab Request Bar */}
          <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b bg-card/60 px-1.5">
            {tabs.map((tab) => {
              const isActive = tab.tabKey === activeTab.tabKey
              return (
                <div
                  key={tab.tabKey}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isActive}
                  onClick={() => setActiveTabKey(tab.tabKey)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      setActiveTabKey(tab.tabKey)
                    }
                  }}
                  className={`group relative flex h-full max-w-50 shrink-0 cursor-pointer items-center gap-1.5 border-r border-border/50 px-2.5 text-xs transition-colors ${
                    isActive
                      ? "bg-background text-foreground"
                      : "text-muted-foreground hover:bg-accent/40 hover:text-foreground"
                  }`}
                >
                  {isActive && (
                    <span className="absolute right-0 bottom-0 left-0 h-0.5 bg-primary" />
                  )}
                  <span
                    className={`shrink-0 font-mono text-[10px] font-bold ${METHOD_COLORS[tab.method] ?? "text-foreground"}`}
                  >
                    {tab.method}
                  </span>
                  <span className="truncate font-medium">
                    {tab.name.trim() || "Untitled Request"}
                  </span>
                  {tab.dirty && (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-primary"
                      title="Unsaved changes"
                    />
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleCloseTab(tab.tabKey)
                    }}
                    className="ml-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded opacity-0 transition-opacity hover:bg-accent group-hover:opacity-100"
                    aria-label="Close tab"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )
            })}

            <Tooltip>
              <TooltipTrigger
                render={
                  <button
                    type="button"
                    onClick={() => handleNewTab()}
                    className="ml-1 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                    aria-label="New tab"
                  >
                    <Plus className="size-3.5" />
                  </button>
                }
              />
              <TooltipContent side="bottom">New tab (Ctrl+T)</TooltipContent>
            </Tooltip>
          </div>

          {/* Request Name Bar */}
          <div className="flex h-8 shrink-0 items-center justify-between gap-3 border-b bg-card/30 px-3">
            <input
              value={activeTab.name}
              onChange={(e) =>
                updateActiveTab({ name: e.target.value, dirty: true })
              }
              aria-label="Request name"
              className="w-64 bg-transparent text-xs font-medium text-foreground outline-none placeholder:text-muted-foreground"
              placeholder="Untitled Request"
            />
          </div>

          {/* Integrated URL Bar */}
          <div className="flex shrink-0 items-center gap-2 border-b px-3 py-2.5">
            <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-md border border-input bg-card transition-colors focus-within:border-primary/70">
              <Select
                value={activeTab.method}
                onValueChange={(v) => {
                  if (v) updateActiveTab({ method: v, dirty: true })
                }}
              >
                <SelectTrigger className="h-9 w-26 shrink-0 rounded-none border-0 border-r border-border bg-transparent font-mono text-xs font-bold shadow-none focus:ring-0">
                  <SelectValue>
                    <span className={METHOD_COLORS[activeTab.method] ?? ""}>
                      {activeTab.method}
                    </span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {HTTP_METHODS.map((m) => (
                    <SelectItem
                      key={m}
                      value={m}
                      className="font-mono text-xs font-bold"
                    >
                      <span className={METHOD_COLORS[m] ?? ""}>{m}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Input
                value={activeTab.url}
                onChange={(e) =>
                  updateActiveTab({ url: e.target.value, dirty: true })
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault()
                    void handleSend()
                  }
                }}
                placeholder="https://api.example.com/v1/resource"
                className="h-9 flex-1 rounded-none border-0 bg-transparent px-3 font-mono text-xs shadow-none focus-visible:ring-0"
              />

              <Tooltip>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      onClick={() => saveMutation.mutate(activeTab)}
                      disabled={!ipcConnected || saveMutation.isPending}
                      className="inline-flex size-9 shrink-0 items-center justify-center border-l border-border/60 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
                      aria-label="Save request"
                    >
                      {saveMutation.isPending ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        <Save className="size-3.5" />
                      )}
                    </button>
                  }
                />
                <TooltipContent side="bottom">Save (Ctrl+S)</TooltipContent>
              </Tooltip>
            </div>

            <Button
              onClick={() => void handleSend()}
              disabled={activeTab.isSending || !activeTab.url.trim()}
              className="h-9 shrink-0 gap-1.5 bg-primary px-5 text-xs font-semibold text-primary-foreground shadow-sm hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {activeTab.isSending ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Send className="size-3.5" />
              )}
              Send
            </Button>
          </div>

          {/* Request / Response Split Husk */}
          <div
            className={`grid min-h-0 flex-1 overflow-hidden ${
              splitLayout === "horizontal"
                ? "grid-cols-2 divide-x divide-border"
                : "grid-rows-2 divide-y divide-border"
            }`}
          >
            {/* Request Editor Husk */}
            <div className="flex min-h-0 min-w-0 flex-col bg-background">
              <div className="flex h-10 shrink-0 items-center justify-between border-b px-3">
                <div className="flex h-full items-center gap-4">
                  {(
                    [
                      {
                        id: "params",
                        label: "Params",
                        count: activeParamsCount,
                        dot: false,
                      },
                      {
                        id: "body",
                        label: "Body",
                        count: 0,
                        dot: activeTab.body.trim().length > 0,
                      },
                      {
                        id: "headers",
                        label: "Headers",
                        count: activeHeadersCount,
                        dot: false,
                      },
                      {
                        id: "auth",
                        label: "Auth",
                        count: 0,
                        dot: activeTab.authMode !== "none",
                      },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updateActiveTab({ reqTab: t.id })}
                      className={`relative flex h-full items-center gap-1.5 text-xs font-medium transition-colors ${
                        activeTab.reqTab === t.id
                          ? "text-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {t.label}
                      {t.count > 0 && (
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          {t.count}
                        </span>
                      )}
                      {t.dot && (
                        <span className="size-1.5 rounded-full bg-primary" />
                      )}
                      {activeTab.reqTab === t.id && (
                        <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-primary" />
                      )}
                    </button>
                  ))}
                </div>

                {activeTab.reqTab === "body" && (
                  <button
                    type="button"
                    onClick={handlePrettifyBody}
                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10"
                  >
                    <Sparkles className="size-3" />
                    Prettify
                  </button>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-auto">
                {activeTab.reqTab === "params" && (
                  <KeyValueEditor
                    rows={activeTab.params}
                    onChange={(next) =>
                      updateActiveTab({ params: next, dirty: true })
                    }
                    keyPlaceholder="Param name"
                    valuePlaceholder="Value"
                  />
                )}

                {activeTab.reqTab === "headers" && (
                  <KeyValueEditor
                    rows={activeTab.headers}
                    onChange={(next) =>
                      updateActiveTab({ headers: next, dirty: true })
                    }
                    keyPlaceholder="Header name"
                    valuePlaceholder="Value"
                  />
                )}

                {activeTab.reqTab === "body" && (
                  <Textarea
                    value={activeTab.body}
                    onChange={(e) =>
                      updateActiveTab({ body: e.target.value, dirty: true })
                    }
                    placeholder={'{\n  "key": "value"\n}'}
                    spellCheck={false}
                    className="h-full min-h-full w-full resize-none rounded-none border-0 bg-transparent p-4 font-mono text-[12.5px] leading-[1.6] shadow-none focus-visible:ring-0"
                  />
                )}

                {activeTab.reqTab === "auth" && (
                  <div className="space-y-4 p-4">
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-medium text-muted-foreground">
                        Authentication Type
                      </label>
                      <Select
                        value={activeTab.authMode}
                        onValueChange={(v) => {
                          if (v) {
                            updateActiveTab({ authMode: v as AuthMode })
                          }
                        }}
                      >
                        <SelectTrigger className="h-8 w-52 bg-card text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Auth</SelectItem>
                          <SelectItem value="bearer">Bearer Token</SelectItem>
                          <SelectItem value="basic">Basic Auth</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {activeTab.authMode === "bearer" && (
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-medium text-muted-foreground">
                          Token
                        </label>
                        <Input
                          type="password"
                          value={activeTab.bearerToken}
                          onChange={(e) =>
                            updateActiveTab({ bearerToken: e.target.value })
                          }
                          placeholder="Paste Bearer token"
                          className="h-8 bg-card font-mono text-xs"
                        />
                        <p className="text-[11px] text-muted-foreground">
                          Sends{" "}
                          <code className="text-foreground/80">
                            Authorization: Bearer &lt;token&gt;
                          </code>{" "}
                          header automatically.
                        </p>
                      </div>
                    )}

                    {activeTab.authMode === "basic" && (
                      <div className="grid max-w-md gap-3">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-muted-foreground">
                            Username
                          </label>
                          <Input
                            value={activeTab.basicUser}
                            onChange={(e) =>
                              updateActiveTab({ basicUser: e.target.value })
                            }
                            placeholder="Username"
                            className="h-8 bg-card font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-medium text-muted-foreground">
                            Password
                          </label>
                          <Input
                            type="password"
                            value={activeTab.basicPass}
                            onChange={(e) =>
                              updateActiveTab({ basicPass: e.target.value })
                            }
                            placeholder="Password"
                            className="h-8 bg-card font-mono text-xs"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Response Viewer Husk */}
            <ResponseViewer
              response={activeTab.response}
              isSending={activeTab.isSending}
              copied={copied}
              onCopy={() => void handleCopyBody()}
            />
          </div>
        </main>
      </div>
      )}

      {/* Bottom Status Bar */}
      <footer className="flex h-7 shrink-0 items-center justify-between border-t bg-card px-3 text-[11px] text-muted-foreground select-none">
        <span className="truncate">{statusNote}</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => void handleImport()}
            disabled={!ipcConnected}
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground disabled:opacity-40"
          >
            <Upload className="size-3" />
            Import
          </button>
          <button
            type="button"
            onClick={() => void handleExport()}
            disabled={!ipcConnected}
            className="inline-flex items-center gap-1 transition-colors hover:text-foreground disabled:opacity-40"
          >
            <Download className="size-3" />
            Export
          </button>
          <span className="border-l border-border/70 pl-3 font-mono text-[10px]">
            {appVersion ? `Paceman v${appVersion}` : "Paceman"}
          </span>
        </div>
      </footer>

      {/* New Collection Dialog */}
      <Dialog
        open={collectionDialogOpen}
        onOpenChange={setCollectionDialogOpen}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>New Collection</DialogTitle>
            <DialogDescription>
              Organize your saved API requests into a collection.
            </DialogDescription>
          </DialogHeader>
          <Input
            value={newCollectionName}
            onChange={(e) => setNewCollectionName(e.target.value)}
            placeholder="e.g. Auth APIs"
            onKeyDown={(e) => {
              if (e.key === "Enter" && newCollectionName.trim()) {
                createCollectionMutation.mutate(newCollectionName.trim())
              }
            }}
          />
          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCollectionDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={
                !newCollectionName.trim() || createCollectionMutation.isPending
              }
              onClick={() =>
                createCollectionMutation.mutate(newCollectionName.trim())
              }
            >
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
