import { createEffect, createSignal } from 'solid-js';
import { AppRail, type OfficeApp } from '~/components/app-rail';
import { DocsEditor } from '~/components/docs-editor';
import { SheetsEditor } from '~/components/sheets-editor';
import { Titlebar } from '~/components/titlebar';
import { csvToCells, type SheetTab, sheetToCsv } from '~/lib/formula';
import {
  base64ToArrayBuffer,
  downloadTextFile,
  invokeHusk,
  isHuskConnected,
  pickLocalFile,
} from '~/lib/husk';

const DEFAULT_DOC_HTML = `
  <h1>Welcome to UniPace Docs</h1>
  <p>Your all-in-one local-first office suite built with <strong>Husk</strong>, <strong>Solid 2.0</strong>, <strong>solid-ui</strong>, and <strong>Pace</strong>.</p>
  <h2>Quick Highlights</h2>
  <ul>
    <li>Rich text editing with headings, lists, links, alignment, and tables</li>
    <li>Open Microsoft Word <code>.docx</code> files directly</li>
    <li>Switch to <strong>Sheets</strong> in the top bar for live spreadsheet formulas</li>
    <li>Open and save files natively on desktop with <code>Ctrl+O</code> / <code>Ctrl+S</code></li>
  </ul>
  <p>Start typing here to edit this document...</p>
`;

const DEFAULT_SHEETS: SheetTab[] = [
  {
    id: 'sheet-1',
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
      C2: { raw: '12', style: { align: 'right' } },
      D2: { raw: '=B2*C2', style: { align: 'right' } },
      A3: { raw: 'Cloud Server' },
      B3: { raw: '1', style: { align: 'right' } },
      C3: { raw: '48', style: { align: 'right' } },
      D3: { raw: '=B3*C3', style: { align: 'right' } },
      A4: { raw: 'Storage (TB)' },
      B4: { raw: '3', style: { align: 'right' } },
      C4: { raw: '15', style: { align: 'right' } },
      D4: { raw: '=B4*C4', style: { align: 'right' } },
      A6: { raw: 'Grand Total', style: { bold: true } },
      D6: { raw: '=SUM(D2:D4)', style: { bold: true, align: 'right' } },
      A7: { raw: 'Average Line', style: { italic: true } },
      D7: { raw: '=AVG(D2:D4)', style: { italic: true, align: 'right' } },
    },
  },
];

export default function UniPacePage() {
  const [activeApp, setActiveApp] = createSignal<OfficeApp>('docs');
  const [dark, setDark] = createSignal(true);
  const [ipcConnected, setIpcConnected] = createSignal(false);
  const [maximized, setMaximized] = createSignal(true);
  const [toast, setToast] = createSignal<string | null>(null);

  // Docs state
  const [docHtml, setDocHtml] = createSignal(DEFAULT_DOC_HTML);
  const [docPath, setDocPath] = createSignal('');
  const [docDirty, setDocDirty] = createSignal(false);

  // Sheets state
  const [sheets, setSheets] = createSignal<SheetTab[]>(DEFAULT_SHEETS);
  const [activeSheetId, setActiveSheetId] = createSignal('sheet-1');
  const [sheetPath, setSheetPath] = createSignal('');
  const [sheetDirty, setSheetDirty] = createSignal(false);

  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => setToast(null), 2400);
  }

  function applyTheme(isDark: boolean) {
    setDark(isDark);
    document.documentElement.classList.toggle('dark', isDark);
  }

  const activeFileName = () => {
    const p = activeApp() === 'docs' ? docPath() : sheetPath();
    if (!p) return activeApp() === 'docs' ? 'Untitled Document.html' : 'Untitled Sheet.csv';
    return p.split(/[\\/]/).pop() ?? p;
  };

  async function handleWindowAction(action: 'minimize' | 'toggle_maximize' | 'close') {
    if (!ipcConnected()) return;
    try {
      const res = await invokeHusk<{ maximized?: boolean }>('window_action', { action });
      if (typeof res?.maximized === 'boolean') setMaximized(res.maximized);
    } catch (err) {
      showToast(String(err));
    }
  }

  async function loadDocxBuffer(path: string, arrayBuffer: ArrayBuffer) {
    const { default: mammoth } = await import('mammoth');
    const result = await mammoth.convertToHtml({ arrayBuffer });
    setDocPath(path.replace(/\.docx$/i, '.html'));
    setDocHtml(result.value || '<p></p>');
    setDocDirty(true);
    const warnings = result.messages.length;
    const name = path.split(/[\\/]/).pop() ?? path;
    showToast(warnings > 0 ? `Imported ${name} (${warnings} notes)` : `Imported ${name}`);
  }

  async function handleOpen() {
    const kind = activeApp() === 'sheets' ? 'sheet' : 'doc';
    if (ipcConnected()) {
      try {
        const res = await invokeHusk<{
          cancelled?: boolean;
          path?: string;
          binary?: boolean;
          content?: string;
          contentBase64?: string;
        }>('doc_open', { kind });
        if (res.cancelled || !res.path) return;
        if (kind === 'doc') {
          if (res.binary && res.contentBase64 && res.path.toLowerCase().endsWith('.docx')) {
            await loadDocxBuffer(res.path, base64ToArrayBuffer(res.contentBase64));
          } else {
            setDocPath(res.path);
            setDocHtml(res.content ?? '');
            setDocDirty(false);
            showToast(`Opened ${res.path.split(/[\\/]/).pop()}`);
          }
        } else {
          const parsed = csvToCells(res.content ?? '');
          const name = (res.path.split(/[\\/]/).pop() ?? 'Sheet').replace(/\.[^.]+$/, '');
          const id = `sheet-${Date.now()}`;
          setSheets((prev) => [...prev, { id, name, ...parsed }]);
          setActiveSheetId(id);
          setSheetPath(res.path);
          setSheetDirty(false);
          showToast(`Opened ${res.path.split(/[\\/]/).pop()}`);
        }
      } catch (err) {
        showToast(`Open failed: ${String(err)}`);
      }
      return;
    }

    const picked = await pickLocalFile(
      kind === 'sheet' ? '.csv,.tsv,.txt' : '.docx,.html,.htm,.md,.txt',
    );
    if (!picked) return;
    if (kind === 'doc') {
      if (picked.arrayBuffer && picked.name.toLowerCase().endsWith('.docx')) {
        await loadDocxBuffer(picked.name, picked.arrayBuffer);
      } else {
        setDocPath(picked.name);
        setDocHtml(picked.content ?? '');
        setDocDirty(false);
        showToast(`Opened ${picked.name}`);
      }
    } else {
      const parsed = csvToCells(picked.content ?? '');
      const id = `sheet-${Date.now()}`;
      setSheets((prev) => [...prev, { id, name: picked.name.replace(/\.[^.]+$/, ''), ...parsed }]);
      setActiveSheetId(id);
      setSheetPath(picked.name);
      setSheetDirty(false);
      showToast(`Opened ${picked.name}`);
    }
  }

  async function handleSave() {
    const kind = activeApp() === 'sheets' ? 'sheet' : 'doc';
    const activeSheet = sheets().find((s) => s.id === activeSheetId()) ?? sheets()[0];
    const content = kind === 'doc' ? docHtml() : sheetToCsv(activeSheet);
    const path = kind === 'doc' ? docPath() : sheetPath();
    const defaultName = kind === 'doc' ? 'untitled.html' : `${activeSheet.name}.csv`;

    if (ipcConnected()) {
      try {
        const res = await invokeHusk<{ cancelled?: boolean; path?: string }>('doc_save', {
          kind,
          path,
          content,
          defaultName,
        });
        if (res.cancelled || !res.path) return;
        if (kind === 'doc') {
          setDocPath(res.path);
          setDocDirty(false);
        } else {
          setSheetPath(res.path);
          setSheetDirty(false);
        }
        showToast(`Saved ${res.path.split(/[\\/]/).pop()}`);
      } catch (err) {
        showToast(`Save failed: ${String(err)}`);
      }
      return;
    }

    downloadTextFile(
      defaultName,
      content,
      kind === 'doc' ? 'text/html;charset=utf-8' : 'text/csv;charset=utf-8',
    );
    if (kind === 'doc') setDocDirty(false);
    else setSheetDirty(false);
    showToast(`Downloaded ${defaultName}`);
  }

  createEffect(
    () => true,
    () => {
      applyTheme(true);
      setIpcConnected(isHuskConnected());

      const onKey = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
          e.preventDefault();
          void handleOpen();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void handleSave();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    },
  );

  return (
    <div class="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
      <Titlebar
        activeApp={activeApp()}
        fileName={activeFileName()}
        dirty={activeApp() === 'docs' ? docDirty() : sheetDirty()}
        onOpen={() => void handleOpen()}
        onSave={() => void handleSave()}
        ipcConnected={ipcConnected()}
        maximized={maximized()}
        onWindowAction={(a) => void handleWindowAction(a)}
      />

      <div class="flex min-h-0 flex-1 overflow-hidden">
        <AppRail
          activeApp={activeApp()}
          onChangeApp={setActiveApp}
          dark={dark()}
          onToggleTheme={() => applyTheme(!dark())}
        />

        {activeApp() === 'docs' ? (
          <DocsEditor
            content={docHtml()}
            onChange={(html) => {
              setDocHtml(html);
              setDocDirty(true);
            }}
            onSaveRequest={() => void handleSave()}
          />
        ) : (
          <SheetsEditor
            sheets={sheets()}
            activeSheetId={activeSheetId()}
            onSelectSheet={setActiveSheetId}
            onAddSheet={() => {
              const id = `sheet-${Date.now()}`;
              const nextNum = sheets().length + 1;
              setSheets((prev) => [
                ...prev,
                { id, name: `Sheet${nextNum}`, rows: 30, cols: 12, cells: {} },
              ]);
              setActiveSheetId(id);
              setSheetDirty(true);
            }}
            onRenameSheet={(id, name) => {
              setSheets((prev) => prev.map((s) => (s.id === id ? { ...s, name } : s)));
              setSheetDirty(true);
            }}
            onDeleteSheet={(id) => {
              setSheets((prev) => {
                const filtered = prev.filter((s) => s.id !== id);
                if (activeSheetId() === id && filtered.length > 0) {
                  setActiveSheetId(filtered[0].id);
                }
                return filtered;
              });
              setSheetDirty(true);
            }}
            onUpdateSheet={(updated) => {
              setSheets((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
              setSheetDirty(true);
            }}
            onSaveRequest={() => void handleSave()}
          />
        )}
      </div>

      {toast() && (
        <div class="fixed right-4 bottom-10 z-50 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-md">
          {toast()}
        </div>
      )}
    </div>
  );
}
