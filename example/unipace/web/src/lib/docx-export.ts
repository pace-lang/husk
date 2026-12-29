import {
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';

interface RunStyle {
  bold?: boolean;
  italics?: boolean;
  underline?: object;
  strike?: boolean;
  font?: string;
}

function collectRuns(node: Node, style: RunStyle = {}): TextRun[] {
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? '';
    if (!text) return [];
    return [new TextRun({ text, ...style })];
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return [];
  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return [new TextRun({ text: '', break: 1 })];
  const next: RunStyle = { ...style };
  if (tag === 'strong' || tag === 'b') next.bold = true;
  if (tag === 'em' || tag === 'i') next.italics = true;
  if (tag === 'u') next.underline = {};
  if (tag === 's' || tag === 'del' || tag === 'strike') next.strike = true;
  if (tag === 'code') next.font = 'Courier New';
  return Array.from(el.childNodes).flatMap((child) => collectRuns(child, next));
}

function buildTable(el: HTMLElement): Table {
  const trs = Array.from(el.querySelectorAll('tr'));
  const rows = trs.map((tr) => {
    const cells = Array.from(tr.querySelectorAll('th, td')).map(
      (cell) =>
        new TableCell({
          children: [
            new Paragraph({
              children: collectRuns(cell, cell.tagName.toLowerCase() === 'th' ? { bold: true } : {}),
            }),
          ],
        }),
    );
    return new TableRow({ children: cells });
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows,
  });
}

export async function exportHtmlToDocx(html: string): Promise<Blob> {
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  const children: (Paragraph | Table)[] = [];

  for (const node of Array.from(parsed.body.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent?.trim();
      if (text) children.push(new Paragraph({ children: [new TextRun(text)] }));
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'style' || tag === 'script') continue;

    if (tag === 'table') {
      children.push(buildTable(el));
    } else if (tag === 'h1') {
      children.push(
        new Paragraph({ heading: HeadingLevel.HEADING_1, children: collectRuns(el) }),
      );
    } else if (tag === 'h2') {
      children.push(
        new Paragraph({ heading: HeadingLevel.HEADING_2, children: collectRuns(el) }),
      );
    } else if (tag === 'h3') {
      children.push(
        new Paragraph({ heading: HeadingLevel.HEADING_3, children: collectRuns(el) }),
      );
    } else if (tag === 'ul') {
      for (const li of Array.from(el.querySelectorAll(':scope > li'))) {
        children.push(new Paragraph({ bullet: { level: 0 }, children: collectRuns(li) }));
      }
    } else if (tag === 'ol') {
      let idx = 1;
      for (const li of Array.from(el.querySelectorAll(':scope > li'))) {
        children.push(
          new Paragraph({
            children: [new TextRun(`${idx++}. `), ...collectRuns(li)],
          }),
        );
      }
    } else if (tag === 'pre') {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: el.textContent ?? '', font: 'Courier New' })],
        }),
      );
    } else if (tag === 'blockquote') {
      children.push(
        new Paragraph({
          indent: { left: 720 },
          children: collectRuns(el, { italics: true }),
        }),
      );
    } else if (tag === 'hr') {
      children.push(new Paragraph({ children: [new TextRun('—'.repeat(40))] }));
    } else {
      const runs = collectRuns(el);
      children.push(new Paragraph({ children: runs.length > 0 ? runs : [new TextRun('')] }));
    }
  }

  if (children.length === 0) {
    children.push(new Paragraph({ children: [new TextRun('')] }));
  }

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}
