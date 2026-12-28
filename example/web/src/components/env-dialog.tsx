import { Plus, Trash2 } from "lucide-react"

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

export interface EnvVarRow {
  key: string
  value: string
}

export const ENV_STORAGE_KEY = "paceman.envVars.v1"

export function loadEnvVars(): EnvVarRow[] {
  if (typeof window === "undefined") return []
  try {
    const raw = window.localStorage.getItem(ENV_STORAGE_KEY)
    if (!raw) return [{ key: "baseUrl", value: "https://httpbin.org" }]
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed)) return parsed
  } catch {
    // ignore corrupt storage
  }
  return [{ key: "baseUrl", value: "https://httpbin.org" }]
}

export function saveEnvVars(rows: EnvVarRow[]): void {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(ENV_STORAGE_KEY, JSON.stringify(rows))
  } catch {
    // ignore quota errors
  }
}

export function applyEnvVars(input: string, rows: EnvVarRow[]): string {
  if (!input || !input.includes("{{")) return input
  let out = input
  for (const row of rows) {
    const k = row.key.trim()
    if (!k) continue
    out = out.replaceAll(`{{${k}}}`, row.value)
  }
  return out
}

export function EnvVarsDialog({
  open,
  onOpenChange,
  envVars,
  onChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  envVars: EnvVarRow[]
  onChange: (next: EnvVarRow[]) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Environment Variables</DialogTitle>
          <DialogDescription>
            Reference variables in URLs, headers, params, auth, or body using{" "}
            <code className="rounded bg-accent px-1 py-0.5 font-mono text-[11px]">
              {"{{baseUrl}}"}
            </code>
            .
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-72 space-y-2 overflow-auto py-1">
          {envVars.map((row, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <Input
                value={row.key}
                onChange={(e) => {
                  const next = [...envVars]
                  next[idx] = { ...row, key: e.target.value }
                  onChange(next)
                }}
                placeholder="Variable name (e.g. baseUrl)"
                className="h-8 font-mono text-xs"
              />
              <Input
                value={row.value}
                onChange={(e) => {
                  const next = [...envVars]
                  next[idx] = { ...row, value: e.target.value }
                  onChange(next)
                }}
                placeholder="Value"
                className="h-8 font-mono text-xs"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 px-2 text-rose-400 hover:text-rose-300"
                onClick={() => onChange(envVars.filter((_, i) => i !== idx))}
                aria-label="Remove variable"
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          ))}
        </div>

        <DialogFooter className="flex items-center justify-between sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="gap-1 text-xs"
            onClick={() => onChange([...envVars, { key: "", value: "" }])}
          >
            <Plus className="size-3.5" />
            Add Variable
          </Button>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
