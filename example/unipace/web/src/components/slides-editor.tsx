import { createEffect, createMemo, createSignal, For, Show } from 'solid-js';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Image,
  Italic,
  Play,
  Plus,
  Printer,
  Redo2,
  Trash2,
  Undo2,
  X,
} from '~/components/icons';
import { Button } from '~/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '~/components/ui/dialog';
import { Input } from '~/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { Separator } from '~/components/ui/separator';
import { Toggle } from '~/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';
import { downloadTextFile } from '~/lib/husk';
import type { SlideItem, SlideLayout, SlideTextStyle, SlideTheme } from '~/lib/storage';

const THEME_STYLES: Record<
  SlideTheme,
  {
    label: string;
    bg: string;
    fg: string;
    accent: string;
    pptxBg: string;
    pptxFg: string;
    pptxAccent: string;
  }
> = {
  slate: {
    label: 'Slate Dark',
    bg: 'bg-gradient-to-br from-slate-900 via-slate-800 to-slate-950',
    fg: 'text-slate-50',
    accent: 'text-sky-400',
    pptxBg: '0F172A',
    pptxFg: 'F8FAFC',
    pptxAccent: '38BDF8',
  },
  paper: {
    label: 'Clean Paper',
    bg: 'bg-white',
    fg: 'text-zinc-900',
    accent: 'text-emerald-600',
    pptxBg: 'FFFFFF',
    pptxFg: '18181B',
    pptxAccent: '059669',
  },
  emerald: {
    label: 'Emerald',
    bg: 'bg-gradient-to-br from-emerald-950 via-teal-900 to-slate-950',
    fg: 'text-emerald-50',
    accent: 'text-emerald-300',
    pptxBg: '022C22',
    pptxFg: 'ECFDF5',
    pptxAccent: '6EE7B7',
  },
  ocean: {
    label: 'Ocean',
    bg: 'bg-gradient-to-br from-sky-950 via-blue-900 to-indigo-950',
    fg: 'text-sky-50',
    accent: 'text-sky-300',
    pptxBg: '082F49',
    pptxFg: 'F0F9FF',
    pptxAccent: '7DD3FC',
  },
  sunset: {
    label: 'Sunset',
    bg: 'bg-gradient-to-br from-amber-950 via-orange-900 to-rose-950',
    fg: 'text-amber-50',
    accent: 'text-amber-300',
    pptxBg: '451A03',
    pptxFg: 'FFFBEB',
    pptxAccent: 'FCD34D',
  },
};

const LAYOUT_OPTIONS: { value: SlideLayout; label: string }[] = [
  { value: 'title', label: 'Title Slide' },
  { value: 'content', label: 'Title & Body' },
  { value: 'two-col', label: 'Two Columns' },
  { value: 'blank', label: 'Blank' },
];

export function SlidesEditor(props: {
  slides: SlideItem[];
  activeSlideId: string;
  fileName: string;
  onSelectSlide: (id: string) => void;
  onUpdateSlides: (slides: SlideItem[]) => void;
}) {
  const [presenting, setPresenting] = createSignal(false);
  const [showNotes, setShowNotes] = createSignal(true);
  const [imgOpen, setImgOpen] = createSignal(false);
  const [imgDraft, setImgDraft] = createSignal('https://');
  const [exporting, setExporting] = createSignal(false);
  const [undoStack, setUndoStack] = createSignal<SlideItem[][]>([]);
  const [redoStack, setRedoStack] = createSignal<SlideItem[][]>([]);

  const activeIndex = createMemo(() => {
    const idx = props.slides.findIndex((s) => s.id === props.activeSlideId);
    return idx >= 0 ? idx : 0;
  });

  const activeSlide = createMemo<SlideItem>(() => props.slides[activeIndex()] ?? props.slides[0]);
  const themeStyle = createMemo(() => THEME_STYLES[activeSlide().theme] ?? THEME_STYLES.slate);

  function commitSlides(next: SlideItem[]) {
    setUndoStack((u) => [...u.slice(-29), structuredClone(props.slides)]);
    setRedoStack([]);
    props.onUpdateSlides(next);
  }

  function handleUndo() {
    const stack = undoStack();
    if (stack.length === 0) return;
    const prev = stack[stack.length - 1];
    setUndoStack(stack.slice(0, -1));
    setRedoStack((r) => [...r, structuredClone(props.slides)]);
    props.onUpdateSlides(prev);
  }

  function handleRedo() {
    const stack = redoStack();
    if (stack.length === 0) return;
    const next = stack[stack.length - 1];
    setRedoStack(stack.slice(0, -1));
    setUndoStack((u) => [...u, structuredClone(props.slides)]);
    props.onUpdateSlides(next);
  }

  createEffect(
    () => true,
    () => {
      const onKey = (e: KeyboardEvent) => {
        if (presenting()) return;
        const mod = e.ctrlKey || e.metaKey;
        if (mod && e.key.toLowerCase() === 'z' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        } else if (mod && e.key.toLowerCase() === 'y' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
          e.preventDefault();
          handleRedo();
        }
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    },
  );

  function patchActive(patch: Partial<SlideItem>, recordUndo = false) {
    const id = activeSlide().id;
    const next = props.slides.map((s) => (s.id === id ? { ...s, ...patch } : s));
    if (recordUndo) commitSlides(next);
    else props.onUpdateSlides(next);
  }

  function patchTextStyle(patch: Partial<SlideTextStyle>) {
    const cur = activeSlide().textStyle ?? {};
    patchActive({ textStyle: { ...cur, ...patch } }, true);
  }

  function addSlide() {
    const id = `slide-${Date.now()}`;
    const next: SlideItem = {
      id,
      layout: 'content',
      theme: activeSlide().theme,
      title: 'New Slide',
      body: '• Point one\n• Point two\n• Point three',
      notes: '',
    };
    const idx = activeIndex() + 1;
    const copy = [...props.slides];
    copy.splice(idx, 0, next);
    commitSlides(copy);
    props.onSelectSlide(id);
  }

  function duplicateSlide() {
    const id = `slide-${Date.now()}`;
    const dup: SlideItem = { ...activeSlide(), id };
    const idx = activeIndex() + 1;
    const copy = [...props.slides];
    copy.splice(idx, 0, dup);
    commitSlides(copy);
    props.onSelectSlide(id);
  }

  function deleteSlide() {
    if (props.slides.length <= 1) return;
    const idx = activeIndex();
    const filtered = props.slides.filter((_, i) => i !== idx);
    commitSlides(filtered);
    props.onSelectSlide(filtered[Math.max(0, idx - 1)].id);
  }

  function moveSlide(delta: -1 | 1) {
    const idx = activeIndex();
    const target = idx + delta;
    if (target < 0 || target >= props.slides.length) return;
    const copy = [...props.slides];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    commitSlides(copy);
  }

  function goPrev() {
    if (activeIndex() > 0) props.onSelectSlide(props.slides[activeIndex() - 1].id);
  }

  function goNext() {
    if (activeIndex() < props.slides.length - 1) {
      props.onSelectSlide(props.slides[activeIndex() + 1].id);
    }
  }

  function exportDeck() {
    const base = props.fileName.replace(/\.[^.]+$/, '') || 'deck';
    downloadTextFile(
      `${base}.uslides`,
      JSON.stringify({ version: 1, slides: props.slides }, null, 2),
      'application/json',
    );
  }

  async function exportPptx() {
    setExporting(true);
    try {
      const PptxGenJS = (await import('pptxgenjs')).default;
      const pptx = new PptxGenJS();
      pptx.layout = 'LAYOUT_WIDE';
      const base = props.fileName.replace(/\.[^.]+$/, '') || 'deck';
      pptx.title = base;

      for (const s of props.slides) {
        const st = THEME_STYLES[s.theme] ?? THEME_STYLES.slate;
        const slide = pptx.addSlide();
        slide.background = { color: st.pptxBg };

        if (s.layout === 'title') {
          slide.addText(s.title || '', {
            x: 0.8,
            y: 2.2,
            w: 11.7,
            h: 1.4,
            fontSize: 40,
            bold: true,
            color: st.pptxFg,
            align: 'center',
          });
          if (s.subtitle) {
            slide.addText(s.subtitle, {
              x: 1.2,
              y: 3.7,
              w: 10.9,
              h: 0.9,
              fontSize: 20,
              color: st.pptxAccent,
              align: 'center',
            });
          }
        } else if (s.layout === 'two-col') {
          slide.addText(s.title || '', {
            x: 0.7,
            y: 0.5,
            w: 11.9,
            h: 0.9,
            fontSize: 28,
            bold: true,
            color: st.pptxAccent,
          });
          slide.addText(s.body || '', {
            x: 0.7,
            y: 1.6,
            w: 5.7,
            h: 5.0,
            fontSize: 18,
            color: st.pptxFg,
            valign: 'top',
          });
          slide.addText(s.bodyRight || '', {
            x: 6.9,
            y: 1.6,
            w: 5.7,
            h: 5.0,
            fontSize: 18,
            color: st.pptxFg,
            valign: 'top',
          });
        } else if (s.layout === 'blank') {
          slide.addText(s.body || '', {
            x: 0.7,
            y: 0.7,
            w: 11.9,
            h: 6.0,
            fontSize: 18,
            color: st.pptxFg,
            valign: 'top',
          });
        } else {
          slide.addText(s.title || '', {
            x: 0.7,
            y: 0.5,
            w: 11.9,
            h: 0.9,
            fontSize: 28,
            bold: true,
            color: st.pptxAccent,
          });
          const bodyW = s.imageUrl ? 6.4 : 11.9;
          slide.addText(s.body || '', {
            x: 0.7,
            y: 1.6,
            w: bodyW,
            h: 5.0,
            fontSize: 18,
            color: st.pptxFg,
            valign: 'top',
          });
        }

        if (s.imageUrl && s.layout !== 'two-col') {
          try {
            slide.addImage({
              path: s.imageUrl,
              x: s.layout === 'title' ? 5.1 : 7.5,
              y: s.layout === 'title' ? 4.8 : 1.7,
              w: s.layout === 'title' ? 3.1 : 5.0,
              h: s.layout === 'title' ? 2.0 : 3.6,
            });
          } catch {
            // Skip image if remote fetch or format is rejected by pptxgenjs
          }
        }

        if (s.notes) slide.addNotes(s.notes);
      }

      await pptx.writeFile({ fileName: `${base}.pptx` });
    } finally {
      setExporting(false);
    }
  }

  function renderSlideContent(slide: SlideItem, readOnly: boolean) {
    const st = THEME_STYLES[slide.theme] ?? THEME_STYLES.slate;
    const ts = slide.textStyle ?? {};
    const bodyCls = `${ts.bold ? 'font-bold' : ''} ${ts.italic ? 'italic' : ''} ${
      ts.align === 'center' ? 'text-center' : ts.align === 'right' ? 'text-right' : 'text-left'
    }`;
    const bodyStyle = ts.color ? { color: ts.color } : undefined;
    return (
      <div
        class={`relative flex size-full flex-col overflow-hidden rounded-lg p-12 shadow-lg transition-colors print:rounded-none print:shadow-none ${st.bg} ${st.fg}`}
      >
        <Show when={slide.layout === 'title'}>
          <div class="flex flex-1 flex-col items-center justify-center text-center">
            <Show
              when={!readOnly}
              fallback={
                <>
                  <h1 class="text-5xl font-bold tracking-tight">{slide.title}</h1>
                  <p class={`mt-4 max-w-2xl text-xl opacity-85 ${st.accent}`}>
                    {slide.subtitle}
                  </p>
                </>
              }
            >
              <input
                type="text"
                value={slide.title}
                onInput={(e) => patchActive({ title: e.currentTarget.value })}
                placeholder="Presentation Title"
                class="w-full bg-transparent text-center text-4xl font-bold tracking-tight outline-none placeholder:opacity-40"
              />
              <input
                type="text"
                value={slide.subtitle ?? ''}
                onInput={(e) => patchActive({ subtitle: e.currentTarget.value })}
                placeholder="Subtitle or presenter name"
                class={`mt-4 w-full bg-transparent text-center text-lg outline-none placeholder:opacity-40 ${st.accent}`}
              />
            </Show>
            <Show when={slide.imageUrl}>
              <div class="group relative mt-6 inline-block">
                <img
                  src={slide.imageUrl}
                  alt=""
                  class="max-h-36 rounded-md object-contain shadow-sm"
                />
                <Show when={!readOnly}>
                  <button
                    type="button"
                    onClick={() => patchActive({ imageUrl: undefined })}
                    class="absolute -top-2 -right-2 hidden size-5 items-center justify-center rounded-full bg-destructive text-white group-hover:flex"
                    title="Remove image"
                  >
                    <X class="size-3" />
                  </button>
                </Show>
              </div>
            </Show>
          </div>
        </Show>

        <Show when={slide.layout === 'content'}>
          <Show
            when={!readOnly}
            fallback={
              <h2 class={`mb-6 text-3xl font-bold ${st.accent}`}>{slide.title}</h2>
            }
          >
            <input
              type="text"
              value={slide.title}
              onInput={(e) => patchActive({ title: e.currentTarget.value })}
              placeholder="Slide title"
              class={`mb-5 w-full bg-transparent text-2xl font-bold outline-none placeholder:opacity-40 ${st.accent}`}
            />
          </Show>
          <div class={`grid flex-1 gap-6 ${slide.imageUrl ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <Show
              when={!readOnly}
              fallback={
                <div
                  class={`whitespace-pre-wrap text-xl leading-relaxed opacity-95 ${bodyCls}`}
                  style={bodyStyle}
                >
                  {slide.body}
                </div>
              }
            >
              <textarea
                value={slide.body}
                onInput={(e) => patchActive({ body: e.currentTarget.value })}
                placeholder="Add bullet points or slide content…"
                style={bodyStyle}
                class={`h-full resize-none bg-transparent text-lg leading-relaxed outline-none placeholder:opacity-40 ${bodyCls}`}
              />
            </Show>
            <Show when={slide.imageUrl}>
              <div class="group relative flex items-center justify-center overflow-hidden rounded-md bg-black/10 p-2">
                <img
                  src={slide.imageUrl}
                  alt=""
                  class="max-h-full max-w-full rounded object-contain"
                />
                <Show when={!readOnly}>
                  <button
                    type="button"
                    onClick={() => patchActive({ imageUrl: undefined })}
                    class="absolute top-2 right-2 hidden size-6 items-center justify-center rounded-full bg-destructive text-white group-hover:flex"
                    title="Remove image"
                  >
                    <X class="size-3.5" />
                  </button>
                </Show>
              </div>
            </Show>
          </div>
        </Show>

        <Show when={slide.layout === 'two-col'}>
          <Show
            when={!readOnly}
            fallback={
              <>
                <h2 class={`mb-6 text-3xl font-bold ${st.accent}`}>{slide.title}</h2>
                <div class="grid flex-1 grid-cols-2 gap-8 text-left text-lg leading-relaxed whitespace-pre-wrap opacity-95">
                  <div>{slide.body}</div>
                  <div>{slide.bodyRight}</div>
                </div>
              </>
            }
          >
            <input
              type="text"
              value={slide.title}
              onInput={(e) => patchActive({ title: e.currentTarget.value })}
              placeholder="Slide title"
              class={`mb-5 w-full bg-transparent text-2xl font-bold outline-none placeholder:opacity-40 ${st.accent}`}
            />
            <div class="grid flex-1 grid-cols-2 gap-6">
              <textarea
                value={slide.body}
                onInput={(e) => patchActive({ body: e.currentTarget.value })}
                placeholder="Left column…"
                class="resize-none rounded-md bg-white/5 p-3 text-left text-base leading-relaxed outline-none placeholder:opacity-40"
              />
              <textarea
                value={slide.bodyRight ?? ''}
                onInput={(e) => patchActive({ bodyRight: e.currentTarget.value })}
                placeholder="Right column…"
                class="resize-none rounded-md bg-white/5 p-3 text-left text-base leading-relaxed outline-none placeholder:opacity-40"
              />
            </div>
          </Show>
        </Show>

        <Show when={slide.layout === 'blank'}>
          <Show
            when={!readOnly}
            fallback={
              <div class="flex-1 whitespace-pre-wrap text-left text-xl leading-relaxed">
                {slide.body}
              </div>
            }
          >
            <textarea
              value={slide.body}
              onInput={(e) => patchActive({ body: e.currentTarget.value })}
              placeholder="Freeform slide text…"
              class="flex-1 resize-none bg-transparent text-left text-lg leading-relaxed outline-none placeholder:opacity-40"
            />
          </Show>
        </Show>
      </div>
    );
  }

  return (
    <div class="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/30">
      {/* Toolbar */}
      <div class="flex shrink-0 flex-wrap items-center gap-1 border-b border-border bg-card px-3 py-1.5 print:hidden">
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
        <Separator orientation="vertical" class="mx-0.5 h-5" />
        <Button variant="ghost" size="xs" onClick={addSlide}>
          <Plus class="size-3.5" />
          <span>New Slide</span>
        </Button>
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={duplicateSlide}
                aria-label="Duplicate slide"
              >
                <Copy class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Duplicate slide</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={() => moveSlide(-1)}
                disabled={activeIndex() === 0}
                aria-label="Move slide up"
              >
                <ArrowUp class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Move slide up</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={() => moveSlide(1)}
                disabled={activeIndex() >= props.slides.length - 1}
                aria-label="Move slide down"
              >
                <ArrowDown class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Move slide down</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={deleteSlide}
                disabled={props.slides.length <= 1}
                aria-label="Delete slide"
              >
                <Trash2 class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Delete slide</TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" class="mx-1 h-5" />

        <Select
          value={activeSlide().layout}
          onValueChange={(v) => {
            if (v) patchActive({ layout: v as SlideLayout });
          }}
        >
          <SelectTrigger size="sm" class="h-7 w-32 bg-background text-xs">
            <SelectValue>
              {LAYOUT_OPTIONS.find((o) => o.value === activeSlide().layout)?.label ?? 'Layout'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent class="w-36">
            {LAYOUT_OPTIONS.map((opt) => (
              <SelectItem value={opt.value} class="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={activeSlide().theme}
          onValueChange={(v) => {
            if (v) patchActive({ theme: v as SlideTheme });
          }}
        >
          <SelectTrigger size="sm" class="ml-1 h-7 w-32 bg-background text-xs">
            <SelectValue>{themeStyle().label}</SelectValue>
          </SelectTrigger>
          <SelectContent class="w-36">
            {(Object.keys(THEME_STYLES) as SlideTheme[]).map((t) => (
              <SelectItem value={t} class="text-xs">
                {THEME_STYLES[t].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Tooltip>
          <TooltipTrigger
            render={(p) => (
              <Button
                {...p}
                variant="ghost"
                size="icon-sm"
                onClick={() => {
                  setImgDraft(activeSlide().imageUrl ?? 'https://');
                  setImgOpen(true);
                }}
                aria-label="Insert image"
              >
                <Image class="size-3.5" />
              </Button>
            )}
          />
          <TooltipContent>Insert image URL</TooltipContent>
        </Tooltip>

        <Separator orientation="vertical" class="mx-0.5 h-5" />
        <Toggle
          size="sm"
          pressed={Boolean(activeSlide().textStyle?.bold)}
          onPressedChange={(v) => patchTextStyle({ bold: v })}
          aria-label="Bold"
        >
          <Bold class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={Boolean(activeSlide().textStyle?.italic)}
          onPressedChange={(v) => patchTextStyle({ italic: v })}
          aria-label="Italic"
        >
          <Italic class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={(activeSlide().textStyle?.align ?? 'left') === 'left'}
          onPressedChange={() => patchTextStyle({ align: 'left' })}
          aria-label="Align left"
        >
          <AlignLeft class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={activeSlide().textStyle?.align === 'center'}
          onPressedChange={() => patchTextStyle({ align: 'center' })}
          aria-label="Align center"
        >
          <AlignCenter class="size-3.5" />
        </Toggle>
        <Toggle
          size="sm"
          pressed={activeSlide().textStyle?.align === 'right'}
          onPressedChange={() => patchTextStyle({ align: 'right' })}
          aria-label="Align right"
        >
          <AlignRight class="size-3.5" />
        </Toggle>
        <label
          class="inline-flex size-7 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
          title="Slide text color"
        >
          <span class="flex flex-col items-center leading-none">
            <span class="text-[11px] font-semibold text-foreground">A</span>
            <span
              class="mt-px h-[2.5px] w-3 rounded-full"
              style={{ background: activeSlide().textStyle?.color ?? 'currentColor' }}
            />
          </span>
          <input
            type="color"
            class="sr-only"
            onInput={(e) => patchTextStyle({ color: e.currentTarget.value })}
          />
        </label>

        <div class="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="xs" onClick={exportDeck}>
            <Download class="size-3.5" />
            <span>.uslides</span>
          </Button>
          <Button
            variant="outline"
            size="xs"
            disabled={exporting()}
            onClick={() => void exportPptx()}
          >
            <Download class="size-3.5" />
            <span>{exporting() ? 'Exporting…' : '.pptx'}</span>
          </Button>
          <Tooltip>
            <TooltipTrigger
              render={(p) => (
                <Button
                  {...p}
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => window.print()}
                  aria-label="Print / PDF"
                >
                  <Printer class="size-3.5" />
                </Button>
              )}
            />
            <TooltipContent>Print / Save PDF</TooltipContent>
          </Tooltip>
          <Button size="xs" onClick={() => setPresenting(true)}>
            <Play class="size-3" />
            <span>Present</span>
          </Button>
        </div>
      </div>

      {/* Main Split: Thumbnails + Canvas (hidden when printing) */}
      <div class="flex min-h-0 flex-1 overflow-hidden print:hidden">
        {/* Left Thumbnail Strip */}
        <aside class="w-48 shrink-0 overflow-y-auto border-r border-border bg-card/50 p-2.5">
          <div class="flex flex-col gap-2">
            <For each={props.slides}>
              {(slide, idx) => {
                const st = () => THEME_STYLES[slide.theme] ?? THEME_STYLES.slate;
                const isActive = () => slide.id === activeSlide().id;
                return (
                  <button
                    type="button"
                    onClick={() => props.onSelectSlide(slide.id)}
                    class={`group flex items-start gap-2 rounded-md p-1 text-left transition-colors ${
                      isActive() ? 'bg-accent' : 'hover:bg-accent/50'
                    }`}
                  >
                    <span class="mt-0.5 w-4 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
                      {idx() + 1}
                    </span>
                    <div
                      class={`flex aspect-video flex-1 flex-col justify-center overflow-hidden rounded border px-2 py-1.5 ${st().bg} ${st().fg} ${
                        isActive() ? 'border-amber-500 ring-1 ring-amber-500' : 'border-border'
                      }`}
                    >
                      <div class="truncate text-[9px] font-semibold">{slide.title || 'Untitled'}</div>
                      <div class="mt-0.5 truncate text-[7px] opacity-70">
                        {slide.subtitle || slide.body}
                      </div>
                    </div>
                  </button>
                );
              }}
            </For>
          </div>
        </aside>

        {/* Right Canvas + Speaker Notes */}
        <div class="flex min-h-0 min-w-0 flex-1 flex-col">
          <div class="flex min-h-0 flex-1 items-center justify-center overflow-auto p-6">
            <div class="aspect-video w-full max-w-4xl">{renderSlideContent(activeSlide(), false)}</div>
          </div>

          <Show when={showNotes()}>
            <div class="shrink-0 border-t border-border bg-card px-4 py-2">
              <div class="mb-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                Speaker Notes
              </div>
              <textarea
                rows={2}
                value={activeSlide().notes ?? ''}
                onInput={(e) => patchActive({ notes: e.currentTarget.value })}
                placeholder="Add speaker notes for this slide…"
                class="w-full resize-none bg-transparent text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
              />
            </div>
          </Show>
        </div>
      </div>

      {/* Print-only all-slides view (one landscape slide per page) */}
      <div class="hidden print:block">
        <For each={props.slides}>
          {(slide) => (
            <div class="unipace-print-slide">{renderSlideContent(slide, true)}</div>
          )}
        </For>
      </div>

      {/* Status Bar */}
      <footer class="flex h-7 shrink-0 items-center justify-between border-t border-border bg-card px-3 text-[11px] text-muted-foreground print:hidden">
        <div class="flex items-center gap-2">
          <Button variant="ghost" size="icon-xs" onClick={goPrev} disabled={activeIndex() === 0}>
            <ChevronLeft class="size-3" />
          </Button>
          <span class="tabular-nums">
            Slide {activeIndex() + 1} of {props.slides.length}
          </span>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={goNext}
            disabled={activeIndex() >= props.slides.length - 1}
          >
            <ChevronRight class="size-3" />
          </Button>
        </div>
        <button
          type="button"
          onClick={() => setShowNotes((v) => !v)}
          class="hover:text-foreground"
        >
          {showNotes() ? 'Hide notes' : 'Show notes'}
        </button>
      </footer>

      {/* Insert Image Dialog */}
      <Dialog open={imgOpen()} onOpenChange={setImgOpen}>
        <DialogContent class="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Slide Image</DialogTitle>
            <DialogDescription>Paste an image URL to display on this slide.</DialogDescription>
          </DialogHeader>
          <Input
            type="url"
            value={imgDraft()}
            onInput={(e) => setImgDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                patchActive({ imageUrl: imgDraft().trim() || undefined });
                setImgOpen(false);
              }
            }}
            placeholder="https://example.com/image.png"
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setImgOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                patchActive({ imageUrl: imgDraft().trim() || undefined });
                setImgOpen(false);
              }}
            >
              Apply
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fullscreen Presentation Overlay */}
      <Show when={presenting()}>
        <div
          tabIndex={0}
          autofocus
          onKeyDown={(e) => {
            if (e.key === 'Escape') setPresenting(false);
            else if (e.key === 'ArrowRight' || e.key === ' ') {
              e.preventDefault();
              goNext();
            } else if (e.key === 'ArrowLeft') {
              e.preventDefault();
              goPrev();
            }
          }}
          class="fixed inset-0 z-50 flex flex-col bg-black outline-none print:hidden"
        >
          <div class="flex flex-1 items-center justify-center p-6">
            <div class="aspect-video w-full max-w-6xl">{renderSlideContent(activeSlide(), true)}</div>
          </div>
          <div class="flex items-center justify-between px-6 pb-4 text-xs text-white/70">
            <span>
              Slide {activeIndex() + 1} / {props.slides.length} — Arrow keys / Space to navigate, Esc to exit
            </span>
            <div class="flex items-center gap-2">
              <Button variant="ghost" size="icon-sm" class="text-white" onClick={goPrev}>
                <ChevronLeft class="size-4" />
              </Button>
              <Button variant="ghost" size="icon-sm" class="text-white" onClick={goNext}>
                <ChevronRight class="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                class="text-white"
                onClick={() => setPresenting(false)}
              >
                <X class="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </Show>
    </div>
  );
}
