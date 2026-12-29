import type { SheetTab } from '~/lib/formula';

export type SlideLayout = 'title' | 'content' | 'two-col' | 'blank';
export type SlideTheme = 'slate' | 'paper' | 'emerald' | 'ocean' | 'sunset';

export interface SlideTextStyle {
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  color?: string;
}

export interface SlideItem {
  id: string;
  title: string;
  subtitle?: string;
  body: string;
  bodyRight?: string;
  notes?: string;
  imageUrl?: string;
  textStyle?: SlideTextStyle;
  layout: SlideLayout;
  theme: SlideTheme;
}

export interface RecentFile {
  path: string;
  name: string;
  kind: 'doc' | 'sheet' | 'slides';
  openedAt: number;
}

const RECENTS_KEY = 'unipace:recents';
const DRAFT_DOC_KEY = 'unipace:draft-doc';
const DRAFT_SHEETS_KEY = 'unipace:draft-sheets';
const DRAFT_SLIDES_KEY = 'unipace:draft-slides';

export function loadRecents(): RecentFile[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RecentFile[]) : [];
  } catch {
    return [];
  }
}

export function addRecent(entry: Omit<RecentFile, 'openedAt'>): RecentFile[] {
  const prev = loadRecents().filter((r) => r.path !== entry.path);
  const next: RecentFile[] = [{ ...entry, openedAt: Date.now() }, ...prev].slice(0, 12);
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearRecents(): void {
  try {
    localStorage.removeItem(RECENTS_KEY);
  } catch {
    // ignore
  }
}

export function saveDocDraft(html: string, path: string): void {
  try {
    localStorage.setItem(DRAFT_DOC_KEY, JSON.stringify({ html, path, savedAt: Date.now() }));
  } catch {
    // ignore
  }
}

export function loadDocDraft(): { html: string; path: string } | null {
  try {
    const raw = localStorage.getItem(DRAFT_DOC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { html?: string; path?: string };
    if (typeof parsed.html === 'string') {
      return { html: parsed.html, path: parsed.path ?? '' };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSheetsDraft(sheets: SheetTab[], path: string): void {
  try {
    localStorage.setItem(
      DRAFT_SHEETS_KEY,
      JSON.stringify({ sheets, path, savedAt: Date.now() }),
    );
  } catch {
    // ignore
  }
}

export function loadSheetsDraft(): { sheets: SheetTab[]; path: string } | null {
  try {
    const raw = localStorage.getItem(DRAFT_SHEETS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sheets?: SheetTab[]; path?: string };
    if (Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
      return { sheets: parsed.sheets, path: parsed.path ?? '' };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSlidesDraft(slides: SlideItem[], path: string): void {
  try {
    localStorage.setItem(
      DRAFT_SLIDES_KEY,
      JSON.stringify({ slides, path, savedAt: Date.now() }),
    );
  } catch {
    // ignore
  }
}

export function loadSlidesDraft(): { slides: SlideItem[]; path: string } | null {
  try {
    const raw = localStorage.getItem(DRAFT_SLIDES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { slides?: SlideItem[]; path?: string };
    if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
      return { slides: parsed.slides, path: parsed.path ?? '' };
    }
    return null;
  } catch {
    return null;
  }
}

export const DEFAULT_SLIDES: SlideItem[] = [
  {
    id: 'slide-1',
    layout: 'title',
    theme: 'emerald',
    title: 'UniPace Slides',
    subtitle: 'Fast, local-first presentations built with Husk + Solid 2.0',
    body: '',
    notes: 'Welcome everyone to the presentation.',
  },
  {
    id: 'slide-2',
    layout: 'content',
    theme: 'slate',
    title: 'Why UniPace?',
    body: '• 652 KB native Pace binary & 636 KB .deb\n• Zero idle CPU with OS WebKitGTK\n• Docs, Sheets, and Slides in one lightweight suite\n• Local-first files (.docx, .xlsx, .csv, .md, .uslides)',
    notes: 'Highlight the small package size and fast startup.',
  },
  {
    id: 'slide-3',
    layout: 'two-col',
    theme: 'ocean',
    title: 'Docs vs Sheets vs Slides',
    body: 'Docs & Sheets\n• Rich text & .docx preview\n• Formula bar & fill handle\n• .xlsx / CSV import & export',
    bodyRight: 'Slides\n• 16:9 widescreen editor\n• Theme & layout presets\n• Fullscreen Present Mode',
    notes: 'Walk through each module briefly.',
  },
];

export const SLIDE_TEMPLATE = {
  id: 'pitch-deck',
  title: 'Slide Deck',
  desc: '16:9 presentation with themes & notes',
  slides: (): SlideItem[] => DEFAULT_SLIDES.map((s) => ({ ...s, id: `${s.id}-${Date.now()}` })),
};

export const DOC_TEMPLATES = [
  {
    id: 'blank-doc',
    title: 'Blank Document',
    desc: 'Start with a clean page',
    html: '<p><br/></p>',
  },
  {
    id: 'meeting-notes',
    title: 'Meeting Notes',
    desc: 'Agenda, attendees, and action items',
    html: `
      <h1>Meeting Notes</h1>
      <p><strong>Date:</strong> ${new Date().toLocaleDateString()} &nbsp;|&nbsp; <strong>Attendees:</strong> </p>
      <h2>Agenda</h2>
      <ul><li>Topic 1</li><li>Topic 2</li></ul>
      <h2>Key Decisions</h2>
      <p>Summarize the decisions agreed upon during the meeting.</p>
      <h2>Action Items</h2>
      <ul><li>[ ] Owner — Task description (Due date)</li></ul>
    `,
  },
];

export const SHEET_TEMPLATES: { id: string; title: string; desc: string; sheet: () => SheetTab }[] = [
  {
    id: 'budget',
    title: 'Budget Tracker',
    desc: 'Line items with SUM & AVG formulas',
    sheet: () => ({
      id: `sheet-${Date.now()}`,
      name: 'Budget',
      rows: 30,
      cols: 12,
      cells: {
        A1: { raw: 'Item', style: { bold: true } },
        B1: { raw: 'Qty', style: { bold: true, align: 'right' } },
        C1: { raw: 'Unit Price', style: { bold: true, align: 'right' } },
        D1: { raw: 'Total', style: { bold: true, align: 'right' } },
        A2: { raw: 'Domain Name' },
        B2: { raw: '2', style: { align: 'right' } },
        C2: { raw: '12', style: { align: 'right', format: 'currency' } },
        D2: { raw: '=B2*C2', style: { align: 'right', format: 'currency' } },
        A3: { raw: 'Cloud Server' },
        B3: { raw: '1', style: { align: 'right' } },
        C3: { raw: '48', style: { align: 'right', format: 'currency' } },
        D3: { raw: '=B3*C3', style: { align: 'right', format: 'currency' } },
        A4: { raw: 'Storage (TB)' },
        B4: { raw: '3', style: { align: 'right' } },
        C4: { raw: '15', style: { align: 'right', format: 'currency' } },
        D4: { raw: '=B4*C4', style: { align: 'right', format: 'currency' } },
        A6: { raw: 'Grand Total', style: { bold: true } },
        D6: { raw: '=SUM(D2:D4)', style: { bold: true, align: 'right', format: 'currency' } },
        A7: { raw: 'Average Line', style: { italic: true } },
        D7: { raw: '=AVG(D2:D4)', style: { italic: true, align: 'right', format: 'currency' } },
      },
    }),
  },
  {
    id: 'invoice',
    title: 'Invoice',
    desc: 'Client billing with tax & total',
    sheet: () => ({
      id: `sheet-${Date.now()}`,
      name: 'Invoice',
      rows: 25,
      cols: 8,
      cells: {
        A1: { raw: 'INVOICE', style: { bold: true } },
        A2: { raw: 'Client:' },
        B2: { raw: 'Acme Corp' },
        A4: { raw: 'Description', style: { bold: true } },
        B4: { raw: 'Hours', style: { bold: true, align: 'right' } },
        C4: { raw: 'Rate', style: { bold: true, align: 'right' } },
        D4: { raw: 'Amount', style: { bold: true, align: 'right' } },
        A5: { raw: 'Design & Architecture' },
        B5: { raw: '12', style: { align: 'right' } },
        C5: { raw: '95', style: { align: 'right', format: 'currency' } },
        D5: { raw: '=B5*C5', style: { align: 'right', format: 'currency' } },
        A6: { raw: 'Implementation' },
        B6: { raw: '20', style: { align: 'right' } },
        C6: { raw: '95', style: { align: 'right', format: 'currency' } },
        D6: { raw: '=B6*C6', style: { align: 'right', format: 'currency' } },
        C8: { raw: 'Subtotal', style: { bold: true, align: 'right' } },
        D8: { raw: '=SUM(D5:D6)', style: { align: 'right', format: 'currency' } },
        C9: { raw: 'Tax (10%)', style: { align: 'right' } },
        D9: { raw: '=ROUND(D8*0.1, 2)', style: { align: 'right', format: 'currency' } },
        C10: { raw: 'Total Due', style: { bold: true, align: 'right' } },
        D10: { raw: '=D8+D9', style: { bold: true, align: 'right', format: 'currency' } },
      },
    }),
  },
];
