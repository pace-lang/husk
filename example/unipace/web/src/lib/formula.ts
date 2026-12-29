export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
}

export interface CellData {
  raw: string;
  style?: CellStyle;
}

export interface SheetTab {
  id: string;
  name: string;
  rows: number;
  cols: number;
  cells: Record<string, CellData>;
}

export function colIndexToLetter(index: number): string {
  let n = index;
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export function colLetterToIndex(letter: string): number {
  let result = 0;
  const upper = letter.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    result = result * 26 + (upper.charCodeAt(i) - 64);
  }
  return result - 1;
}

export function cellKey(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  return {
    col: colLetterToIndex(m[1]),
    row: Math.max(0, Number.parseInt(m[2], 10) - 1),
  };
}

function expandRange(rangeExpr: string): string[] {
  const parts = rangeExpr.split(':');
  if (parts.length !== 2) return [rangeExpr.trim().toUpperCase()];
  const start = parseCellRef(parts[0]);
  const end = parseCellRef(parts[1]);
  if (!start || !end) return [];
  const r1 = Math.min(start.row, end.row);
  const r2 = Math.max(start.row, end.row);
  const c1 = Math.min(start.col, end.col);
  const c2 = Math.max(start.col, end.col);
  const keys: string[] = [];
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      keys.push(cellKey(r, c));
    }
  }
  return keys;
}

export function evaluateCell(
  key: string,
  cells: Record<string, CellData>,
  visited = new Set<string>(),
): string {
  const upper = key.toUpperCase();
  const raw = cells[upper]?.raw ?? '';
  if (!raw.startsWith('=')) return raw;
  if (visited.has(upper)) return '#CYCLE!';
  visited.add(upper);

  try {
    const expr = raw.slice(1).trim();
    const numArgs = (argsStr: string): number[] => {
      const nums: number[] = [];
      for (const token of argsStr.split(',')) {
        const trimmed = token.trim();
        if (!trimmed) continue;
        if (trimmed.includes(':')) {
          for (const k of expandRange(trimmed)) {
            const v = evaluateCell(k, cells, new Set(visited));
            const n = Number(v);
            if (v !== '' && !Number.isNaN(n)) nums.push(n);
          }
        } else if (/^[A-Za-z]+\d+$/.test(trimmed)) {
          const v = evaluateCell(trimmed, cells, new Set(visited));
          const n = Number(v);
          if (v !== '' && !Number.isNaN(n)) nums.push(n);
        } else {
          const n = Number(trimmed);
          if (!Number.isNaN(n)) nums.push(n);
        }
      }
      return nums;
    };

    let replaced = expr.replace(
      /\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT)\s*\(([^)]*)\)/gi,
      (_match, fnName: string, argsStr: string) => {
        const fn = fnName.toUpperCase();
        const nums = numArgs(argsStr);
        if (fn === 'COUNT') return String(nums.length);
        if (nums.length === 0) return '0';
        if (fn === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
        if (fn === 'AVG' || fn === 'AVERAGE') {
          return String(nums.reduce((a, b) => a + b, 0) / nums.length);
        }
        if (fn === 'MIN') return String(Math.min(...nums));
        if (fn === 'MAX') return String(Math.max(...nums));
        return '0';
      },
    );

    replaced = replaced.replace(/\b([A-Za-z]+\d+)\b/g, (_m, ref: string) => {
      const v = evaluateCell(ref, cells, new Set(visited));
      const n = Number(v);
      return v === '' || Number.isNaN(n) ? '0' : String(n);
    });

    if (!/^[0-9+\-*/().\s]+$/.test(replaced)) {
      return '#ERR';
    }
    const result = Function(`"use strict"; return (${replaced})`)() as unknown;
    if (typeof result !== 'number' || !Number.isFinite(result)) return '#DIV/0!';
    return Number.isInteger(result) ? String(result) : String(Number(result.toFixed(6)));
  } catch {
    return '#ERR';
  }
}

export function sheetToCsv(sheet: SheetTab): string {
  const lines: string[] = [];
  let maxRow = 0;
  let maxCol = 0;
  for (const key of Object.keys(sheet.cells)) {
    const val = sheet.cells[key]?.raw ?? '';
    if (!val) continue;
    const ref = parseCellRef(key);
    if (!ref) continue;
    if (ref.row > maxRow) maxRow = ref.row;
    if (ref.col > maxCol) maxCol = ref.col;
  }
  for (let r = 0; r <= maxRow; r++) {
    const cols: string[] = [];
    for (let c = 0; c <= maxCol; c++) {
      const val = sheet.cells[cellKey(r, c)]?.raw ?? '';
      if (/[",\n\r]/.test(val)) {
        cols.push(`"${val.replace(/"/g, '""')}"`);
      } else {
        cols.push(val);
      }
    }
    lines.push(cols.join(','));
  }
  return lines.join('\n');
}

export function csvToCells(csv: string): {
  cells: Record<string, CellData>;
  rows: number;
  cols: number;
} {
  const cells: Record<string, CellData> = {};
  const lines = csv.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let maxCols = 12;
  const rows = Math.max(30, lines.length + 5);

  lines.forEach((line, r) => {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        values.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    values.push(current);
    if (values.length > maxCols) maxCols = values.length;
    values.forEach((val, c) => {
      if (val !== '') {
        cells[cellKey(r, c)] = { raw: val };
      }
    });
  });

  return { cells, rows, cols: maxCols };
}
