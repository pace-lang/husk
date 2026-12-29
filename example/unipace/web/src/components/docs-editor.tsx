import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Download,
  Image,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Search,
  Strikethrough,
  Table,
  Underline,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from '~/components/icons';
import { createEffect, createSignal, Show } from 'solid-js';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';
import { htmlToMarkdown } from '~/lib/formula';
import { downloadBinaryFile, downloadTextFile } from '~/lib/husk';

const BLOCK_OPTIONS = [
  { value: 'P', label: 'Normal' },
  { value: 'H1', label: 'Heading 1' },
  { value: 'H2', label: 'Heading 2' },
  { value: 'H3', label: 'Heading 3' },
  { value: 'PRE', label: 'Code Block' },
];

const SIZE_OPTIONS = [
  { value: '1', label: '10 px' },
  { value: '2', label: '13 px' },
  { value: '3', label: '16 px' },
  { value: '4', label: '18 px' },
  { value: '5', label: '24 px' },
  { value: '6', label: '32 px' },
  { value: '7', label: '48 px' },
];

function ToolBtn(props: { label: string; active?: boolean; onClick: () => void; children: any }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={(p) => (
          <Button
            {...p}
            variant={props.active ? 'secondary' : 'ghost'}
            size="icon-sm"
            onMouseDown={(e: MouseEvent) => e.preventDefault()}
            onClick={props.onClick}
            aria-label={props.label}
            class={props.active ? 'bg-accent text-foreground' : ''}
          >
            {props.children}
          </Button>
        )}
      />
      <TooltipContent>{props.label}</TooltipContent>
    </Tooltip>
  );
}

export function DocsEditor(props: {
  content: string;
  onChange: (html: string) => void;
  onSaveRequest: () => void;
  fileName?: string;
}) {
  let editorRef: HTMLDivElement | undefined;
  const [zoom, setZoom] = createSignal(100);
  const [wide, setWide] = createSignal(false);
  const [darkPage, setDarkPage] = createSignal(false);
  const [words, setWords] = createSignal(0);
  const [chars, setChars] = createSignal(0);
  const [block, setBlock] = createSignal('P');
  const [fontSize, setFontSize] = createSignal('3');
  const [textColor, setTextColor] = createSignal('#18181b');

  // Active formatting state
  const [fmt, setFmt] = createSignal({
    bold: false,
    italic: false,
    underline: false,
    strike: false,
    alignLeft: false,
    alignCenter: false,
    alignRight: false,
    alignFull: false,
  });

  // Find & Replace
  const [findOpen, setFindOpen] = createSignal(false);
  const [findQuery, setFindQuery] = createSignal('');
  const [replaceText, setReplaceText] = createSignal('');

  // Link & Image dialogs
  const [linkOpen, setLinkOpen] = createSignal(false);
  const [linkUrl, setLinkUrl] = createSignal('https://');
  const [imgOpen, setImgOpen] = createSignal(false);
  const [imgUrl, setImgUrl] = createSignal('https://');

  function updateStats() {
    if (!editorRef) return;
    const text = editorRef.innerText ?? '';
    setChars(text.replace(/\n/g, '').length);
    const trimmed = text.trim();
    setWords(trimmed ? trimmed.split(/\s+/).length : 0);
  }

  function refreshActiveFormat() {
    try {
      setFmt({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        strike: document.queryCommandState('strikeThrough'),
        alignLeft: document.queryCommandState('justifyLeft'),
        alignCenter: document.queryCommandState('justifyCenter'),
        alignRight: document.queryCommandState('justifyRight'),
        alignFull: document.queryCommandState('justifyFull'),
      });
    } catch {
      // ignore unsupported command queries
    }
  }

  createEffect(
    () => props.content,
    (incoming) => {
      if (editorRef && editorRef.innerHTML !== incoming) {
        editorRef.innerHTML = incoming;
        updateStats();
      }
    },
  );

  createEffect(
    () => true,
    () => {
      const onSel = () => refreshActiveFormat();
      const onKey = (e: KeyboardEvent) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
          e.preventDefault();
          setFindOpen(true);
        }
      };
      document.addEventListener('selectionchange', onSel);
      window.addEventListener('keydown', onKey);
      return () => {
        document.removeEventListener('selectionchange', onSel);
        window.removeEventListener('keydown', onKey);
      };
    },
  );

  function exec(command: string, value?: string) {
    editorRef?.focus();
    document.execCommand(command, false, value);
    if (editorRef) {
      props.onChange(editorRef.innerHTML);
      updateStats();
      refreshActiveFormat();
    }
  }

  function insertTable() {
    const html = `
      <table style="border-collapse: collapse; width: 100%; margin: 12px 0;">
        <thead>
          <tr>
            <th style="border: 1px solid #cbd5e1; padding: 6px 10px; background: #f1f5f9; text-align: left;">Column 1</th>
            <th style="border: 1px solid #cbd5e1; padding: 6px 10px; background: #f1f5f9; text-align: left;">Column 2</th>
            <th style="border: 1px solid #cbd5e1; padding: 6px 10px; background: #f1f5f9; text-align: left;">Column 3</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">&nbsp;</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">&nbsp;</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">&nbsp;</td>
          </tr>
          <tr>
            <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">&nbsp;</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">&nbsp;</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px 10px;">&nbsp;</td>
          </tr>
        </tbody>
      </table>
      <p><br/></p>
    `;
    exec('insertHTML', html);
  }

  function handleFindNext() {
    const q = findQuery();
    if (!q) return;
    // @ts-expect-error window.find is supported in WebKit/Chromium
    if (typeof window.find === 'function') {
      // @ts-expect-error
      window.find(q, false, false, true);
    }
  }

  function handleReplaceAll() {
    const q = findQuery();
    if (!q || !editorRef) return;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'g');
    const walker = document.createTreeWalker(editorRef, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      nodes.push(current as Text);
      current = walker.nextNode();
    }
    for (const node of nodes) {
      if (node.nodeValue && node.nodeValue.includes(q)) {
        node.nodeValue = node.nodeValue.replace(regex, replaceText());
      }
    }
    props.onChange(editorRef.innerHTML);
    updateStats();
  }

  const readMinutes = () => Math.max(1, Math.ceil(words() / 200));

  return (
    <div class="flex min-h-0 min-w-0 flex-1 flex-col bg-muted/40">
      {/* Ribbon Toolbar */}
      <div class="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-card px-3 py-1.5 print:hidden">
        <ToolBtn label="Undo (Ctrl+Z)" onClick={() => exec('undo')}>
          <Undo2 class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Redo (Ctrl+Y)" onClick={() => exec('redo')}>
          <Redo2 class="size-3.5" />
        </ToolBtn>
        <Separator orientation="vertical" class="mx-1 h-5" />

        <Select
          value={block()}
          onValueChange={(val) => {
            if (!val) return;
            setBlock(val);
            exec('formatBlock', val);
          }}
        >
          <SelectTrigger size="sm" class="h-7 w-32 bg-background text-xs">
            <SelectValue>
              {BLOCK_OPTIONS.find((o) => o.value === block())?.label ?? 'Normal'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent class="w-36">
            {BLOCK_OPTIONS.map((opt) => (
              <SelectItem value={opt.value} class="text-xs">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select
          value={fontSize()}
          onValueChange={(val) => {
            if (!val) return;
            setFontSize(val);
            exec('fontSize', val);
          }}
        >
          <SelectTrigger size="sm" class="ml-1 h-7 w-20 bg-background text-xs tabular-nums">
            <SelectValue>
              {SIZE_OPTIONS.find((o) => o.value === fontSize())?.label ?? '16 px'}
            </SelectValue>
          </SelectTrigger>
          <SelectContent class="min-w-24">
            {SIZE_OPTIONS.map((opt) => (
              <SelectItem value={opt.value} class="text-xs tabular-nums">
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Separator orientation="vertical" class="mx-1 h-5" />
        <ToolBtn label="Bold (Ctrl+B)" active={fmt().bold} onClick={() => exec('bold')}>
          <Bold class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Italic (Ctrl+I)" active={fmt().italic} onClick={() => exec('italic')}>
          <Italic class="size-3.5" />
        </ToolBtn>
        <ToolBtn
          label="Underline (Ctrl+U)"
          active={fmt().underline}
          onClick={() => exec('underline')}
        >
          <Underline class="size-3.5" />
        </ToolBtn>
        <ToolBtn
          label="Strikethrough"
          active={fmt().strike}
          onClick={() => exec('strikeThrough')}
        >
          <Strikethrough class="size-3.5" />
        </ToolBtn>

        <label
          class="inline-flex size-7 cursor-pointer items-center justify-center rounded-md hover:bg-muted"
          title="Text color"
        >
          <span class="flex flex-col items-center leading-none">
            <span class="text-[11px] font-semibold text-foreground">A</span>
            <span
              class="mt-px h-[2.5px] w-3 rounded-full"
              style={{ background: textColor() }}
            />
          </span>
          <input
            type="color"
            class="sr-only"
            value={textColor()}
            onInput={(e) => {
              const color = e.currentTarget.value;
              setTextColor(color);
              exec('foreColor', color);
            }}
          />
        </label>

        <Separator orientation="vertical" class="mx-1 h-5" />
        <ToolBtn label="Align left" active={fmt().alignLeft} onClick={() => exec('justifyLeft')}>
          <AlignLeft class="size-3.5" />
        </ToolBtn>
        <ToolBtn
          label="Align center"
          active={fmt().alignCenter}
          onClick={() => exec('justifyCenter')}
        >
          <AlignCenter class="size-3.5" />
        </ToolBtn>
        <ToolBtn
          label="Align right"
          active={fmt().alignRight}
          onClick={() => exec('justifyRight')}
        >
          <AlignRight class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Justify" active={fmt().alignFull} onClick={() => exec('justifyFull')}>
          <AlignJustify class="size-3.5" />
        </ToolBtn>

        <Separator orientation="vertical" class="mx-1 h-5" />
        <ToolBtn label="Bullet list" onClick={() => exec('insertUnorderedList')}>
          <List class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Numbered list" onClick={() => exec('insertOrderedList')}>
          <ListOrdered class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Quote" onClick={() => exec('formatBlock', 'BLOCKQUOTE')}>
          <Quote class="size-3.5" />
        </ToolBtn>

        <Separator orientation="vertical" class="mx-1 h-5" />
        <ToolBtn label="Insert table" onClick={insertTable}>
          <Table class="size-3.5" />
        </ToolBtn>
        <ToolBtn
          label="Insert link"
          onClick={() => {
            setLinkUrl('https://');
            setLinkOpen(true);
          }}
        >
          <Link class="size-3.5" />
        </ToolBtn>
        <ToolBtn
          label="Insert image URL"
          onClick={() => {
            setImgUrl('https://');
            setImgOpen(true);
          }}
        >
          <Image class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Horizontal rule" onClick={() => exec('insertHorizontalRule')}>
          <Minus class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Clear formatting" onClick={() => exec('removeFormat')}>
          <RemoveFormatting class="size-3.5" />
        </ToolBtn>

        <div class="ml-auto flex items-center gap-0.5">
          <ToolBtn label="Find & Replace (Ctrl+F)" active={findOpen()} onClick={() => setFindOpen((v) => !v)}>
            <Search class="size-3.5" />
          </ToolBtn>
          <Button
            variant="ghost"
            size="xs"
            onClick={() => {
              const md = htmlToMarkdown(editorRef?.innerHTML ?? props.content);
              const base = (props.fileName ?? 'document').replace(/\.[^.]+$/, '');
              downloadTextFile(`${base}.md`, md, 'text/markdown;charset=utf-8');
            }}
          >
            <Download class="size-3.5" />
            <span>.md</span>
          </Button>
          <Button
            variant="outline"
            size="xs"
            onClick={() => {
              void (async () => {
                const { exportHtmlToDocx } = await import('~/lib/docx-export');
                const blob = await exportHtmlToDocx(editorRef?.innerHTML ?? props.content);
                const buf = await blob.arrayBuffer();
                const base = (props.fileName ?? 'document').replace(/\.[^.]+$/, '');
                downloadBinaryFile(
                  `${base}.docx`,
                  buf,
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                );
              })();
            }}
          >
            <Download class="size-3.5" />
            <span>.docx</span>
          </Button>
          <ToolBtn label="Print / Save PDF" onClick={() => window.print()}>
            <Printer class="size-3.5" />
          </ToolBtn>
        </div>
      </div>

      {/* Find & Replace Bar */}
      <Show when={findOpen()}>
        <div class="flex shrink-0 items-center gap-2 border-b border-border bg-card/80 px-3 py-1.5 print:hidden">
          <Input
            type="text"
            placeholder="Find…"
            value={findQuery()}
            onInput={(e) => setFindQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleFindNext();
              if (e.key === 'Escape') setFindOpen(false);
            }}
            class="h-7 w-44 text-xs"
          />
          <Input
            type="text"
            placeholder="Replace with…"
            value={replaceText()}
            onInput={(e) => setReplaceText(e.currentTarget.value)}
            class="h-7 w-44 text-xs"
          />
          <Button variant="outline" size="xs" onClick={handleFindNext}>
            Find Next
          </Button>
          <Button variant="secondary" size="xs" onClick={handleReplaceAll}>
            Replace All
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            class="ml-auto"
            onClick={() => setFindOpen(false)}
            aria-label="Close find bar"
          >
            <X class="size-3.5" />
          </Button>
        </div>
      </Show>

      {/* Document Canvas */}
      <div class="min-h-0 flex-1 overflow-auto p-8 print:p-0">
        <div
          class={`mx-auto min-h-[1056px] origin-top rounded-sm border border-border/80 bg-white px-16 py-14 text-left text-zinc-900 shadow-sm transition-all print:w-full print:border-0 print:bg-white print:text-black print:shadow-none ${
            darkPage() ? 'unipace-doc-dark' : ''
          } ${wide() ? 'w-full max-w-[1080px]' : 'w-[816px]'}`}
          style={{ transform: `scale(${zoom() / 100})` }}
        >
          <div
            ref={editorRef}
            contentEditable
            spellcheck
            onInput={() => {
              if (editorRef) {
                props.onChange(editorRef.innerHTML);
                updateStats();
              }
            }}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
                e.preventDefault();
                props.onSaveRequest();
              }
            }}
            class="unipace-doc min-h-[900px] outline-none"
          />
        </div>
      </div>

      {/* Status Bar */}
      <footer class="flex h-7 shrink-0 items-center justify-between border-t border-border bg-card px-3 text-[11px] text-muted-foreground print:hidden">
        <div class="flex items-center gap-4">
          <span>{words()} words</span>
          <span>{chars()} characters</span>
          <span>{readMinutes()} min read</span>
          <button
            type="button"
            onClick={() => setWide((w) => !w)}
            class="hover:text-foreground"
          >
            {wide() ? 'Wide page' : 'Standard page'}
          </button>
          <button
            type="button"
            onClick={() => setDarkPage((d) => !d)}
            class="hover:text-foreground"
          >
            {darkPage() ? 'Light page' : 'Dark page'}
          </button>
        </div>
        <div class="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setZoom((z) => Math.max(50, z - 10))}
            aria-label="Zoom out"
          >
            <ZoomOut class="size-3" />
          </Button>
          <span class="w-9 text-center tabular-nums">{zoom()}%</span>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setZoom((z) => Math.min(200, z + 10))}
            aria-label="Zoom in"
          >
            <ZoomIn class="size-3" />
          </Button>
        </div>
      </footer>

      {/* Insert Link Dialog */}
      <Dialog open={linkOpen()} onOpenChange={setLinkOpen}>
        <DialogContent class="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Insert Link</DialogTitle>
            <DialogDescription>Enter a URL to link the selected text.</DialogDescription>
          </DialogHeader>
          <Input
            type="url"
            value={linkUrl()}
            onInput={(e) => setLinkUrl(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                exec('createLink', linkUrl());
                setLinkOpen(false);
              }
            }}
            placeholder="https://example.com"
          />
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setLinkOpen(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                if (linkUrl().trim()) exec('createLink', linkUrl().trim());
                setLinkOpen(false);
              }}
            >
              Insert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Insert Image Dialog */}
      <Dialog open={imgOpen()} onOpenChange={setImgOpen}>
        <DialogContent class="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Insert Image</DialogTitle>
            <DialogDescription>Paste an image URL to embed in the document.</DialogDescription>
          </DialogHeader>
          <Input
            type="url"
            value={imgUrl()}
            onInput={(e) => setImgUrl(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                exec('insertImage', imgUrl());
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
                if (imgUrl().trim()) exec('insertImage', imgUrl().trim());
                setImgOpen(false);
              }}
            >
              Insert
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
