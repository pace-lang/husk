import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Link,
  List,
  ListOrdered,
  Minus,
  Printer,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Table,
  Underline,
  Undo2,
  ZoomIn,
  ZoomOut,
} from '~/components/icons';
import { createEffect, createSignal } from 'solid-js';
import { Button } from '~/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '~/components/ui/select';
import { Separator } from '~/components/ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from '~/components/ui/tooltip';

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

function ToolBtn(props: { label: string; onClick: () => void; children: any }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={(p) => (
          <Button
            {...p}
            variant="ghost"
            size="icon-sm"
            onMouseDown={(e: MouseEvent) => e.preventDefault()}
            onClick={props.onClick}
            aria-label={props.label}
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
}) {
  let editorRef: HTMLDivElement | undefined;
  const [zoom, setZoom] = createSignal(100);
  const [words, setWords] = createSignal(0);
  const [chars, setChars] = createSignal(0);
  const [block, setBlock] = createSignal('P');
  const [fontSize, setFontSize] = createSignal('3');
  const [textColor, setTextColor] = createSignal('#18181b');

  function updateStats() {
    if (!editorRef) return;
    const text = editorRef.innerText ?? '';
    setChars(text.replace(/\n/g, '').length);
    const trimmed = text.trim();
    setWords(trimmed ? trimmed.split(/\s+/).length : 0);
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

  function exec(command: string, value?: string) {
    editorRef?.focus();
    document.execCommand(command, false, value);
    if (editorRef) {
      props.onChange(editorRef.innerHTML);
      updateStats();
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

  function insertLink() {
    const url = window.prompt('Enter link URL:', 'https://');
    if (url) exec('createLink', url);
  }

  const readMinutes = () => Math.max(1, Math.ceil(words() / 200));

  return (
    <div class="flex min-h-0 flex-1 flex-col bg-muted/40">
      {/* Ribbon Toolbar */}
      <div class="flex shrink-0 flex-wrap items-center gap-0.5 border-b border-border bg-card px-3 py-1.5">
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
        <ToolBtn label="Bold (Ctrl+B)" onClick={() => exec('bold')}>
          <Bold class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Italic (Ctrl+I)" onClick={() => exec('italic')}>
          <Italic class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Underline (Ctrl+U)" onClick={() => exec('underline')}>
          <Underline class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Strikethrough" onClick={() => exec('strikeThrough')}>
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
        <ToolBtn label="Align left" onClick={() => exec('justifyLeft')}>
          <AlignLeft class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Align center" onClick={() => exec('justifyCenter')}>
          <AlignCenter class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Align right" onClick={() => exec('justifyRight')}>
          <AlignRight class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Justify" onClick={() => exec('justifyFull')}>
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
        <ToolBtn label="Insert link" onClick={insertLink}>
          <Link class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Horizontal rule" onClick={() => exec('insertHorizontalRule')}>
          <Minus class="size-3.5" />
        </ToolBtn>
        <ToolBtn label="Clear formatting" onClick={() => exec('removeFormat')}>
          <RemoveFormatting class="size-3.5" />
        </ToolBtn>

        <div class="ml-auto flex items-center gap-0.5">
          <ToolBtn label="Print document" onClick={() => window.print()}>
            <Printer class="size-3.5" />
          </ToolBtn>
        </div>
      </div>

      {/* Document Canvas */}
      <div class="min-h-0 flex-1 overflow-auto p-8 print:p-0">
        <div
          class="mx-auto min-h-[1056px] w-[816px] origin-top rounded-sm border border-border/80 bg-white px-20 py-16 text-left text-zinc-900 shadow-sm transition-transform print:w-full print:border-0 print:shadow-none"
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
    </div>
  );
}
