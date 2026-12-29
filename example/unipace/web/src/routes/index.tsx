import { createEffect, createMemo, createSignal, For, lazy, Loading, Show } from 'solid-js';
import { AppRail, type OfficeApp } from '~/components/app-rail';
import { HomeView } from '~/components/home-view';
import { Titlebar } from '~/components/titlebar';

const DocsEditor = lazy(() =>
  import('~/components/docs-editor').then((m) => ({ default: m.DocsEditor })),
);
const SheetsEditor = lazy(() =>
  import('~/components/sheets-editor').then((m) => ({ default: m.SheetsEditor })),
);
const SlidesEditor = lazy(() =>
  import('~/components/slides-editor').then((m) => ({ default: m.SlidesEditor })),
);
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import { cellKey, csvToCells, type SheetTab, sheetToCsv } from '~/lib/formula';
import {
  base64ToArrayBuffer,
  downloadTextFile,
  invokeHusk,
  isHuskConnected,
  pickLocalFile,
} from '~/lib/husk';
import {
  addRecent,
  clearRecents,
  DEFAULT_SLIDES,
  loadDocDraft,
  loadRecents,
  loadSheetsDraft,
  loadSlidesDraft,
  type RecentFile,
  saveDocDraft,
  saveSheetsDraft,
  saveSlidesDraft,
  SHEET_TEMPLATES,
  SLIDE_TEMPLATE,
  type SlideItem,
} from '~/lib/storage';

const DEFAULT_DOC_HTML = `
  <h1>Welcome to UniPace Docs</h1>
  <p>Your all-in-one local-first office suite built with <strong>Husk</strong>, <strong>Solid 2.0</strong>, <strong>solid-ui</strong>, and <strong>Pace</strong>.</p>
  <h2>Quick Highlights</h2>
  <ul>
    <li>Rich text editing with headings, lists, links, images, Find &amp; Replace, and Markdown export</li>
    <li>Open Microsoft Word <code>.docx</code> and Excel <code>.xlsx</code> files directly</li>
    <li>Switch to <strong>Sheets</strong> for live formulas, range selection, undo/redo, and formatting</li>
    <li>Press <code>Ctrl+K</code> anytime for the Command Palette</li>
  </ul>
  <p>Start typing here to edit this document...</p>
`;

export default function UniPacePage() {
  const initialDoc = typeof window !== 'undefined' ? loadDocDraft() : null;
  const initialSheets = typeof window !== 'undefined' ? loadSheetsDraft() : null;
  const initialSlides = typeof window !== 'undefined' ? loadSlidesDraft() : null;

  const [activeApp, setActiveApp] = createSignal<OfficeApp>('home');
  const [dark, setDark] = createSignal(true);
  const [ipcConnected, setIpcConnected] = createSignal(false);
  const [maximized, setMaximized] = createSignal(true);
  const [toast, setToast] = createSignal<string | null>(null);
  const [recents, setRecents] = createSignal<RecentFile[]>(
    typeof window !== 'undefined' ? loadRecents() : [],
  );

  // Command palette
  const [paletteOpen, setPaletteOpen] = createSignal(false);
  const [paletteQuery, setPaletteQuery] = createSignal('');

  // Docs state
  const [docHtml, setDocHtml] = createSignal(initialDoc?.html ?? DEFAULT_DOC_HTML);
  const [docPath, setDocPath] = createSignal(initialDoc?.path ?? '');
  const [docDirty, setDocDirty] = createSignal(false);

  // Sheets state
  const defaultSheet = SHEET_TEMPLATES[0].sheet();
  const [sheets, setSheets] = createSignal<SheetTab[]>(initialSheets?.sheets ?? [defaultSheet]);
  const [activeSheetId, setActiveSheetId] = createSignal(
    (initialSheets?.sheets ?? [defaultSheet])[0].id,
  );
  const [sheetPath, setSheetPath] = createSignal(initialSheets?.path ?? '');
  const [sheetDirty, setSheetDirty] = createSignal(false);

  // Slides state
  const [slides, setSlides] = createSignal<SlideItem[]>(initialSlides?.slides ?? DEFAULT_SLIDES);
  const [activeSlideId, setActiveSlideId] = createSignal(
    (initialSlides?.slides ?? DEFAULT_SLIDES)[0].id,
  );
  const [slidesPath, setSlidesPath] = createSignal(initialSlides?.path ?? '');
  const [slidesDirty, setSlidesDirty] = createSignal(false);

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

  function syncDirty(dirty: boolean) {
    if (ipcConnected()) {
      void invokeHusk('set_dirty', { dirty }).catch(() => {});
    }
  }

  const anyDirty = () => docDirty() || sheetDirty() || slidesDirty();

  createEffect(anyDirty, (dirty) => {
    syncDirty(dirty);
  });

  // Auto-save drafts locally (debounced to avoid serializing on every keystroke)
  let docDraftTimer: ReturnType<typeof setTimeout> | undefined;
  let sheetsDraftTimer: ReturnType<typeof setTimeout> | undefined;
  let slidesDraftTimer: ReturnType<typeof setTimeout> | undefined;
  createEffect(docHtml, (html) => {
    if (docDraftTimer) clearTimeout(docDraftTimer);
    docDraftTimer = setTimeout(() => saveDocDraft(html, docPath()), 400);
  });
  createEffect(sheets, (list) => {
    if (sheetsDraftTimer) clearTimeout(sheetsDraftTimer);
    sheetsDraftTimer = setTimeout(() => saveSheetsDraft(list, sheetPath()), 400);
  });
  createEffect(slides, (list) => {
    if (slidesDraftTimer) clearTimeout(slidesDraftTimer);
    slidesDraftTimer = setTimeout(() => saveSlidesDraft(list, slidesPath()), 400);
  });

  const activeFileName = () => {
    if (activeApp() === 'slides') {
      const p = slidesPath();
      return p ? (p.split(/[\\/]/).pop() ?? p) : 'Untitled Deck.uslides';
    }
    const p = activeApp() === 'sheets' ? sheetPath() : docPath();
    if (!p) return activeApp() === 'sheets' ? 'Untitled Sheet.xlsx' : 'Untitled Document.html';
    return p.split(/[\\/]/).pop() ?? p;
  };

  function rememberFile(path: string, kind: 'doc' | 'sheet' | 'slides') {
    const name = path.split(/[\\/]/).pop() ?? path;
    setRecents(addRecent({ path, name, kind }));
  }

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
    const name = path.split(/[\\/]/).pop() ?? path;
    try {
      const { renderAsync } = await import('docx-preview');
      const container = document.createElement('div');
      await renderAsync(arrayBuffer, container, container, {
        className: 'docx',
        inWrapper: false,
        ignoreWidth: true,
        ignoreHeight: true,
        ignoreFonts: false,
        breakPages: false,
        useBase64URL: true,
        renderHeaders: true,
        renderFooters: true,
        renderFootnotes: true,
      });
      setDocPath(path.replace(/\.docx$/i, '.html'));
      setDocHtml(container.innerHTML || '<p></p>');
      setDocDirty(true);
      setActiveApp('docs');
      rememberFile(path, 'doc');
      showToast(`Opened ${name} (styles preserved)`);
    } catch {
      const { default: mammoth } = await import('mammoth');
      const result = await mammoth.convertToHtml({ arrayBuffer });
      setDocPath(path.replace(/\.docx$/i, '.html'));
      setDocHtml(result.value || '<p></p>');
      setDocDirty(true);
      setActiveApp('docs');
      rememberFile(path, 'doc');
      showToast(`Imported ${name}`);
    }
  }

  async function loadXlsxBuffer(path: string, arrayBuffer: ArrayBuffer) {
    const XLSX = await import('xlsx');
    const wb = XLSX.read(arrayBuffer, { type: 'array' });
    const imported: SheetTab[] = wb.SheetNames.map((sheetName, idx) => {
      const ws = wb.Sheets[sheetName];
      const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false }) as string[][];
      const cells: SheetTab['cells'] = {};
      let maxCols = 12;
      aoa.forEach((row, r) => {
        if (row.length > maxCols) maxCols = row.length;
        row.forEach((val, c) => {
          if (val !== undefined && val !== null && String(val) !== '') {
            cells[cellKey(r, c)] = { raw: String(val) };
          }
        });
      });
      return {
        id: `sheet-${Date.now()}-${idx}`,
        name: sheetName,
        rows: Math.max(30, aoa.length + 5),
        cols: maxCols,
        cells,
      };
    });
    if (imported.length > 0) {
      setSheets(imported);
      setActiveSheetId(imported[0].id);
      setSheetPath(path);
      setSheetDirty(false);
      setActiveApp('sheets');
      rememberFile(path, 'sheet');
      showToast(`Imported ${path.split(/[\\/]/).pop()}`);
    }
  }

  async function handleOpen(explicitKind?: 'doc' | 'sheet' | 'slides') {
    const kind =
      explicitKind ??
      (activeApp() === 'sheets' ? 'sheet' : activeApp() === 'slides' ? 'slides' : 'doc');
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
        const lower = res.path.toLowerCase();
        if (kind === 'slides') {
          if (res.binary && res.contentBase64 && lower.endsWith('.pptx')) {
            const { importPptxBuffer } = await import('~/lib/pptx-import');
            const imported = await importPptxBuffer(base64ToArrayBuffer(res.contentBase64));
            if (imported.length > 0) {
              setSlides(imported);
              setActiveSlideId(imported[0].id);
              setSlidesPath(res.path.replace(/\.pptx$/i, '.uslides'));
              setSlidesDirty(true);
              setActiveApp('slides');
              rememberFile(res.path, 'slides');
              showToast(`Imported ${res.path.split(/[\\/]/).pop()} (${imported.length} slides)`);
            }
          } else {
            const parsed = JSON.parse(res.content ?? '{}') as { slides?: SlideItem[] };
            if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
              setSlides(parsed.slides);
              setActiveSlideId(parsed.slides[0].id);
              setSlidesPath(res.path);
              setSlidesDirty(false);
              setActiveApp('slides');
              rememberFile(res.path, 'slides');
              showToast(`Opened ${res.path.split(/[\\/]/).pop()}`);
            }
          }
        } else if (kind === 'doc') {
          if (res.binary && res.contentBase64 && lower.endsWith('.docx')) {
            await loadDocxBuffer(res.path, base64ToArrayBuffer(res.contentBase64));
          } else {
            setDocPath(res.path);
            setDocHtml(res.content ?? '');
            setDocDirty(false);
            setActiveApp('docs');
            rememberFile(res.path, 'doc');
            showToast(`Opened ${res.path.split(/[\\/]/).pop()}`);
          }
        } else if (res.binary && res.contentBase64 && (lower.endsWith('.xlsx') || lower.endsWith('.xls'))) {
          await loadXlsxBuffer(res.path, base64ToArrayBuffer(res.contentBase64));
        } else {
          const parsed = csvToCells(res.content ?? '');
          const name = (res.path.split(/[\\/]/).pop() ?? 'Sheet').replace(/\.[^.]+$/, '');
          const id = `sheet-${Date.now()}`;
          setSheets((prev) => [...prev, { id, name, ...parsed }]);
          setActiveSheetId(id);
          setSheetPath(res.path);
          setSheetDirty(false);
          setActiveApp('sheets');
          rememberFile(res.path, 'sheet');
          showToast(`Opened ${res.path.split(/[\\/]/).pop()}`);
        }
      } catch (err) {
        showToast(`Open failed: ${String(err)}`);
      }
      return;
    }

    const picked = await pickLocalFile(
      kind === 'sheet'
        ? '.xlsx,.xls,.csv,.tsv,.txt'
        : kind === 'slides'
          ? '.pptx,.uslides,.json'
          : '.docx,.html,.htm,.md,.txt',
    );
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    if (kind === 'slides') {
      if (picked.arrayBuffer && lower.endsWith('.pptx')) {
        const { importPptxBuffer } = await import('~/lib/pptx-import');
        const imported = await importPptxBuffer(picked.arrayBuffer);
        if (imported.length > 0) {
          setSlides(imported);
          setActiveSlideId(imported[0].id);
          setSlidesPath(picked.name.replace(/\.pptx$/i, '.uslides'));
          setSlidesDirty(true);
          setActiveApp('slides');
          showToast(`Imported ${picked.name} (${imported.length} slides)`);
        }
      } else {
        const parsed = JSON.parse(picked.content ?? '{}') as { slides?: SlideItem[] };
        if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
          setSlides(parsed.slides);
          setActiveSlideId(parsed.slides[0].id);
          setSlidesPath(picked.name);
          setSlidesDirty(false);
          setActiveApp('slides');
          showToast(`Opened ${picked.name}`);
        }
      }
    } else if (kind === 'doc') {
      if (picked.arrayBuffer && lower.endsWith('.docx')) {
        await loadDocxBuffer(picked.name, picked.arrayBuffer);
      } else {
        setDocPath(picked.name);
        setDocHtml(picked.content ?? '');
        setDocDirty(false);
        setActiveApp('docs');
        showToast(`Opened ${picked.name}`);
      }
    } else if (picked.arrayBuffer && (lower.endsWith('.xlsx') || lower.endsWith('.xls'))) {
      await loadXlsxBuffer(picked.name, picked.arrayBuffer);
    } else {
      const parsed = csvToCells(picked.content ?? '');
      const id = `sheet-${Date.now()}`;
      setSheets((prev) => [...prev, { id, name: picked.name.replace(/\.[^.]+$/, ''), ...parsed }]);
      setActiveSheetId(id);
      setSheetPath(picked.name);
      setSheetDirty(false);
      setActiveApp('sheets');
      showToast(`Opened ${picked.name}`);
    }
  }

  async function handleOpenRecent(entry: RecentFile) {
    if (!ipcConnected()) {
      showToast('Reopening local paths requires the desktop app');
      return;
    }
    try {
      const res = await invokeHusk<{
        path: string;
        binary?: boolean;
        content?: string;
        contentBase64?: string;
      }>('doc_read_path', { path: entry.path });
      const lower = res.path.toLowerCase();
      if (entry.kind === 'doc') {
        if (res.binary && res.contentBase64 && lower.endsWith('.docx')) {
          await loadDocxBuffer(res.path, base64ToArrayBuffer(res.contentBase64));
        } else {
          setDocPath(res.path);
          setDocHtml(res.content ?? '');
          setDocDirty(false);
          setActiveApp('docs');
          rememberFile(res.path, 'doc');
        }
      } else if (res.binary && res.contentBase64 && (lower.endsWith('.xlsx') || lower.endsWith('.xls'))) {
        await loadXlsxBuffer(res.path, base64ToArrayBuffer(res.contentBase64));
      } else {
        const parsed = csvToCells(res.content ?? '');
        const id = `sheet-${Date.now()}`;
        setSheets((prev) => [...prev, { id, name: entry.name.replace(/\.[^.]+$/, ''), ...parsed }]);
        setActiveSheetId(id);
        setSheetPath(res.path);
        setSheetDirty(false);
        setActiveApp('sheets');
        rememberFile(res.path, 'sheet');
      }
    } catch (err) {
      showToast(`Could not reopen: ${String(err)}`);
    }
  }

  async function handleSave() {
    if (activeApp() === 'home') return;
    const kind =
      activeApp() === 'sheets' ? 'sheet' : activeApp() === 'slides' ? 'slides' : 'doc';
    const activeSheet = sheets().find((s) => s.id === activeSheetId()) ?? sheets()[0];
    const content =
      kind === 'doc'
        ? docHtml()
        : kind === 'slides'
          ? JSON.stringify({ version: 1, slides: slides() }, null, 2)
          : sheetToCsv(activeSheet);
    const path =
      kind === 'doc' ? docPath() : kind === 'slides' ? slidesPath() : sheetPath();
    const defaultName =
      kind === 'doc'
        ? 'untitled.html'
        : kind === 'slides'
          ? 'deck.uslides'
          : `${activeSheet.name}.csv`;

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
          rememberFile(res.path, 'doc');
        } else if (kind === 'slides') {
          setSlidesPath(res.path);
          setSlidesDirty(false);
          rememberFile(res.path, 'slides');
        } else {
          setSheetPath(res.path);
          setSheetDirty(false);
          rememberFile(res.path, 'sheet');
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
      kind === 'doc'
        ? 'text/html;charset=utf-8'
        : kind === 'slides'
          ? 'application/json'
          : 'text/csv;charset=utf-8',
    );
    if (kind === 'doc') setDocDirty(false);
    else if (kind === 'slides') setSlidesDirty(false);
    else setSheetDirty(false);
    showToast(`Downloaded ${defaultName}`);
  }

  function handleNew(explicitKind?: 'doc' | 'sheet' | 'slides') {
    const kind =
      explicitKind ??
      (activeApp() === 'sheets' ? 'sheet' : activeApp() === 'slides' ? 'slides' : 'doc');
    if (kind === 'doc') {
      setDocHtml('<p><br/></p>');
      setDocPath('');
      setDocDirty(false);
      setActiveApp('docs');
      showToast('New blank document');
    } else if (kind === 'slides') {
      const next = SLIDE_TEMPLATE.slides();
      setSlides(next);
      setActiveSlideId(next[0].id);
      setSlidesPath('');
      setSlidesDirty(false);
      setActiveApp('slides');
      showToast('New slide deck');
    } else {
      const id = `sheet-${Date.now()}`;
      setSheets([{ id, name: 'Sheet1', rows: 30, cols: 12, cells: {} }]);
      setActiveSheetId(id);
      setSheetPath('');
      setSheetDirty(false);
      setActiveApp('sheets');
      showToast('New blank spreadsheet');
    }
  }

  const commands = createMemo(() => [
    { label: 'New Blank Document (Ctrl+N)', run: () => handleNew('doc') },
    { label: 'New Blank Spreadsheet', run: () => handleNew('sheet') },
    { label: 'New Slide Deck', run: () => handleNew('slides') },
    { label: 'Go to Home & Templates', run: () => setActiveApp('home') },
    { label: 'Switch to Docs (Word)', run: () => setActiveApp('docs') },
    { label: 'Switch to Sheets (Excel)', run: () => setActiveApp('sheets') },
    { label: 'Switch to Slides (Presentations)', run: () => setActiveApp('slides') },
    { label: 'Open Document (.docx / .html / .md)', run: () => void handleOpen('doc') },
    { label: 'Open Spreadsheet (.xlsx / .csv)', run: () => void handleOpen('sheet') },
    { label: 'Save Active File (Ctrl+S)', run: () => void handleSave() },
    { label: 'Toggle Light / Dark Theme', run: () => applyTheme(!dark()) },
    { label: 'Print / Save as PDF', run: () => window.print() },
  ]);

  const filteredCommands = createMemo(() => {
    const q = paletteQuery().trim().toLowerCase();
    if (!q) return commands();
    return commands().filter((c) => c.label.toLowerCase().includes(q));
  });

  createEffect(
    () => true,
    () => {
      applyTheme(true);
      setIpcConnected(isHuskConnected());

      const onKey = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
          e.preventDefault();
          handleNew();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
          e.preventDefault();
          void handleOpen();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void handleSave();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          setPaletteQuery('');
          setPaletteOpen((v) => !v);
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
        dirty={
          activeApp() === 'docs'
            ? docDirty()
            : activeApp() === 'slides'
              ? slidesDirty()
              : sheetDirty()
        }
        onNew={() => handleNew()}
        onOpen={() => void handleOpen()}
        onSave={() => void handleSave()}
        onOpenPalette={() => {
          setPaletteQuery('');
          setPaletteOpen(true);
        }}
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

        <Show when={activeApp() === 'home'}>
          <HomeView
            recents={recents()}
            onOpenRecent={(entry) => void handleOpenRecent(entry)}
            onClearRecents={() => {
              clearRecents();
              setRecents([]);
            }}
            onOpenFile={(kind) => void handleOpen(kind)}
            onPickDocTemplate={(html, title) => {
              setDocHtml(html);
              setDocPath('');
              setDocDirty(true);
              setActiveApp('docs');
              showToast(`Created ${title}`);
            }}
            onPickSheetTemplate={(idx) => {
              const sheet = SHEET_TEMPLATES[idx].sheet();
              setSheets([sheet]);
              setActiveSheetId(sheet.id);
              setSheetPath('');
              setSheetDirty(true);
              setActiveApp('sheets');
              showToast(`Created ${SHEET_TEMPLATES[idx].title}`);
            }}
            onPickSlideTemplate={() => {
              const next = SLIDE_TEMPLATE.slides();
              setSlides(next);
              setActiveSlideId(next[0].id);
              setSlidesPath('');
              setSlidesDirty(true);
              setActiveApp('slides');
              showToast(`Created ${SLIDE_TEMPLATE.title}`);
            }}
          />
        </Show>

        <Show when={activeApp() === 'slides'}>
          <Loading fallback={<div class="flex flex-1 items-center justify-center text-xs text-muted-foreground">Loading Slides…</div>}>
            <SlidesEditor
              slides={slides()}
              activeSlideId={activeSlideId()}
              fileName={activeFileName()}
              onSelectSlide={setActiveSlideId}
              onUpdateSlides={(next) => {
                setSlides(next);
                setSlidesDirty(true);
              }}
            />
          </Loading>
        </Show>

        <Show when={activeApp() === 'docs'}>
          <Loading fallback={<div class="flex flex-1 items-center justify-center text-xs text-muted-foreground">Loading Docs…</div>}>
            <DocsEditor
              content={docHtml()}
              fileName={activeFileName()}
              onChange={(html) => {
                setDocHtml(html);
                setDocDirty(true);
              }}
              onSaveRequest={() => void handleSave()}
            />
          </Loading>
        </Show>

        <Show when={activeApp() === 'sheets'}>
          <Loading fallback={<div class="flex flex-1 items-center justify-center text-xs text-muted-foreground">Loading Sheets…</div>}>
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
          </Loading>
        </Show>
      </div>

      {/* Command Palette (Ctrl+K) */}
      <Dialog open={paletteOpen()} onOpenChange={setPaletteOpen}>
        <DialogContent class="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Command Palette</DialogTitle>
          </DialogHeader>
          <Input
            type="text"
            autofocus
            placeholder="Type a command…"
            value={paletteQuery()}
            onInput={(e) => setPaletteQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && filteredCommands().length > 0) {
                filteredCommands()[0].run();
                setPaletteOpen(false);
              }
            }}
          />
          <div class="max-h-64 overflow-y-auto">
            <For each={filteredCommands()}>
              {(cmd) => (
                <button
                  type="button"
                  onClick={() => {
                    cmd.run();
                    setPaletteOpen(false);
                  }}
                  class="flex w-full items-center rounded-md px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-accent"
                >
                  {cmd.label}
                </button>
              )}
            </For>
          </div>
        </DialogContent>
      </Dialog>

      <Show when={toast()}>
        <div class="fixed right-4 bottom-10 z-50 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground shadow-md print:hidden">
          {toast()}
        </div>
      </Show>
    </div>
  );
}
