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
import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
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
  parseCellRef,
  type SheetTab,
  sheetToCsv,
  shiftFormulaRefs,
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
  let gridRef: HTMLDivElement | undefined;
  const [selectedRow, setSelectedRow] = createSignal(0);
  const [selectedCol, setSelectedCol] = createSignal(0);
  const [rangeEnd, setRangeEnd] = createSignal<{ row: number; col: number } | null>(null);
  const [isDragging, setIsDragging] = createSignal(false);
  const [isFilling, setIsFilling] = createSignal(false);
  const [fillTarget, setFillTarget] = createSignal<{ row: number; col: number } | null>(null);
  const [editingKey, setEditingKey] = createSignal<string | null>(null);
  const [renamingId, setRenamingId] = createSignal<string | null>(null);
  const [renameDraft, setRenameDraft] = createSignal('');
  const [nameBoxEditing, setNameBoxEditing] = createSignal(false);
  const [nameBoxDraft, setNameBoxDraft] = createSignal('');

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

  const rangeLabel = createMemo(() => {
    const b = selectionBounds();
    if (b.r1 === b.r2 && b.c1 === b.c2) return activeKey();
    return `${cellKey(b.r1, b.c1)}:${cellKey(b.r2, b.c2)}`;
  });

  const isInRange = (r: number, c: number) => {
    const b = selectionBounds();
    return r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2;
  };

  const isInFillPreview = (r: number, c: number) => {
    const ft = fillTarget();
    if (!isFilling() || !ft) return false;
    const b = selectionBounds();
    const r1 = Math.min(b.r1, ft.row);
    const r2 = Math.max(b.r2, ft.row);
    const c1 = Math.min(b.c1, ft.col);
    const c2 = Math.max(b.c2, ft.col);
    return r >= r1 && r <= r2 && c >= c1 && c <= c2 && !isInRange(r, c);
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

  function focusGrid() {
    gridRef?.focus({ preventScroll: true });
  }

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

  function clearSelection() {
    pushUndo();
    const sheet = activeSheet();
    const b = selectionBounds();
    const nextCells = { ...sheet.cells };
    for (let r = b.r1; r <= b.r2; r++) {
      for (let c = b.c1; c <= b.c2; c++) {
        const k = cellKey(r, c);
        if (nextCells[k]?.style) nextCells[k] = { ...nextCells[k], raw: '' };
        else delete nextCells[k];
      }
    }
    props.onUpdateSheet({ ...sheet, cells: nextCells });
  }

  function applyFill() {
    const ft = fillTarget();
    if (!ft) return;
    const b = selectionBounds();
    const sheet = activeSheet();
    const srcH = b.r2 - b.r1 + 1;
    const srcW = b.c2 - b.c1 + 1;
    const r1 = Math.min(b.r1, ft.row);
    const r2 = Math.max(b.r2, ft.row);
    const c1 = Math.min(b.c1, ft.col);
    const c2 = Math.max(b.c2, ft.col);
    if (r1 === b.r1 && r2 === b.r2 && c1 === b.c1 && c2 === b.c2) return;

    pushUndo();
    const nextCells = { ...sheet.cells };
    for (let r = r1; r <= r2; r++) {
      for (let c = c1; c <= c2; c++) {
        if (r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2) continue;
        const srcR = b.r1 + (((r - b.r1) % srcH) + srcH) % srcH;
        const srcC = b.c1 + (((c - b.c1) % srcW) + srcW) % srcW;
        const srcCell = sheet.cells[cellKey(srcR, srcC)];
        const destKey = cellKey(r, c);
        if (srcCell) {
          nextCells[destKey] = {
            raw: shiftFormulaRefs(srcCell.raw, r - srcR, c - srcC),
            style: srcCell.style ? { ...srcCell.style } : undefined,
          };
        } else {
          delete nextCells[destKey];
        }
      }
    }
    props.onUpdateSheet({ ...sheet, cells: nextCells });
    setSelectedRow(r1);
    setSelectedCol(c1);
    setRangeEnd({ row: r2, col: c2 });
  }

  function selectionToTsv(): string {
    const b = selectionBounds();
    const sheet = activeSheet();
    const lines: string[] = [];
    for (let r = b.r1; r <= b.r2; r++) {
      const row: string[] = [];
      for (let c = b.c1; c <= b.c2; c++) {
        row.push(sheet.cells[cellKey(r, c)]?.raw ?? '');
      }
      lines.push(row.join('\t'));
    }
    return lines.join('\n');
  }

  function pasteTsv(text: string) {
    const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    if (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
    if (lines.length === 0) return;

    const sheet = activeSheet();
    pushUndo();
    const nextCells = { ...sheet.cells };
    const startR = selectionBounds().r1;
    const startC = selectionBounds().c1;
    let maxR = startR;
    let maxC = startC;
    lines.forEach((line, dr) => {
      const cols = line.split('\t');
      cols.forEach((val, dc) => {
        const r = startR + dr;
        const c = startC + dc;
        if (r >= sheet.rows || c >= sheet.cols) return;
        const k = cellKey(r, c);
        const existing = nextCells[k];
        if (val === '' && !existing?.style) delete nextCells[k];
        else nextCells[k] = { ...existing, raw: val };
        if (r > maxR) maxR = r;
        if (c > maxC) maxC = c;
      });
    });
    props.onUpdateSheet({ ...sheet, cells: nextCells });
    setSelectedRow(startR);
    setSelectedCol(startC);
    setRangeEnd(maxR !== startR || maxC !== startC ? { row: maxR, col: maxC } : null);
  }

  // Global mouseup to end drag-select or fill-drag
  createEffect(
    () => true,
    () => {
      const onUp = () => {
        if (isFilling()) {
          applyFill();
          setIsFilling(false);
          setFillTarget(null);
        }
        if (isDragging()) {
          setIsDragging(false);
        }
      };
      window.addEventListener('mouseup', onUp);
      return () => window.removeEventListener('mouseup', onUp);
    },
  );

  function commitNameBox() {
    const ref = parseCellRef(nameBoxDraft());
    const sheet = activeSheet();
    if (ref && ref.row < sheet.rows && ref.col < sheet.cols) {
      setSelectedRow(ref.row);
      setSelectedCol(ref.col);
      setRangeEnd(null);
    }
    setNameBoxEditing(false);
    focusGrid();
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

  function moveCursor(dRow: number, dCol: number, extend: boolean) {
    const sheet = activeSheet();
    if (extend) {
      const cur = rangeEnd() ?? { row: selectedRow(), col: selectedCol() };
      setRangeEnd({
        row: Math.max(0, Math.min(sheet.rows - 1, cur.row + dRow)),
        col: Math.max(0, Math.min(sheet.cols - 1, cur.col + dCol)),
      });
    } else {
      setSelectedRow((r) => Math.max(0, Math.min(sheet.rows - 1, r + dRow)));
      setSelectedCol((c) => Math.max(0, Math.min(sheet.cols - 1, c + dCol)));
      setRangeEnd(null);
    }
  }

  function handleGridKeyDown(e: KeyboardEvent) {
    if (editingKey() !== null) return;
    const sheet = activeSheet();
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();

    if (mod && k === 's') {
      e.preventDefault();
      props.onSaveRequest();
      return;
    }
    if (mod && k === 'a') {
      e.preventDefault();
      setSelectedRow(0);
      setSelectedCol(0);
      setRangeEnd({ row: sheet.rows - 1, col: sheet.cols - 1 });
      return;
    }
    if (mod && k === 'z') {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if (mod && k === 'y') {
      e.preventDefault();
      handleRedo();
      return;
    }
    if (mod && k === 'c') {
      e.preventDefault();
      void navigator.clipboard?.writeText(selectionToTsv());
      return;
    }
    if (mod && k === 'x') {
      e.preventDefault();
      void navigator.clipboard?.writeText(selectionToTsv());
      clearSelection();
      return;
    }
    if (mod && k === 'v') {
      // Handled by native onPaste event for full compatibility
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveCursor(1, 0, e.shiftKey);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveCursor(-1, 0, e.shiftKey);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      moveCursor(0, 1, e.shiftKey);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      moveCursor(0, -1, e.shiftKey);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      moveCursor(0, e.shiftKey ? -1 : 1, false);
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      pushUndo();
      setEditingKey(activeKey());
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      clearSelection();
    } else if (e.key === 'Escape') {
      setRangeEnd(null);
    } else if (e.key.length === 1 && !mod && !e.altKey) {
      pushUndo();
      setEditingKey(activeKey());
      setCellRaw(activeKey(), e.key);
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
                onClick={clearSelection}
                aria-label="Clear selection"
              >
                <Eraser class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Clear selection (Del)</TooltipContent>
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

      {/* Formula Bar with Editable Name Box */}
      <div class="flex h-8 shrink-0 items-center border-b border-border bg-card/60">
        <Show
          when={nameBoxEditing()}
          fallback={
            <button
              type="button"
              onClick={() => {
                setNameBoxDraft(activeKey());
                setNameBoxEditing(true);
              }}
              title="Click to jump to a cell (e.g. D10)"
              class="flex h-full min-w-20 shrink-0 items-center justify-center border-r border-border px-2 text-xs font-semibold tabular-nums text-foreground hover:bg-accent"
            >
              {rangeLabel()}
            </button>
          }
        >
          <input
            type="text"
            autofocus
            value={nameBoxDraft()}
            onInput={(e) => setNameBoxDraft(e.currentTarget.value)}
            onBlur={commitNameBox}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitNameBox();
              if (e.key === 'Escape') {
                setNameBoxEditing(false);
                focusGrid();
              }
            }}
            class="h-full w-20 shrink-0 border-r border-border bg-background px-2 text-center font-mono text-xs text-foreground outline-none"
          />
        </Show>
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
              moveCursor(1, 0, false);
              focusGrid();
            }
          }}
          class="h-full flex-1 rounded-none border-0 bg-transparent font-mono text-xs shadow-none focus-visible:ring-0"
        />
      </div>

      {/* Spreadsheet Grid */}
      <div
        ref={gridRef}
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
        onPaste={(e) => {
          if (editingKey() !== null) return;
          const text = e.clipboardData?.getData('text/plain');
          if (text) {
            e.preventDefault();
            pasteTsv(text);
          }
        }}
        class="min-h-0 min-w-0 flex-1 overflow-auto outline-none select-none"
      >
        <table class="w-max min-w-full table-fixed border-collapse text-xs">
          <thead class="sticky top-0 z-10">
            <tr>
              <th
                onClick={() => {
                  const s = activeSheet();
                  setSelectedRow(0);
                  setSelectedCol(0);
                  setRangeEnd({ row: s.rows - 1, col: s.cols - 1 });
                  focusGrid();
                }}
                title="Select all cells (Ctrl+A)"
                class="sticky left-0 z-20 h-7 w-12 cursor-pointer border-r border-b border-border bg-muted hover:bg-accent"
              />
              <For each={colIndices()}>
                {(c) => (
                  <th
                    style={{ width: `${activeSheet().colWidths?.[c] ?? 120}px` }}
                    onClick={() => {
                      setSelectedRow(0);
                      setSelectedCol(c);
                      setRangeEnd({ row: activeSheet().rows - 1, col: c });
                      focusGrid();
                    }}
                    title={`Select column ${colIndexToLetter(c)}`}
                    class={`relative h-7 cursor-pointer border-r border-b border-border px-2 text-center text-[11px] font-medium select-none ${
                      c >= selectionBounds().c1 && c <= selectionBounds().c2
                        ? 'bg-primary/20 text-primary'
                        : 'bg-muted text-muted-foreground hover:bg-accent'
                    }`}
                  >
                    {colIndexToLetter(c)}
                    <div
                      onMouseDown={(e) => startColResize(e, c)}
                      class="absolute top-0 right-0 h-full w-1.5 cursor-col-resize hover:bg-primary/60"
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
                    onClick={() => {
                      setSelectedRow(r);
                      setSelectedCol(0);
                      setRangeEnd({ row: r, col: activeSheet().cols - 1 });
                      focusGrid();
                    }}
                    title={`Select row ${r + 1}`}
                    class={`sticky left-0 z-10 h-7 cursor-pointer border-r border-b border-border px-2 text-center text-[11px] tabular-nums select-none ${
                      r >= selectionBounds().r1 && r <= selectionBounds().r2
                        ? 'bg-primary/20 font-medium text-primary'
                        : 'bg-muted text-muted-foreground hover:bg-accent'
                    }`}
                  >
                    {r + 1}
                  </td>
                  <For each={colIndices()}>
                    {(c) => {
                      const key = cellKey(r, c);
                      const cell = () => activeSheet().cells[key];
                      const b = selectionBounds;
                      const isActive = () => selectedRow() === r && selectedCol() === c;
                      const inSel = () => isInRange(r, c);
                      const inFill = () => isInFillPreview(r, c);
                      const isEditing = () => editingKey() === key;
                      const isFillCorner = () =>
                        !isEditing() && r === b().r2 && c === b().c2;
                      const rawEval = () => evaluateCell(key, activeSheet().cells);
                      const hasErr = () => isFormulaError(rawEval());
                      const displayVal = () => formatCellValue(rawEval(), cell()?.style?.format);

                      const borderClasses = () => {
                        if (!inSel()) return '';
                        const cls: string[] = [];
                        if (r === b().r1) cls.push('border-t-2 border-t-primary');
                        if (r === b().r2) cls.push('border-b-2 border-b-primary');
                        if (c === b().c1) cls.push('border-l-2 border-l-primary');
                        if (c === b().c2) cls.push('border-r-2 border-r-primary');
                        return cls.join(' ');
                      };

                      return (
                        <td
                          onMouseDown={(e) => {
                            if (e.button !== 0 || isEditing()) return;
                            focusGrid();
                            if (e.shiftKey) {
                              setRangeEnd({ row: r, col: c });
                            } else {
                              setSelectedRow(r);
                              setSelectedCol(c);
                              setRangeEnd(null);
                              setIsDragging(true);
                            }
                          }}
                          onMouseEnter={() => {
                            if (isFilling()) {
                              setFillTarget({ row: r, col: c });
                            } else if (isDragging()) {
                              setRangeEnd({ row: r, col: c });
                            }
                          }}
                          onDblClick={() => {
                            pushUndo();
                            setSelectedRow(r);
                            setSelectedCol(c);
                            setRangeEnd(null);
                            setEditingKey(key);
                          }}
                          style={{
                            width: `${activeSheet().colWidths?.[c] ?? 120}px`,
                            'background-color': cell()?.style?.bg ?? undefined,
                          }}
                          class={`relative h-7 border-r border-b border-border p-0 outline-none ${
                            inSel()
                              ? `z-[1] ${isActive() ? 'bg-background' : 'bg-primary/10'} ${borderClasses()}`
                              : inFill()
                                ? 'bg-primary/10 outline-1 outline-dashed outline-primary/70'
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
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  setEditingKey(null);
                                  moveCursor(1, 0, false);
                                  focusGrid();
                                } else if (e.key === 'Tab') {
                                  e.preventDefault();
                                  setEditingKey(null);
                                  moveCursor(0, e.shiftKey ? -1 : 1, false);
                                  focusGrid();
                                } else if (e.key === 'Escape') {
                                  setEditingKey(null);
                                  focusGrid();
                                }
                              }}
                              class="size-full bg-background px-1.5 font-mono text-xs text-foreground outline-none select-text"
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

                          <Show when={isFillCorner()}>
                            <div
                              onMouseDown={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setIsFilling(true);
                                setFillTarget({ row: r, col: c });
                              }}
                              title="Drag to fill cells"
                              class="absolute -right-1 -bottom-1 z-20 size-2.5 cursor-crosshair border border-background bg-primary"
                            />
                          </Show>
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
                  focusGrid();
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
                    class="w-20 bg-transparent text-xs outline-none select-text"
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
            <span class="text-primary">{rangeLabel()}</span>
          </Show>
          <span>Count: {stats().count}</span>
          <span>Sum: {stats().sum}</span>
          <span>Avg: {stats().avg}</span>
        </div>
      </footer>
    </div>
  );
}
