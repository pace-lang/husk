import { FileText, Home, Moon, Presentation, Sun, Table2 } from '~/components/icons';
import { Button } from '~/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';

export type OfficeApp = 'home' | 'docs' | 'sheets' | 'slides';

export function AppRail(props: {
  activeApp: OfficeApp;
  onChangeApp: (app: OfficeApp) => void;
  dark: boolean;
  onToggleTheme: () => void;
}) {
  return (
    <aside class="flex w-12 shrink-0 flex-col items-center justify-between border-r border-border bg-card/80 py-2 select-none print:hidden">
      <nav class="flex flex-col items-center gap-1.5" aria-label="Office apps">
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <div class="relative flex items-center justify-center">
                {props.activeApp === 'home' && (
                  <span class="absolute -left-2 h-5 w-0.5 rounded-r-full bg-primary" />
                )}
                <Button
                  {...p}
                  variant={props.activeApp === 'home' ? 'secondary' : 'ghost'}
                  size="icon"
                  onClick={() => props.onChangeApp('home')}
                  aria-label="Home"
                  class={
                    props.activeApp === 'home'
                      ? 'bg-primary/15 text-primary hover:bg-primary/20'
                      : 'text-muted-foreground hover:text-foreground'
                  }
                >
                  <Home class="size-4" />
                </Button>
              </div>
            )}
          />
          <TooltipContent side="right">Home & Templates</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <div class="relative flex items-center justify-center">
                {props.activeApp === 'docs' && (
                  <span class="absolute -left-2 h-5 w-0.5 rounded-r-full bg-sky-500" />
                )}
                <Button
                  {...p}
                  variant={props.activeApp === 'docs' ? 'secondary' : 'ghost'}
                  size="icon"
                  onClick={() => props.onChangeApp('docs')}
                  aria-label="Docs"
                  class={
                    props.activeApp === 'docs'
                      ? 'bg-sky-500/15 text-sky-500 hover:bg-sky-500/20 hover:text-sky-400'
                      : 'text-muted-foreground hover:text-foreground'
                  }
                >
                  <FileText class="size-4" />
                </Button>
              </div>
            )}
          />
          <TooltipContent side="right">Docs (Word)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <div class="relative flex items-center justify-center">
                {props.activeApp === 'sheets' && (
                  <span class="absolute -left-2 h-5 w-0.5 rounded-r-full bg-emerald-500" />
                )}
                <Button
                  {...p}
                  variant={props.activeApp === 'sheets' ? 'secondary' : 'ghost'}
                  size="icon"
                  onClick={() => props.onChangeApp('sheets')}
                  aria-label="Sheets"
                  class={
                    props.activeApp === 'sheets'
                      ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/20 hover:text-emerald-400'
                      : 'text-muted-foreground hover:text-foreground'
                  }
                >
                  <Table2 class="size-4" />
                </Button>
              </div>
            )}
          />
          <TooltipContent side="right">Sheets (Excel)</TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <div class="relative flex items-center justify-center">
                {props.activeApp === 'slides' && (
                  <span class="absolute -left-2 h-5 w-0.5 rounded-r-full bg-amber-500" />
                )}
                <Button
                  {...p}
                  variant={props.activeApp === 'slides' ? 'secondary' : 'ghost'}
                  size="icon"
                  onClick={() => props.onChangeApp('slides')}
                  aria-label="Slides"
                  class={
                    props.activeApp === 'slides'
                      ? 'bg-amber-500/15 text-amber-500 hover:bg-amber-500/20 hover:text-amber-400'
                      : 'text-muted-foreground hover:text-foreground'
                  }
                >
                  <Presentation class="size-4" />
                </Button>
              </div>
            )}
          />
          <TooltipContent side="right">Slides (Presentations)</TooltipContent>
        </Tooltip>
      </nav>

      <div class="flex flex-col items-center gap-1">
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={props.onToggleTheme}
                aria-label="Toggle theme"
                class="text-muted-foreground hover:text-foreground"
              >
                {props.dark ? <Sun class="size-3.5" /> : <Moon class="size-3.5" />}
              </Button>
            )}
          />
          <TooltipContent side="right">
            {props.dark ? 'Light theme' : 'Dark theme'}
          </TooltipContent>
        </Tooltip>
      </div>
    </aside>
  );
}
