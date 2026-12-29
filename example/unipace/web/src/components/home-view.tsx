import { For, Show } from 'solid-js';
import { Clock, FileText, FolderOpen, Presentation, Table2, Trash2 } from '~/components/icons';
import { Button } from '~/components/ui/button';
import { DOC_TEMPLATES, type RecentFile, SHEET_TEMPLATES, SLIDE_TEMPLATE } from '~/lib/storage';

export function HomeView(props: {
  recents: RecentFile[];
  onOpenRecent: (entry: RecentFile) => void;
  onClearRecents: () => void;
  onOpenFile: (kind: 'doc' | 'sheet' | 'slides') => void;
  onPickDocTemplate: (html: string, title: string) => void;
  onPickSheetTemplate: (index: number) => void;
  onPickSlideTemplate: () => void;
}) {
  return (
    <div class="flex min-h-0 flex-1 overflow-auto bg-muted/25">
      <div class="mx-auto w-full max-w-4xl px-8 py-10 text-left">
        {/* Header */}
        <div class="mb-8 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <img src="/unipace.png" alt="UniPace" class="size-10 rounded-lg object-contain" />
            <div>
              <h1 class="text-xl font-semibold tracking-tight text-foreground">Welcome to UniPace</h1>
              <p class="text-xs text-muted-foreground">
                Create a document or spreadsheet from a template, or reopen recent work.
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => props.onOpenFile('doc')}>
              <FolderOpen class="size-3.5" />
              <span>Open Doc</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => props.onOpenFile('sheet')}>
              <FolderOpen class="size-3.5" />
              <span>Open Sheet</span>
            </Button>
          </div>
        </div>

        {/* Templates */}
        <section class="mb-10">
          <h2 class="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Start New
          </h2>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <For each={DOC_TEMPLATES}>
              {(tmpl) => (
                <button
                  type="button"
                  onClick={() => props.onPickDocTemplate(tmpl.html, tmpl.title)}
                  class="group flex flex-col items-start gap-2 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-sky-500/50 hover:bg-accent/40"
                >
                  <div class="flex size-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-500">
                    <FileText class="size-4" />
                  </div>
                  <div>
                    <div class="text-sm font-medium text-foreground">{tmpl.title}</div>
                    <div class="text-xs text-muted-foreground">{tmpl.desc}</div>
                  </div>
                </button>
              )}
            </For>
            <For each={SHEET_TEMPLATES}>
              {(tmpl, idx) => (
                <button
                  type="button"
                  onClick={() => props.onPickSheetTemplate(idx())}
                  class="group flex flex-col items-start gap-2 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-emerald-500/50 hover:bg-accent/40"
                >
                  <div class="flex size-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
                    <Table2 class="size-4" />
                  </div>
                  <div>
                    <div class="text-sm font-medium text-foreground">{tmpl.title}</div>
                    <div class="text-xs text-muted-foreground">{tmpl.desc}</div>
                  </div>
                </button>
              )}
            </For>
            <button
              type="button"
              onClick={props.onPickSlideTemplate}
              class="group flex flex-col items-start gap-2 rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-amber-500/50 hover:bg-accent/40"
            >
              <div class="flex size-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
                <Presentation class="size-4" />
              </div>
              <div>
                <div class="text-sm font-medium text-foreground">{SLIDE_TEMPLATE.title}</div>
                <div class="text-xs text-muted-foreground">{SLIDE_TEMPLATE.desc}</div>
              </div>
            </button>
          </div>
        </section>

        {/* Recent Files */}
        <section>
          <div class="mb-3 flex items-center justify-between">
            <h2 class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <Clock class="size-3.5" />
              <span>Recent Files</span>
            </h2>
            <Show when={props.recents.length > 0}>
              <Button variant="ghost" size="xs" onClick={props.onClearRecents}>
                <Trash2 class="size-3" />
                <span>Clear</span>
              </Button>
            </Show>
          </div>

          <Show
            when={props.recents.length > 0}
            fallback={
              <div class="rounded-xl border border-dashed border-border bg-card/50 px-6 py-8 text-center text-xs text-muted-foreground">
                No recent files yet. Open or save a document or spreadsheet to see it here.
              </div>
            }
          >
            <div class="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
              <For each={props.recents}>
                {(entry) => (
                  <button
                    type="button"
                    onClick={() => props.onOpenRecent(entry)}
                    class="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent/50"
                  >
                    {entry.kind === 'doc' ? (
                      <FileText class="size-4 shrink-0 text-sky-500" />
                    ) : entry.kind === 'slides' ? (
                      <Presentation class="size-4 shrink-0 text-amber-500" />
                    ) : (
                      <Table2 class="size-4 shrink-0 text-emerald-500" />
                    )}
                    <div class="min-w-0 flex-1">
                      <div class="truncate text-xs font-medium text-foreground">{entry.name}</div>
                      <div class="truncate text-[11px] text-muted-foreground">{entry.path}</div>
                    </div>
                    <span class="shrink-0 text-[11px] text-muted-foreground">
                      {new Date(entry.openedAt).toLocaleDateString()}
                    </span>
                  </button>
                )}
              </For>
            </div>
          </Show>
        </section>
      </div>
    </div>
  );
}
