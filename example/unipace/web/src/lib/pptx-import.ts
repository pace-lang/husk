import JSZip from 'jszip';
import type { SlideItem } from '~/lib/storage';

function extractParagraphs(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const paragraphs = Array.from(doc.getElementsByTagName('a:p'));
  const lines: string[] = [];
  for (const p of paragraphs) {
    const runs = Array.from(p.getElementsByTagName('a:t'));
    const text = runs.map((t) => t.textContent ?? '').join('').trim();
    if (text) lines.push(text);
  }
  return lines;
}

export async function importPptxBuffer(arrayBuffer: ArrayBuffer): Promise<SlideItem[]> {
  const zip = await JSZip.loadAsync(arrayBuffer);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
      return na - nb;
    });

  const slides: SlideItem[] = [];
  for (let i = 0; i < slideEntries.length; i++) {
    const entryName = slideEntries[i];
    const num = entryName.match(/slide(\d+)\.xml/i)?.[1] ?? String(i + 1);
    const xml = await zip.files[entryName].async('text');
    const lines = extractParagraphs(xml);

    let notes = '';
    const notesPath = `ppt/notesSlides/notesSlide${num}.xml`;
    if (zip.files[notesPath]) {
      const notesXml = await zip.files[notesPath].async('text');
      notes = extractParagraphs(notesXml)
        .filter((l) => l !== num)
        .join('\n');
    }

    const title = lines[0] ?? `Slide ${i + 1}`;
    const rest = lines.slice(1);
    const isTitle = i === 0 && rest.length <= 1;

    slides.push({
      id: `slide-${Date.now()}-${i}`,
      layout: isTitle ? 'title' : 'content',
      theme: 'slate',
      title,
      subtitle: isTitle ? rest.join(' ') : undefined,
      body: isTitle ? '' : rest.map((l) => (l.startsWith('•') ? l : `• ${l}`)).join('\n'),
      notes,
    });
  }

  return slides;
}
