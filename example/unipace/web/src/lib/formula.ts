export type NumberFormat = 'plain' | 'currency' | 'percent';

export interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
  bg?: string;
  format?: NumberFormat;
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
  colWidths?: Record<number, number>;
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

export function shiftFormulaRefs(raw: string, dRow: number, dCol: number): string {
  if (!raw.startsWith('=') || (dRow === 0 && dCol === 0)) return raw;
  return raw.replace(/(\$?)([A-Z]+)(\$?)(\d+)/gi, (match, absCol: string, colStr: string, absRow: string, rowStr: string) => {
    const colIdx = absCol ? colLetterToIndex(colStr) : Math.max(0, colLetterToIndex(colStr) + dCol);
    const rowIdx = absRow
      ? Math.max(1, Number.parseInt(rowStr, 10))
      : Math.max(1, Number.parseInt(rowStr, 10) + dRow);
    if (!colStr || !rowStr) return match;
    return `${absCol}${colIndexToLetter(colIdx)}${absRow}${rowIdx}`;
  });
}

export function parseCellRef(ref: string): { row: number; col: number } | null {
  const m = ref.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  if (!m) return null;
  return {
    col: colLetterToIndex(m[1]),
    row: Math.max(0, Number.parseInt(m[2], 10) - 1),
  };
}

export function expandRange(rangeExpr: string): string[] {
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

export function isFormulaError(val: string): boolean {
  return val.startsWith('#') && (val === '#CYCLE!' || val === '#DIV/0!' || val === '#ERR');
}

export function formatCellValue(val: string, fmt?: NumberFormat): string {
  if (!fmt || fmt === 'plain' || val === '' || isFormulaError(val)) return val;
  const n = Number(val);
  if (Number.isNaN(n) || !Number.isFinite(n)) return val;
  if (fmt === 'currency') {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(n);
  }
  if (fmt === 'percent') {
    return `${Number((n * 100).toFixed(2))}%`;
  }
  return val;
}

function splitTopLevelArgs(argsStr: string): string[] {
  const args: string[] = [];
  let depth = 0;
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < argsStr.length; i++) {
    const ch = argsStr[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === '(') {
      depth++;
      current += ch;
    } else if (!inQuotes && ch === ')') {
      depth--;
      current += ch;
    } else if (!inQuotes && depth === 0 && ch === ',') {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() !== '') args.push(current.trim());
  return args;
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
    const resolveToken = (tok: string): string => {
      const t = tok.trim();
      if (t.startsWith('"') && t.endsWith('"')) return t.slice(1, -1);
      if (/^[A-Za-z]+\d+$/.test(t)) return evaluateCell(t, cells, new Set(visited));
      return t;
    };

    const numArgs = (argsStr: string): number[] => {
      const nums: number[] = [];
      for (const trimmed of splitTopLevelArgs(argsStr)) {
        if (!trimmed) continue;
        if (trimmed.includes(':')) {
          for (const k of expandRange(trimmed)) {
            const v = evaluateCell(k, cells, new Set(visited));
            const n = Number(v);
            if (v !== '' && !Number.isNaN(n)) nums.push(n);
          }
        } else {
          const v = resolveToken(trimmed);
          const n = Number(v);
          if (v !== '' && !Number.isNaN(n)) nums.push(n);
        }
      }
      return nums;
    };

    // Handle string-returning top-level functions first
    const upperMatch = expr.match(/^UPPER\s*\((.+)\)$/i);
    if (upperMatch) return resolveToken(upperMatch[1]).toUpperCase();

    const lowerMatch = expr.match(/^LOWER\s*\((.+)\)$/i);
    if (lowerMatch) return resolveToken(lowerMatch[1]).toLowerCase();

    const concatMatch = expr.match(/^CONCAT\s*\((.+)\)$/i);
    if (concatMatch) {
      return splitTopLevelArgs(concatMatch[1])
        .map((a) => (a.includes(':') ? expandRange(a).map((k) => evaluateCell(k, cells, new Set(visited))).join('') : resolveToken(a)))
        .join('');
    }

    const ifMatch = expr.match(/^IF\s*\((.+)\)$/i);
    if (ifMatch) {
      const parts = splitTopLevelArgs(ifMatch[1]);
      if (parts.length < 2) return '#ERR';
      const condRaw = parts[0]
        .replace(/\b([A-Za-z]+\d+)\b/g, (_m, ref: string) => {
          const v = evaluateCell(ref, cells, new Set(visited));
          const n = Number(v);
          return v === '' || Number.isNaN(n) ? JSON.stringify(v) : String(n);
        })
        .replace(/(?<![<>!=])=(?!=)/g, '===');
      // Allow safe comparisons & arithmetic only
      if (!/^[0-9a-zA-Z"'_+\-*/().<>=!\s]+$/.test(condRaw)) return '#ERR';
      const ok = Boolean(Function(`"use strict"; return (${condRaw})`)());
      const branch = ok ? parts[1] : (parts[2] ?? '');
      return branch.startsWith('"') && branch.endsWith('"')
        ? branch.slice(1, -1)
        : evaluateCell(branch, { ...cells, __TMP__: { raw: `=${branch}` } }, new Set(visited));
    }

    let replaced = expr.replace(
      /\b(SUM|AVG|AVERAGE|MIN|MAX|COUNT|MEDIAN|ROUND)\s*\(([^)]*)\)/gi,
      (_match, fnName: string, argsStr: string) => {
        const fn = fnName.toUpperCase();
        if (fn === 'ROUND') {
          const parts = splitTopLevelArgs(argsStr);
          const val = numArgs(parts[0] ?? '0')[0] ?? 0;
          const decimals = numArgs(parts[1] ?? '0')[0] ?? 0;
          const f = 10 ** decimals;
          return String(Math.round(val * f) / f);
        }
        const nums = numArgs(argsStr);
        if (fn === 'COUNT') return String(nums.length);
        if (nums.length === 0) return '0';
        if (fn === 'SUM') return String(nums.reduce((a, b) => a + b, 0));
        if (fn === 'AVG' || fn === 'AVERAGE') {
          return String(nums.reduce((a, b) => a + b, 0) / nums.length);
        }
        if (fn === 'MIN') return String(Math.min(...nums));
        if (fn === 'MAX') return String(Math.max(...nums));
        if (fn === 'MEDIAN') {
          const sorted = [...nums].sort((a, b) => a - b);
          const mid = Math.floor(sorted.length / 2);
          return String(
            sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid],
          );
        }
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

export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const inner = Array.from(el.childNodes).map(walk).join('');
    if (tag === 'h1') return `# ${inner.trim()}\n\n`;
    if (tag === 'h2') return `## ${inner.trim()}\n\n`;
    if (tag === 'h3') return `### ${inner.trim()}\n\n`;
    if (tag === 'p') return `${inner.trim()}\n\n`;
    if (tag === 'strong' || tag === 'b') return `**${inner}**`;
    if (tag === 'em' || tag === 'i') return `*${inner}*`;
    if (tag === 'code') return `\`${inner}\``;
    if (tag === 'a') return `[${inner}](${el.getAttribute('href') ?? ''})`;
    if (tag === 'blockquote') return `> ${inner.trim()}\n\n`;
    if (tag === 'li') return `- ${inner.trim()}\n`;
    if (tag === 'ul' || tag === 'ol') return `${inner}\n`;
    if (tag === 'hr') return `\n---\n\n`;
    if (tag === 'br') return '\n';
    if (tag === 'pre') return `\`\`\`\n${el.textContent ?? ''}\n\`\`\`\n\n`;
    return inner;
  };
  return Array.from(doc.body.childNodes).map(walk).join('').trim() + '\n';
}
