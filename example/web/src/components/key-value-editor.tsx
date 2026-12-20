import { Plus, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import type { KeyValueRow } from "@/lib/husk"

export function emptyKvRow(): KeyValueRow {
  return { key: "", value: "", enabled: true }
}

export function KeyValueEditor({
  rows,
  onChange,
  keyPlaceholder = "Key",
  valuePlaceholder = "Value",
}: {
  rows: KeyValueRow[]
  onChange: (next: KeyValueRow[]) => void
  keyPlaceholder?: string
  valuePlaceholder?: string
}) {
  const updateRow = (idx: number, patch: Partial<KeyValueRow>) => {
    const next = rows.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    const last = next[next.length - 1]
    if (last && (last.key.trim() !== "" || last.value.trim() !== "")) {
      next.push(emptyKvRow())
    }
    onChange(next)
  }

  const removeRow = (idx: number) => {
    const next = rows.filter((_, i) => i !== idx)
    onChange(next.length > 0 ? next : [emptyKvRow()])
  }

  return (
    <div className="flex h-full flex-col overflow-auto">
      <div className="grid grid-cols-[28px_1fr_1fr_32px] items-center border-b bg-card/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
        <span />
        <span className="px-2">Name</span>
        <span className="px-2">Value</span>
        <span />
      </div>
      <div className="divide-y divide-border/60">
        {rows.map((row, idx) => (
          <div
            key={idx}
            className="group grid grid-cols-[28px_1fr_1fr_32px] items-center px-3 py-1 hover:bg-accent/30"
          >
            <div className="flex items-center justify-center">
              <Checkbox
                checked={row.enabled}
                onCheckedChange={(checked) =>
                  updateRow(idx, { enabled: Boolean(checked) })
                }
                aria-label={`Toggle row ${idx + 1}`}
              />
            </div>
            <Input
              value={row.key}
              onChange={(e) => updateRow(idx, { key: e.target.value })}
              placeholder={keyPlaceholder}
              className="h-7 rounded-none border-0 bg-transparent px-2 font-mono text-xs shadow-none focus-visible:ring-0 focus-visible:bg-accent/40"
            />
            <Input
              value={row.value}
              onChange={(e) => updateRow(idx, { value: e.target.value })}
              placeholder={valuePlaceholder}
              className="h-7 rounded-none border-0 border-l border-border/60 bg-transparent px-2 font-mono text-xs shadow-none focus-visible:ring-0 focus-visible:bg-accent/40"
            />
            <div className="flex items-center justify-center">
              {(row.key || row.value || rows.length > 1) && (
                <button
                  type="button"
                  onClick={() => removeRow(idx)}
                  className="inline-flex size-6 items-center justify-center rounded text-muted-foreground opacity-0 transition-opacity hover:bg-destructive/15 hover:text-destructive group-hover:opacity-100"
                  aria-label="Remove row"
                >
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <div className="px-3 py-2">
        <Button
          variant="ghost"
          size="xs"
          onClick={() => onChange([...rows, emptyKvRow()])}
          className="gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <Plus className="size-3" />
          Add row
        </Button>
      </div>
    </div>
  )
}
