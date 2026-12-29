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
  Redo2,
  Rows3,
  Trash2,
  Undo2,
} from '~/components/icons';
import { createMemo, createSignal, For, Show } from 'solid-js';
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
  formatCellValue,
  isFormulaError,
  type NumberFormat,
  type SheetTab,
  sheetToCsv,
} from '~/lib/formula';
import { downloadBinaryFile, downloadTextFile } from '~/lib/husk';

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
  const [rangeEnd, setRangeEnd] = createSignal<{ row: number; col: number } | null>(null);
  const [editingKey, setEditingKey] = createSignal<string | null>(null);
  const [renamingId, setRenamingId] = createSignal<string | null>(null);
  const [renameDraft, setRenameDraft] = createSignal('');

  // Undo / Redo history of active sheet cells
  const [undoStack, setUndoStack] = createSignal<Record<string, CellData>[]>([]);
  const [redoStack, setRedoStack] = createSignal<Record<string, CellData>[]>([]);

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

  const selectionBounds = createMemo(() => {
    const end = rangeEnd();
    const r1 = end ? Math.min(selectedRow(), end.row) : selectedRow();
    const r2 = end ? Math.max(selectedRow(), end.row) : selectedRow();
    const c1 = end ? Math.min(selectedCol(), end.col) : selectedCol();
    const c2 = end ? Math.max(selectedCol(), end.col) : selectedCol();
    return { r1, r2, c1, c2 };
  });

  const isInRange = (r: number, c: number) => {
    const b = selectionBounds();
    return r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2;
  };

  const stats = createMemo(() => {
    const sheet = activeSheet();
    const b = selectionBounds();
    const multi = b.r1 !== b.r2 || b.c1 !== b.c2;
    let count = 0;
    let sum = 0;
    if (multi) {
      for (let r = b.r1; r <= b.r2; r++) {
        for (let c = b.c1; c <= b.c2; c++) {
          const val = evaluateCell(cellKey(r, c), sheet.cells);
          const n = Number(val);
          if (val !== '' && !Number.isNaN(n) && Number.isFinite(n)) {
            count++;
            sum += n;
          }
        }
      }
    } else {
      for (const k of Object.keys(sheet.cells)) {
        const val = evaluateCell(k, sheet.cells);
        const n = Number(val);
        if (val !== '' && !Number.isNaN(n) && Number.isFinite(n)) {
          count++;
          sum += n;
        }
      }
    }
    return {
      multi,
      count,
      sum: Number(sum.toFixed(4)),
      avg: count > 0 ? Number((sum / count).toFixed(4)) : 0,
    };
  });

  function pushUndo() {
    setUndoStack((prev) => [...prev.slice(-39), structuredClone(activeSheet().cells)]);
    setRedoStack([]);
  }

  function handleUndo() {
    const stack = undoStack();
    if (stack.length === 0) return;
    const prevCells = stack[stack.length - 1];
    setUndoStack(stack.slice(0, -1));
    setRedoStack((r) => [...r, structuredClone(activeSheet().cells)]);
    props.onUpdateSheet({ ...activeSheet(), cells: prevCells });
  }

  function handleRedo() {
    const stack = redoStack();
    if (stack.length === 0) return;
    const nextCells = stack[stack.length - 1];
    setRedoStack(stack.slice(0, -1));
    setUndoStack((u) => [...u, structuredClone(activeSheet().cells)]);
    props.onUpdateSheet({ ...activeSheet(), cells: nextCells });
  }

  function setCellRaw(key: string, raw: string, recordUndo = false) {
    if (recordUndo) pushUndo();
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
    pushUndo();
    const sheet = activeSheet();
    const b = selectionBounds();
    const nextCells = { ...sheet.cells };
    for (let r = b.r1; r <= b.r2; r++) {
      for (let c = b.c1; c <= b.c2; c++) {
        const key = cellKey(r, c);
        const existing = nextCells[key] ?? { raw: '' };
        nextCells[key] = { ...existing, style: { ...existing.style, ...patch } };
      }
    }
    props.onUpdateSheet({ ...sheet, cells: nextCells });
  }

  async function handleExportXlsx() {
    const XLSX = await import('xlsx');
    const wb = XLSX.utils.book_new();
    for (const sheet of props.sheets) {
      const aoa: string[][] = [];
      for (let r = 0; r < sheet.rows; r++) {
        const row: string[] = [];
        let hasAny = false;
        for (let c = 0; c < sheet.cols; c++) {
          const val = evaluateCell(cellKey(r, c), sheet.cells);
          row.push(val);
          if (val !== '') hasAny = true;
        }
        if (hasAny || aoa.length > 0) aoa.push(row);
      }
      while (aoa.length > 0 && aoa[aoa.length - 1].every((v) => v === '')) {
        aoa.pop();
      }
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      XLSX.utils.book_append_sheet(wb, ws, sheet.name.slice(0, 31) || 'Sheet');
    }
    const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
    downloadBinaryFile(
      `${activeSheet().name}.xlsx`,
      out,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  }

  function startColResize(e: MouseEvent, col: number) {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = activeSheet().colWidths?.[col] ?? 120;
    const onMove = (ev: MouseEvent) => {
      const nextWidth = Math.max(64, startWidth + (ev.clientX - startX));
      const s = activeSheet();
      props.onUpdateSheet({
        ...s,
        colWidths: { ...s.colWidths, [col]: nextWidth },
      });
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }

  function handleKeyDown(e: KeyboardEvent, r: number, c: number) {
    const sheet = activeSheet();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      props.onSaveRequest();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && editingKey() !== cellKey(r, c)) {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && editingKey() !== cellKey(r, c)) {
      e.preventDefault();
      handleRedo();
      return;
    }

    if (editingKey() === cellKey(r, c)) {
      if (e.key === 'Enter') {
        e.preventDefault();
        setEditingKey(null);
        setSelectedRow(Math.min(sheet.rows - 1, r + 1));
        setRangeEnd(null);
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setEditingKey(null);
        setSelectedCol(Math.min(sheet.cols - 1, c + 1));
        setRangeEnd(null);
      } else if (e.key === 'Escape') {
        setEditingKey(null);
      }
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      if (e.key === 'Enter') {
        pushUndo();
        setEditingKey(cellKey(r, c));
      } else {
        setSelectedRow(Math.min(sheet.rows - 1, r + 1));
        setRangeEnd(null);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedRow(Math.max(0, r - 1));
      setRangeEnd(null);
    } else if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      setSelectedCol(Math.min(sheet.cols - 1, c + 1));
      setRangeEnd(null);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedCol(Math.max(0, c - 1));
      setRangeEnd(null);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      pushUndo();
      const b = selectionBounds();
      const nextCells = { ...sheet.cells };
      for (let rr = b.r1; rr <= b.r2; rr++) {
        for (let cc = b.c1; cc <= b.c2; cc++) {
          const k = cellKey(rr, cc);
          if (nextCells[k]?.style) nextCells[k] = { ...nextCells[k], raw: '' };
          else delete nextCells[k];
        }
      }
      props.onUpdateSheet({ ...sheet, cells: nextCells });
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      pushUndo();
      setEditingKey(cellKey(r, c));
      setCellRaw(cellKey(r, c), e.key);
    }
  }

  return (
    <div class="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
      {/* Formatting Toolbar */}
      <div class="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-card px-3 py-1.5">
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={handleUndo}
                disabled={undoStack().length === 0}
                aria-label="Undo"
              >
                <Undo2 class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Undo (Ctrl+Z)</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={handleRedo}
                disabled={redoStack().length === 0}
                aria-label="Redo"
              >
                <Redo2 class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Redo (Ctrl+Y)</TooltipContent>
        </Tooltip>
        <Separator orientation="vertical" class="mx-1 h-5" />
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

        {/* Number Format */}
        <For each={(['plain', 'currency', 'percent'] as NumberFormat[])}>
          {(fmt) => (
            <Toggle
              size="sm"
              pressed={(activeCell().style?.format ?? 'plain') === fmt}
              onPressedChange={() => updateCellStyle({ format: fmt })}
              aria-label={`Format ${fmt}`}
              class="px-2 text-[11px] font-medium"
            >
              {fmt === 'plain' ? '123' : fmt === 'currency' ? '$' : '%'}
            </Toggle>
          )}
        </For>

        <Separator orientation="vertical" class="mx-1 h-5" />
        <label
          class="inline-flex size-7 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
          title="Text color"
        >
          <span class="flex flex-col items-center leading-none">
            <span class="text-[11px] font-semibold text-foreground">A</span>
            <span
              class="mt-px h-[2.5px] w-3 rounded-full"
              style={{ background: activeCell().style?.color ?? 'currentColor' }}
            />
          </span>
          <input
            type="color"
            class="sr-only"
            onInput={(e) => updateCellStyle({ color: e.currentTarget.value })}
          />
        </label>
        <label
          class="inline-flex size-7 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
          title="Fill color"
        >
          <span
            class="size-3.5 rounded-sm border border-border"
            style={{ background: activeCell().style?.bg ?? 'transparent' }}
          />
          <input
            type="color"
            class="sr-only"
            onInput={(e) => updateCellStyle({ bg: e.currentTarget.value })}
          />
        </label>
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={() => setCellRaw(activeKey(), '', true)}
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
          size="xs"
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
          size="xs"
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
            variant="ghost"
            size="xs"
            onClick={() => {
              const s = activeSheet();
              downloadTextFile(`${s.name}.csv`, sheetToCsv(s), 'text/csv;charset=utf-8');
            }}
          >
            <Download class="size-3.5" />
            <span>CSV</span>
          </Button>
          <Button variant="outline" size="xs" onClick={() => void handleExportXlsx()}>
            <Download class="size-3.5" />
            <span>.xlsx</span>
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
          placeholder="Value or formula (=SUM, =AVG, =MEDIAN, =ROUND, =IF, =CONCAT, =UPPER)"
          onFocus={() => pushUndo()}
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
      <div class="min-h-0 min-w-0 flex-1 overflow-auto">
        <table class="w-max min-w-full table-fixed border-collapse text-xs">
          <thead class="sticky top-0 z-10">
            <tr>
              <th class="sticky left-0 z-20 h-7 w-12 border-r border-b border-border bg-muted" />
              <For each={colIndices()}>
                {(c) => (
                  <th
                    style={{ width: `${activeSheet().colWidths?.[c] ?? 120}px` }}
                    class={`relative h-7 border-r border-b border-border px-2 text-center text-[11px] font-medium select-none ${
                      c >= selectionBounds().c1 && c <= selectionBounds().c2
                        ? 'bg-primary/15 text-primary'
                        : 'bg-muted text-muted-foreground'
                    }`}
                  >
                    {colIndexToLetter(c)}
                    <div
                      onMouseDown={(e) => startColResize(e, c)}
                      class="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/50"
                      title="Drag to resize column"
                    />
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
                      r >= selectionBounds().r1 && r <= selectionBounds().r2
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
                      const isActive = () => selectedRow() === r && selectedCol() === c;
                      const inSel = () => isInRange(r, c);
                      const isEditing = () => editingKey() === key;
                      const rawEval = () => evaluateCell(key, activeSheet().cells);
                      const hasErr = () => isFormulaError(rawEval());
                      const displayVal = () => formatCellValue(rawEval(), cell()?.style?.format);

                      return (
                        <td
                          tabIndex={0}
                          onClick={(e) => {
                            if (e.shiftKey) {
                              setRangeEnd({ row: r, col: c });
                            } else {
                              setSelectedRow(r);
                              setSelectedCol(c);
                              setRangeEnd(null);
                            }
                          }}
                          onDblClick={() => {
                            pushUndo();
                            setSelectedRow(r);
                            setSelectedCol(c);
                            setRangeEnd(null);
                            setEditingKey(key);
                          }}
                          onKeyDown={(e) => handleKeyDown(e, r, c)}
                          style={{
                            width: `${activeSheet().colWidths?.[c] ?? 120}px`,
                            'background-color': cell()?.style?.bg ?? undefined,
                          }}
                          class={`relative h-7 border-r border-b border-border p-0 outline-none ${
                            isActive()
                              ? 'z-[1] ring-2 ring-primary ring-inset'
                              : inSel()
                                ? 'bg-primary/10'
                                : ''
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
                              class={`flex size-full items-center truncate px-1.5 ${
                                hasErr() ? 'font-medium text-destructive' : 'text-foreground'
                              } ${cell()?.style?.bold ? 'font-semibold' : ''} ${
                                cell()?.style?.italic ? 'italic' : ''
                              }`}
                              style={{
                                color: hasErr() ? undefined : cell()?.style?.color,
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
                onClick={() => {
                  props.onSelectSheet(sheet.id);
                  setRangeEnd(null);
                }}
                onDblClick={() => {
                  setRenamingId(sheet.id);
                  setRenameDraft(sheet.name);
                }}
                class={`group inline-flex h-6 cursor-pointer items-center gap-1.5 rounded px-2.5 text-xs transition-colors ${
                  sheet.id === props.activeSheetId
                    ? 'bg-background font-medium text-foreground shadow-xs ring-1 ring-border'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                }`}
              >
                <Show
                  when={renamingId() === sheet.id}
                  fallback={<span>{sheet.name}</span>}
                >
                  <input
                    type="text"
                    autofocus
                    value={renameDraft()}
                    onInput={(e) => setRenameDraft(e.currentTarget.value)}
                    onBlur={() => {
                      const trimmed = renameDraft().trim();
                      if (trimmed) props.onRenameSheet(sheet.id, trimmed);
                      setRenamingId(null);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Enter') {
                        const trimmed = renameDraft().trim();
                        if (trimmed) props.onRenameSheet(sheet.id, trimmed);
                        setRenamingId(null);
                      } else if (e.key === 'Escape') {
                        setRenamingId(null);
                      }
                    }}
                    class="w-20 bg-transparent text-xs outline-none"
                  />
                </Show>
                {props.sheets.length > 1 && renamingId() !== sheet.id && (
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
          <Show when={stats().multi}>
            <span class="text-primary">Selection</span>
          </Show>
          <span>Count: {stats().count}</span>
          <span>Sum: {stats().sum}</span>
          <span>Avg: {stats().avg}</span>
        </div>
      </footer>
    </div>
  );
}
