type IconProps = { class?: string };

function Svg(props: IconProps & { children: any }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class ?? 'size-4'}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

export const FileText = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" />
    <path d="M14 2v4a2 2 0 0 0 2 2h4" />
    <path d="M10 9H8M16 13H8M16 17H8" />
  </Svg>
);
export const Table2 = (p: IconProps) => (
  <Svg class={p.class}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18M3 15h18M9 9v12M15 9v12" />
  </Svg>
);
export const FolderOpen = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2" />
  </Svg>
);
export const Save = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
    <path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7M7 3v4a1 1 0 0 0 1 1h7" />
  </Svg>
);
export const Sun = (p: IconProps) => (
  <Svg class={p.class}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2m-7.07-14.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2m-14.07 7.07 1.41-1.41M17.66 6.34l1.41-1.41" />
  </Svg>
);
export const Moon = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z" />
  </Svg>
);
export const Minus = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M5 12h14" />
  </Svg>
);
export const Maximize2 = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
  </Svg>
);
export const Minimize2 = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
  </Svg>
);
export const X = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
);
export const Undo2 = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11" />
  </Svg>
);
export const Redo2 = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="m15 14 5-5-5-5" />
    <path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13" />
  </Svg>
);
export const Bold = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8" />
  </Svg>
);
export const Italic = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M19 4h-9M14 20H5M15 4 9 20" />
  </Svg>
);
export const Underline = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M6 4v6a6 6 0 0 0 12 0V4M4 20h16" />
  </Svg>
);
export const Strikethrough = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M16 4H9a3 3 0 0 0-2.83 4M14 12a4 4 0 0 1 0 8H6M4 12h16" />
  </Svg>
);
export const AlignLeft = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M15 12H3M17 18H3M21 6H3" />
  </Svg>
);
export const AlignCenter = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M17 12H7M19 18H5M21 6H3" />
  </Svg>
);
export const AlignRight = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M21 12H9M21 18H7M21 6H3" />
  </Svg>
);
export const AlignJustify = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M3 12h18M3 18h18M3 6h18" />
  </Svg>
);
export const List = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13" />
  </Svg>
);
export const ListOrdered = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M10 12h11M10 18h11M10 6h11M4 10h2M4 6h1v4M6 18H4c0-1 2-2 2-3s-1-1.5-2-1" />
  </Svg>
);
export const Quote = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2zM5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z" />
  </Svg>
);
export const Table = (p: IconProps) => (
  <Svg class={p.class}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M3 9h18M3 15h18M12 3v18" />
  </Svg>
);
export const Link = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </Svg>
);
export const RemoveFormatting = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M4 7V4h16v3M5 20h6M13 4 8 20m7-5 5 5m0-5-5 5" />
  </Svg>
);
export const Printer = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
    <path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6" />
    <rect width="12" height="8" x="6" y="14" rx="1" />
  </Svg>
);
export const ZoomIn = (p: IconProps) => (
  <Svg class={p.class}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3M11 8v6M8 11h6" />
  </Svg>
);
export const ZoomOut = (p: IconProps) => (
  <Svg class={p.class}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3M8 11h6" />
  </Svg>
);
export const Columns3 = (p: IconProps) => (
  <Svg class={p.class}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M9 3v18M15 3v18" />
  </Svg>
);
export const Rows3 = (p: IconProps) => (
  <Svg class={p.class}>
    <rect width="18" height="18" x="3" y="3" rx="2" />
    <path d="M21 9H3M21 15H3" />
  </Svg>
);
export const Download = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
  </Svg>
);
export const Eraser = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21M22 21H7M5 11l9 9" />
  </Svg>
);
export const Plus = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M5 12h14M12 5v14" />
  </Svg>
);
export const Trash2 = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M3 6h18M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2M10 11v6M14 11v6" />
  </Svg>
);
export const Home = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
    <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
  </Svg>
);
export const Search = (p: IconProps) => (
  <Svg class={p.class}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </Svg>
);
export const Image = (p: IconProps) => (
  <Svg class={p.class}>
    <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
  </Svg>
);
export const Command = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3" />
  </Svg>
);
export const Clock = (p: IconProps) => (
  <Svg class={p.class}>
    <circle cx="12" cy="12" r="10" />
    <polyline points="12 6 12 12 16 14" />
  </Svg>
);
export const Presentation = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M2 3h20M21 3v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V3m7 18 2-5 2 5" />
  </Svg>
);
export const Play = (p: IconProps) => (
  <Svg class={p.class}>
    <polygon points="6 3 20 12 6 21 6 3" />
  </Svg>
);
export const Copy = (p: IconProps) => (
  <Svg class={p.class}>
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </Svg>
);
export const ChevronLeft = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="m15 18-6-6 6-6" />
  </Svg>
);
export const ChevronRight = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="m9 18 6-6-6-6" />
  </Svg>
);
export const ArrowUp = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="m5 12 7-7 7 7M12 19V5" />
  </Svg>
);
export const ArrowDown = (p: IconProps) => (
  <Svg class={p.class}>
    <path d="M12 5v14m7-7-7 7-7-7" />
  </Svg>
);
