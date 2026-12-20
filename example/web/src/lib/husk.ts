export interface KeyValueRow {
  key: string
  value: string
  enabled: boolean
}

export interface CollectionItem {
  id: number
  name: string
  createdAt: number
}

export interface SavedRequestItem {
  id: number
  collectionId: number
  name: string
  method: string
  url: string
  headers: KeyValueRow[]
  params: KeyValueRow[]
  body: string
  updatedAt: number
}

export interface HistorySummaryItem {
  id: number
  method: string
  url: string
  status: number
  statusText: string
  durationMs: number
  sizeBytes: number
  error: string
  createdAt: number
}

export interface HistoryItem extends HistorySummaryItem {
  requestHeaders: Record<string, string>
  requestBody: string
  responseHeaders: Record<string, string | string[]>
  responseBody: string
}

export interface AppStatePayload {
  collections: CollectionItem[]
  requests: SavedRequestItem[]
  version?: string
}

export interface HttpSendResponse {
  ok: boolean
  historyId: number
  status: number
  statusText: string
  durationMs: number
  sizeBytes: number
  headers: Record<string, string | string[]>
  body: string
  error: string
}

declare global {
  interface Window {
    __huskReady?: boolean
    husk?: {
      invoke: (method: string, params?: unknown) => Promise<unknown>
      on: (event: string, fn: (payload: unknown) => void) => (() => void) | void
      once?: (event: string, fn: (payload: unknown) => void) => (() => void) | void
      off: (event: string, fn: (payload: unknown) => void) => void
    }
  }
}

export function hasHuskIpc(): boolean {
  return typeof window !== "undefined" && Boolean(window.husk?.invoke)
}

export async function invokeHusk<T>(method: string, params?: unknown): Promise<T> {
  if (!hasHuskIpc()) {
    throw new Error("Husk IPC is not available (running outside Husk WebView)")
  }
  return (await window.husk!.invoke(method, params)) as T
}

export function subscribeHuskEvent(
  event: string,
  handler: (payload: unknown) => void,
): () => void {
  if (typeof window === "undefined" || !window.husk?.on) {
    return () => {}
  }
  const unsub = window.husk.on(event, handler)
  if (typeof unsub === "function") {
    return unsub
  }
  return () => {
    window.husk?.off(event, handler)
  }
}
