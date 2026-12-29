import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Columns3,
  Download,
  Eraser,
  Italic,
  Plus,
  Rows3,
  Trash2,
} from '~/components/icons';
import { createMemo, createSignal, For } from 'solid-js';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { Separator } from '~/components/ui/separator';
import { Toggle } from '~/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';
import {
  type CellData,
  cellKey,
  type CellStyle,
  colIndexToLetter,
  evaluateCell,
  type SheetTab,
  sheetToCsv,
} from '~/lib/formula';
import { downloadTextFile } from '~/lib/husk';

export function SheetsEditor(props: {
  sheets: SheetTab[];
  activeSheetId: string;
  onSelectSheet: (id: string) => void;
  onAddSheet: () => void;
  onRenameSheet: (id: string, name: string) => void;
  onDeleteSheet: (id: string) => void;
  onUpdateSheet: (sheet: SheetTab) => void;
  onSaveRequest: () => void;
}) {
  const [selectedRow, setSelectedRow] = createSignal(0);
  const [selectedCol, setSelectedCol] = createSignal(0);
  const [editingKey, setEditingKey] = createSignal<string | null>(null);

  const activeSheet = createMemo<SheetTab>(() => {
    return props.sheets.find((s) => s.id === props.activeSheetId) ?? props.sheets[0];
  });

  const activeKey = createMemo(() => cellKey(selectedRow(), selectedCol()));
  const activeCell = createMemo<CellData>(() => {
    return activeSheet().cells[activeKey()] ?? { raw: '' };
  });

  const rowIndices = createMemo(() =>
    Array.from({ length: activeSheet().rows }, (_, i) => i),
  );
  const colIndices = createMemo(() =>
    Array.from({ length: activeSheet().cols }, (_, i) => i),
  );

  const stats = createMemo(() => {
    const sheet = activeSheet();
    let count = 0;
    let sum = 0;
    for (const k of Object.keys(sheet.cells)) {
      const val = evaluateCell(k, sheet.cells);
      const n = Number(val);
      if (val !== '' && !Number.isNaN(n) && Number.isFinite(n)) {
        count++;
        sum += n;
      }
    }
    return {
      count,
      sum: Number(sum.toFixed(4)),
      avg: count > 0 ? Number((sum / count).toFixed(4)) : 0,
    };
  });

  function setCellRaw(key: string, raw: string) {
    const sheet = activeSheet();
    const nextCells = { ...sheet.cells };
    const existing = nextCells[key];
    if (raw === '' && !existing?.style) {
      delete nextCells[key];
    } else {
      nextCells[key] = { ...existing, raw };
    }
    props.onUpdateSheet({ ...sheet, cells: nextCells });
  }

  function updateCellStyle(patch: Partial<CellStyle>) {
    const key = activeKey();
    const sheet = activeSheet();
    const existing = sheet.cells[key] ?? { raw: '' };
    const nextStyle: CellStyle = { ...existing.style, ...patch };
    props.onUpdateSheet({
      ...sheet,
      cells: {
        ...sheet.cells,
        [key]: { ...existing, style: nextStyle },
      },
    });
  }

  function handleKeyDown(e: KeyboardEvent, r: number, c: number) {
    const sheet = activeSheet();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      props.onSaveRequest();
      return;
    }
    if (editingKey() === cellKey(r, c)) {
      if (e.key === 'Enter') {
        e.preventDefault();
        setEditingKey(null);
        setSelectedRow(Math.min(sheet.rows - 1, r + 1));
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setEditingKey(null);
        setSelectedCol(Math.min(sheet.cols - 1, c + 1));
      } else if (e.key === 'Escape') {
        setEditingKey(null);
      }
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (e.key === 'Enter') {
        setEditingKey(cellKey(r, c));
      } else {
        setSelectedRow(Math.min(sheet.rows - 1, r + 1));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedRow(Math.max(0, r - 1));
    } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      setSelectedCol(Math.min(sheet.cols - 1, c + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedCol(Math.max(0, c - 1));
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      setCellRaw(cellKey(r, c), '');
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      setEditingKey(cellKey(r, c));
      setCellRaw(cellKey(r, c), e.key);
    }
  }

  return (
    <div class="flex min-h-0 flex-1 flex-col bg-background">
      {/* Formatting Toolbar */}
      <div class="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-card px-3 py-1.5">
        <Toggle
          size="sm"
          pressed={Boolean(activeCell().style?.bold)}
          onPressedChange={(v) => updateCellStyle({ bold: v })}
          aria-label="Bold"
        >
          <Bold class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={Boolean(activeCell().style?.italic)}
          onPressedChange={(v) => updateCellStyle({ italic: v })}
          aria-label="Italic"
        >
          <Italic class="size-3.5" />
        </Toggle>
        <Separator orientation="vertical" class="mx-1 h-5" />
        <Toggle
          size="sm"
          pressed={(activeCell().style?.align ?? 'left') === 'left'}
          onPressedChange={() => updateCellStyle({ align: 'left' })}
          aria-label="Align left"
        >
          <AlignLeft class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={activeCell().style?.align === 'center'}
          onPressedChange={() => updateCellStyle({ align: 'center' })}
          aria-label="Align center"
        >
          <AlignCenter class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={activeCell().style?.align === 'right'}
          onPressedChange={() => updateCellStyle({ align: 'right' })}
          aria-label="Align right"
        >
          <AlignRight class="size-3.5" />
        </Toggle>
        <Separator orientation="vertical" class="mx-1 h-5" />
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={() => setCellRaw(activeKey(), '')}
                aria-label="Clear cell"
              >
                <Eraser class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Clear cell</TooltipContent>
        </Tooltip>
        <Separator orientation="vertical" class="mx-1 h-5" />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const s = activeSheet();
            props.onUpdateSheet({ ...s, rows: s.rows + 10 });
          }}
        >
          <Rows3 class="size-3.5" />
          <span>+10 Rows</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            const s = activeSheet();
            props.onUpdateSheet({ ...s, cols: s.cols + 4 });
          }}
        >
          <Columns3 class="size-3.5" />
          <span>+4 Cols</span>
        </Button>

        <div class="ml-auto flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const s = activeSheet();
              downloadTextFile(`${s.name}.csv`, sheetToCsv(s), 'text/csv;charset=utf-8');
            }}
          >
            <Download class="size-3.5" />
            <span>Export CSV</span>
          </Button>
        </div>
      </div>

      {/* Formula Bar */}
      <div class="flex h-8 shrink-0 items-center border-b border-border bg-card/60">
        <div class="flex h-full w-16 shrink-0 items-center justify-center border-r border-border text-xs font-semibold tabular-nums text-foreground">
          {activeKey()}
        </div>
        <div class="flex h-full w-8 shrink-0 items-center justify-center border-r border-border text-xs italic text-muted-foreground">
          fx
        </div>
        <Input
          type="text"
          value={activeCell().raw}
          placeholder="Value or formula (e.g. =SUM(B2:B5))"
          onInput={(e) => setCellRaw(activeKey(), e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              setSelectedRow((r) => Math.min(activeSheet().rows - 1, r + 1));
            }
          }}
          class="h-full flex-1 rounded-none border-0 bg-transparent font-mono text-xs shadow-none focus-visible:ring-0"
        />
      </div>

      {/* Spreadsheet Grid */}
      <div class="min-h-0 flex-1 overflow-auto">
        <table class="border-collapse text-xs">
          <thead class="sticky top-0 z-10">
            <tr>
              <th class="sticky left-0 z-20 h-7 w-12 border-r border-b border-border bg-muted" />
              <For each={colIndices()}>
                {(c) => (
                  <th
                    class={`h-7 min-w-28 border-r border-b border-border px-2 text-center text-[11px] font-medium select-none ${
                      selectedCol() === c
                        ? 'bg-primary/15 text-primary'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {colIndexToLetter(c)}
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={rowIndices()}>
              {(r) => (
                <tr>
                  <td
                    class={`sticky left-0 z-10 h-7 border-r border-b border-border px-2 text-center text-[11px] tabular-nums select-none ${
                      selectedRow() === r
                        ? 'bg-primary/15 font-medium text-primary'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {r + 1}
                  </td>
                  <For each={colIndices()}>
                    {(c) => {
                      const key = cellKey(r, c);
                      const cell = () => activeSheet().cells[key];
                      const isSelected = () => selectedRow() === r && selectedCol() === c;
                      const isEditing = () => editingKey() === key;
                      const displayVal = () => evaluateCell(key, activeSheet().cells);

                      return (
                        <td
                          tabIndex={0}
                          onClick={() => {
                            setSelectedRow(r);
                            setSelectedCol(c);
                          }}
                          onDblClick={() => {
                            setSelectedRow(r);
                            setSelectedCol(c);
                            setEditingKey(key);
                          }}
                          onKeyDown={(e) => handleKeyDown(e, r, c)}
                          class={`relative h-7 min-w-28 border-r border-b border-border p-0 outline-none ${
                            isSelected() ? 'z-[1] ring-2 ring-primary ring-inset' : ''
                          }`}
                        >
                          {isEditing() ? (
                            <input
                              type="text"
                              autofocus
                              value={cell()?.raw ?? ''}
                              onInput={(e) => setCellRaw(key, e.currentTarget.value)}
                              onBlur={() => setEditingKey(null)}
                              onKeyDown={(e) => {
                                e.stopPropagation();
                                handleKeyDown(e, r, c);
                              }}
                              class="size-full bg-background px-1.5 font-mono text-xs text-foreground outline-none"
                            />
                          ) : (
                            <div
                              class={`flex size-full items-center truncate px-1.5 text-foreground ${
                                cell()?.style?.bold ? 'font-semibold' : ''
                              } ${cell()?.style?.italic ? 'italic' : ''}`}
                              style={{
                                'justify-content':
                                  cell()?.style?.align === 'center'
                                    ? 'center'
                                    : cell()?.style?.align === 'right'
                                      ? 'flex-end'
                                      : 'flex-start',
                              }}
                            >
                              {displayVal()}
                            </div>
                          )}
                        </td>
                      );
                    }}
                  </For>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>

      {/* Sheet Tabs + Status Bar */}
      <footer class="flex h-8 shrink-0 items-center justify-between border-t border-border bg-card px-2 text-[11px] text-muted-foreground">
        <div class="flex items-center gap-1 overflow-x-auto">
          <For each={props.sheets}>
            {(sheet) => (
              <div
                onClick={() => props.onSelectSheet(sheet.id)}
                onDblClick={() => {
                  const name = window.prompt('Rename sheet:', sheet.name);
                  if (name && name.trim()) props.onRenameSheet(sheet.id, name.trim());
                }}
                class={`group inline-flex h-6 cursor-pointer items-center gap-1.5 rounded px-2.5 text-xs transition-colors ${
                  sheet.id === props.activeSheetId
                    ? 'bg-background font-medium text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <span>{sheet.name}</span>
                {props.sheets.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      props.onDeleteSheet(sheet.id);
                    }}
                    class="hidden text-muted-foreground group-hover:inline-flex hover:text-destructive"
                    title="Delete sheet"
                  >
                    <Trash2 class="size-2.5" />
                  </button>
                )}
              </div>
            )}
          </For>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={props.onAddSheet}
            aria-label="Add sheet"
          >
            <Plus class="size-3.5" />
          </Button>
        </div>

        <div class="hidden items-center gap-4 px-2 tabular-nums sm:flex">
          <span>Count: {stats().count}</span>
          <span>Sum: {stats().sum}</span>
          <span>Avg: {stats().avg}</span>
        </div>
      </footer>
    </div>
  );
}
