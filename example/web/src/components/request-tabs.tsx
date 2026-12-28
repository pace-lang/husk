import { Plus, X } from "lucide-react"

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

export interface TabBarItem {
  tabKey: string
  method: string
  name: string
  dirty: boolean
}

export function RequestTabBar({
  tabs,
  activeTabKey,
  methodColors,
  onSelectTab,
  onCloseTab,
  onNewTab,
}: {
  tabs: TabBarItem[]
  activeTabKey: string
  methodColors: Record<string, string>
  onSelectTab: (tabKey: string) => void
  onCloseTab: (tabKey: string) => void
  onNewTab: () => void
}) {
  return (
    <div className="flex h-9 shrink-0 items-center overflow-x-auto border-b bg-card/60 px-1.5">
      {tabs.map((tab) => {
        const isActive = tab.tabKey === activeTabKey
        return (
          <div
            key={tab.tabKey}
            role="tab"
            tabIndex={0}
            aria-selected={isActive}
            onClick={() => onSelectTab(tab.tabKey)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                onSelectTab(tab.tabKey)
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
              className={`shrink-0 font-mono text-[10px] font-bold ${methodColors[tab.method] ?? "text-foreground"}`}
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
                onCloseTab(tab.tabKey)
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
              onClick={onNewTab}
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
  )
}
