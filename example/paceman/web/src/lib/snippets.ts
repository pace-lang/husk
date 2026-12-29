import type { ProxyEventDetail } from "@/lib/husk"

export interface DiffLine {
  type: "same" | "add" | "del"
  text: string
  oldLine?: number
  newLine?: number
}

export function computeLineDiff(oldText: string, newText: string): DiffLine[] {
  const a = oldText.split("\n")
  const b = newText.split("\n")
  const m = a.length
  const n = b.length

  // Guard against very large payloads with a simple positional diff
  if (m * n > 250000) {
    const out: DiffLine[] = []
    const maxLen = Math.max(m, n)
    for (let i = 0; i < maxLen; i++) {
      if (i < m && i < n && a[i] === b[i]) {
        out.push({ type: "same", text: a[i], oldLine: i + 1, newLine: i + 1 })
      } else {
        if (i < m) out.push({ type: "del", text: a[i], oldLine: i + 1 })
        if (i < n) out.push({ type: "add", text: b[i], newLine: i + 1 })
      }
    }
    return out
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0),
  )
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = 1 + dp[i + 1][j + 1]
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push({ type: "same", text: a[i], oldLine: i + 1, newLine: j + 1 })
      i++
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ type: "del", text: a[i], oldLine: i + 1 })
      i++
    } else {
      out.push({ type: "add", text: b[j], newLine: j + 1 })
      j++
    }
  }
  while (i < m) {
    out.push({ type: "del", text: a[i], oldLine: i + 1 })
    i++
  }
  while (j < n) {
    out.push({ type: "add", text: b[j], newLine: j + 1 })
    j++
  }
  return out
}

function buildTargetUrl(detail: ProxyEventDetail): string {
  const path = detail.path.startsWith("/") ? detail.path : `/${detail.path}`
  return detail.target.startsWith("http")
    ? `${detail.target}${path}`
    : `http://${detail.target}${path}`
}

function flatHeaders(raw: Record<string, unknown>): [string, string][] {
  const out: [string, string][] = []
  for (const [k, v] of Object.entries(raw ?? {})) {
    if (k.toLowerCase() === "host" || k.toLowerCase() === "content-length") continue
    if (Array.isArray(v)) {
      for (const item of v) out.push([k, String(item)])
    } else if (v !== null && v !== undefined) {
      out.push([k, String(v)])
    }
  }
  return out
}

export function toCurlSnippet(detail: ProxyEventDetail, bodyOverride?: string): string {
  const url = buildTargetUrl(detail)
  const parts = [`curl -X ${detail.method} '${url}'`]
  for (const [k, v] of flatHeaders(detail.requestHeaders)) {
    parts.push(`  -H '${k}: ${v.replace(/'/g, "'\\''")}'`)
  }
  const body = bodyOverride ?? detail.requestBody
  if (body && detail.method !== "GET" && detail.method !== "HEAD") {
    parts.push(`  --data-raw '${body.replace(/'/g, "'\\''")}'`)
  }
  return parts.join(" \\\n")
}

export function toFetchSnippet(detail: ProxyEventDetail, bodyOverride?: string): string {
  const url = buildTargetUrl(detail)
  const hdrs: Record<string, string> = {}
  for (const [k, v] of flatHeaders(detail.requestHeaders)) hdrs[k] = v
  const body = bodyOverride ?? detail.requestBody
  const opts: Record<string, unknown> = {
    method: detail.method,
    headers: hdrs,
  }
  if (body && detail.method !== "GET" && detail.method !== "HEAD") {
    opts.body = body
  }
  return `const res = await fetch(${JSON.stringify(url)}, ${JSON.stringify(opts, null, 2)});\nconst data = await res.text();`
}

export function toPaceHttpSnippet(detail: ProxyEventDetail, bodyOverride?: string): string {
  const url = buildTargetUrl(detail)
  const hdrs = flatHeaders(detail.requestHeaders)
  const hdrLit =
    hdrs.length > 0
      ? `{ ${hdrs.map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ")} }`
      : "{}"
  const body = bodyOverride ?? detail.requestBody
  return [
    "import std.http as http",
    "",
    `let client = http.HttpClient(http.HttpClientConfig(keepAlive: true))`,
    `let res = client.fetch(${JSON.stringify(url)}, ${JSON.stringify(detail.method)}, ${JSON.stringify(body ?? "")}, ${hdrLit}, {}, 15000)?`,
    'println("${res.status} ${res.body}")',
  ].join("\n")
}
