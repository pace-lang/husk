import type { OfficeApp } from '~/components/app-rail';
import { Command, FolderOpen, Maximize2, Minimize2, Minus, Plus, Save, X } from '~/components/icons';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Separator } from '~/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';

export function Titlebar(props: {
  activeApp: OfficeApp;
  fileName: string;
  dirty: boolean;
  onNew: () => void;
  onOpen: () => void;
  onSave: () => void;
  onOpenPalette: () => void;
  ipcConnected: boolean;
  maximized: boolean;
  onWindowAction: (action: 'minimize' | 'toggle_maximize' | 'close') => void;
}) {
  const modeLabel = () => {
    if (props.activeApp === 'home') return 'Home';
    if (props.activeApp === 'slides') return 'Slides';
    return props.activeApp === 'docs' ? 'Docs' : 'Sheets';
  };

  return (
    <header
      data-husk-drag-region
      class="relative flex h-10 shrink-0 items-center justify-between border-b border-border bg-card px-2.5 select-none print:hidden"
    >
      {/* Left: Brand & File Actions */}
      <div class="flex items-center gap-2">
        <img src="/unipace.png" alt="UniPace" class="size-5 rounded-sm object-contain" />
        <span class="text-xs font-semibold tracking-tight text-foreground">
          UniPace <span class="font-normal text-muted-foreground">{modeLabel()}</span>
        </span>

        <Separator orientation="vertical" class="mx-1 hidden h-4 sm:block" />

        <div class="hidden items-center gap-0.5 sm:flex">
          <Tooltip>
            <TooltipTrigger
              render={(p) => (
                <Button {...p} variant="ghost" size="xs" onClick={props.onNew}>
                  <Plus class="size-3.5" />
                  <span>New</span>
                </Button>
              )}
            />
            <TooltipContent>
              New {props.activeApp === 'sheets' ? 'sheet' : props.activeApp === 'slides' ? 'deck' : 'document'} (Ctrl+N)
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={(p) => (
                <Button {...p} variant="ghost" size="xs" onClick={props.onOpen}>
                  <FolderOpen class="size-3.5" />
                  <span>Open</span>
                </Button>
              )}
            />
            <TooltipContent>Open file (Ctrl+O)</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              render={(p) => (
                <Button {...p} variant="ghost" size="xs" onClick={props.onSave}>
                  <Save class="size-3.5" />
                  <span>Save</span>
                </Button>
              )}
            />
            <TooltipContent>Save file (Ctrl+S)</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Center: File name */}
      <div class="pointer-events-none absolute left-1/2 hidden -translate-x-1/2 items-center gap-1.5 md:flex">
        <span class="max-w-72 truncate text-xs font-medium text-muted-foreground">
          {props.activeApp === 'home' ? 'Templates & Recent Files' : props.fileName}
        </span>
        {props.activeApp !== 'home' && props.dirty && (
          <Badge variant="secondary" class="h-4 px-1.5 text-[10px]">
            Edited
          </Badge>
        )}
      </div>

      {/* Right: Command Palette & Window Controls */}
      <div class="flex items-center gap-0.5">
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="xs"
                onClick={props.onOpenPalette}
                class="hidden gap-1 text-muted-foreground sm:inline-flex"
              >
                <Command class="size-3" />
                <span class="text-[11px]">Ctrl+K</span>
              </Button>
            )}
          />
          <TooltipContent>Command palette (Ctrl+K)</TooltipContent>
        </Tooltip>

        {props.ipcConnected && (
          <>
            <Separator orientation="vertical" class="mx-1 h-4" />
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => props.onWindowAction('minimize')}
              aria-label="Minimize window"
            >
              <Minus class="size-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => props.onWindowAction('toggle_maximize')}
              aria-label={props.maximized ? 'Restore window' : 'Maximize window'}
            >
              {props.maximized ? (
                <Minimize2 class="size-3" />
              ) : (
                <Maximize2 class="size-3" />
              )}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              class="hover:bg-destructive hover:text-white"
              onClick={() => props.onWindowAction('close')}
              aria-label="Close window"
            >
              <X class="size-3.5" />
            </Button>
          </>
        )}
      </div>
    </header>
  );
}
