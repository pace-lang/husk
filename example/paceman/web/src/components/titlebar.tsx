import {
  Activity,
  Columns2,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  Rows2,
  Send,
  ShieldAlert,
  X,
} from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export type AppMode = "client" | "traffic" | "rules"

export function Titlebar({
  ipcConnected,
  sidebarOpen,
  splitLayout,
  isMaximized,
  appMode,
  activeProxyCount,
  onChangeMode,
  onToggleSidebar,
  onToggleSplit,
  onWindowAction,
}: {
  ipcConnected: boolean
  sidebarOpen: boolean
  splitLayout: "horizontal" | "vertical"
  isMaximized: boolean
  appMode: AppMode
  activeProxyCount: number
  onChangeMode: (mode: AppMode) => void
  onToggleSidebar: () => void
  onToggleSplit: () => void
  onWindowAction: (action: "minimize" | "toggle_maximize" | "close") => void
}) {
  return (
    <header
      data-husk-drag-region
      className="relative flex h-10 shrink-0 items-center justify-between border-b bg-card px-2.5 select-none"
    >
      {/* Left controls */}
      <div className="flex items-center gap-1.5">
        {appMode === "client" && (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  className={`inline-flex size-7 items-center justify-center rounded transition-colors ${
                    sidebarOpen
                      ? "bg-accent text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                  aria-label="Toggle sidebar"
                >
                  <PanelLeft className="size-3.5" />
                </button>
              }
            />
            <TooltipContent side="bottom">Toggle sidebar</TooltipContent>
          </Tooltip>
        )}

        <div className="flex items-center gap-0.5 rounded-md border border-border/60 bg-background/60 p-0.5">
          {(
            [
              { id: "client", label: "Client", icon: Send },
              { id: "traffic", label: "Traffic", icon: Activity },
              { id: "rules", label: "Rules", icon: ShieldAlert },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeMode(id)}
              className={`inline-flex h-6 items-center gap-1.5 rounded px-2 text-[11px] font-medium transition-colors ${
                appMode === id
                  ? "bg-accent text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="size-3" />
              <span>{label}</span>
              {id === "traffic" && activeProxyCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500/20 px-1 text-[10px] font-semibold text-emerald-400">
                  {activeProxyCount}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>

      {/* Centered Logo + Title */}
      <div className="pointer-events-none absolute left-1/2 hidden -translate-x-1/2 items-center gap-2 sm:flex">
        <img
          src="/paceman.png"
          alt="Paceman"
          className="size-4 rounded-sm"
        />
        <span className="text-[12.5px] font-semibold tracking-tight text-foreground">
          Paceman
        </span>
      </div>

      {/* Right controls */}
      <div className="flex items-center gap-1">
        {appMode === "client" && (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={onToggleSplit}
                  className="inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  aria-label="Toggle split layout"
                >
                  {splitLayout === "horizontal" ? (
                    <Columns2 className="size-3.5" />
                  ) : (
                    <Rows2 className="size-3.5" />
                  )}
                </button>
              }
            />
            <TooltipContent side="bottom">
              {splitLayout === "horizontal" ? "Stack vertically" : "Side by side"}
            </TooltipContent>
          </Tooltip>
        )}

        {ipcConnected && (
          <div className="ml-1 flex items-center gap-0.5 border-l border-border/70 pl-1.5">
            <button
              type="button"
              onClick={() => onWindowAction("minimize")}
              className="inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label="Minimize window"
            >
              <Minus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onWindowAction("toggle_maximize")}
              className="inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label={isMaximized ? "Restore window" : "Maximize window"}
            >
              {isMaximized ? (
                <Minimize2 className="size-3" />
              ) : (
                <Maximize2 className="size-3" />
              )}
            </button>
            <button
              type="button"
              onClick={() => onWindowAction("close")}
              className="inline-flex size-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-rose-500/90 hover:text-white"
              aria-label="Close window"
            >
              <X className="size-3.5" />
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
