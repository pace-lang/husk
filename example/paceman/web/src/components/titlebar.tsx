import {
  Columns2,
  Maximize2,
  Minimize2,
  Minus,
  PanelLeft,
  Rows2,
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
  onToggleSidebar,
  onToggleSplit,
  onWindowAction,
}: {
  ipcConnected: boolean
  sidebarOpen: boolean
  splitLayout: "horizontal" | "vertical"
  isMaximized: boolean
  appMode: AppMode
  onToggleSidebar: () => void
  onToggleSplit: () => void
  onWindowAction: (action: "minimize" | "toggle_maximize" | "close") => void
}) {
  const modeLabel =
    appMode === "client" ? "Client" : appMode === "traffic" ? "Traffic" : "Rules"

  return (
    <header
      data-husk-drag-region
      className="relative flex h-10 shrink-0 items-center justify-between border-b border-border bg-card px-2.5 select-none"
    >
      {/* Left: sidebar toggle */}
      <div className="flex items-center gap-1.5">
        {appMode === "client" && (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  onClick={onToggleSidebar}
                  className={`inline-flex size-7 items-center justify-center rounded-md transition-colors ${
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
      </div>

      {/* Centered Logo + App Name */}
      <div className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center gap-2">
        <img
          src="/paceman.png"
          alt="Paceman"
          className="size-4.5 rounded-sm object-contain"
        />
        <span className="text-xs font-semibold tracking-tight text-foreground">
          Paceman{" "}
          <span className="font-normal text-muted-foreground">{modeLabel}</span>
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
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              aria-label="Minimize window"
            >
              <Minus className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onWindowAction("toggle_maximize")}
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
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
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive hover:text-white"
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
