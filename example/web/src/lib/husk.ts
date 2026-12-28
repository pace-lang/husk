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
  authMode?: "none" | "bearer" | "basic"
  bearerToken?: string
  basicUser?: string
  basicPass?: string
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

export type ProxyProtocol = "http" | "ws" | "tcp" | "udp"

export interface WsFrameItem {
  id: number
  eventId: number
  direction: "c2s" | "s2c" | "inject_c2s" | "inject_s2c"
  opcode: number
  payload: string
  hexPreview: string
  sizeBytes: number
  createdAt: number
}

export interface ProxyListenerItem {
  id: number
  name: string
  protocol: ProxyProtocol
  listenPort: number
  targetHost: string
  targetPort: number
  delayMs: number
  dropRatePct: number
  forceStatus: number
  createdAt: number
}

export interface ProxyListenersPayload {
  listeners: ProxyListenerItem[]
  runningIds: number[]
}

export interface ProxyEventSummary {
  id: number
  listenerId: number
  protocol: ProxyProtocol
  method: string
  path: string
  target: string
  status: number
  durationMs: number
  sizeBytes: number
  error: string
  createdAt: number
}

export interface ProxyEventDetail extends ProxyEventSummary {
  requestHeaders: Record<string, string | string[]>
  requestBody: string
  responseHeaders: Record<string, string | string[]>
  responseBody: string
  hexPreview: string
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
