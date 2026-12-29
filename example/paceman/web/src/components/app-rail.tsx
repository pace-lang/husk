import { Activity, Send, ShieldAlert } from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import type { AppMode } from "@/components/titlebar"

export function AppRail({
  appMode,
  activeProxyCount,
  onChangeMode,
}: {
  appMode: AppMode
  activeProxyCount: number
  onChangeMode: (mode: AppMode) => void
}) {
  const items: Array<{
    id: AppMode
    label: string
    icon: typeof Send
    activeBar: string
    activeBtn: string
  }> = [
    {
      id: "client",
      label: "API Client",
      icon: Send,
      activeBar: "bg-emerald-500",
      activeBtn: "bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/20",
    },
    {
      id: "traffic",
      label: "Traffic Inspector",
      icon: Activity,
      activeBar: "bg-sky-500",
      activeBtn: "bg-sky-500/15 text-sky-400 hover:bg-sky-500/20",
    },
    {
      id: "rules",
      label: "Proxy & Chaos Rules",
      icon: ShieldAlert,
      activeBar: "bg-amber-500",
      activeBtn: "bg-amber-500/15 text-amber-400 hover:bg-amber-500/20",
    },
  ]

  return (
    <aside className="flex w-12 shrink-0 flex-col items-center border-r border-border bg-card/90 py-2 select-none">
      <nav className="flex flex-col items-center gap-1.5" aria-label="Paceman modes">
        {items.map(({ id, label, icon: Icon, activeBar, activeBtn }) => {
          const active = appMode === id
          return (
            <Tooltip key={id}>
              <TooltipTrigger
                render={
                  <div className="relative flex items-center justify-center">
                    {active && (
                      <span
                        className={`absolute -left-2 h-5 w-0.5 rounded-r-full ${activeBar}`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onChangeMode(id)}
                      aria-label={label}
                      className={`relative inline-flex size-8 items-center justify-center rounded-lg transition-colors ${
                        active
                          ? activeBtn
                          : "text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      <Icon className="size-4" />
                      {id === "traffic" && activeProxyCount > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-emerald-500 px-0.5 text-[9px] font-bold text-zinc-950">
                          {activeProxyCount}
                        </span>
                      )}
                    </button>
                  </div>
                }
              />
              <TooltipContent side="right">{label}</TooltipContent>
            </Tooltip>
          )
        })}
      </nav>
    </aside>
  )
}
