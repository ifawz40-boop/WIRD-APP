export interface MarkdownInlineSpan {
  type: 'text' | 'bold' | 'code';
  value: string;
}

export type MarkdownBlock =
  | { type: 'heading'; level: 2 | 3 | 4; spans: MarkdownInlineSpan[] }
  | { type: 'paragraph'; spans: MarkdownInlineSpan[] }
  | { type: 'ul'; items: MarkdownInlineSpan[][] }
  | { type: 'ol'; items: Array<{ index: number; spans: MarkdownInlineSpan[] }> }
  | { type: 'divider' };

/**
 * Pure, XSS-safe inline parser for **bold** and `code` spans.
 * Produces structured data only (never raw HTML).
 */
export function parseInlineMarkdown(input: string): MarkdownInlineSpan[] {
  const spans: MarkdownInlineSpan[] = [];
  if (!input) return spans;

  const pattern = /\*\*([^*]+?)\*\*|`([^`]+?)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(input)) !== null) {
    if (match.index > lastIndex) {
      spans.push({ type: 'text', value: input.slice(lastIndex, match.index) });
    }
    if (match[1] !== undefined) {
      spans.push({ type: 'bold', value: match[1] });
    } else if (match[2] !== undefined) {
      spans.push({ type: 'code', value: match[2] });
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < input.length) {
    spans.push({ type: 'text', value: input.slice(lastIndex) });
  }

  return spans;
}

/**
 * Pure, safe block-level Markdown parser tailored for structured Arabic Gemini responses.
 * Handles headings (##, ###, ####), bullet lists (-, *, •), numbered lists (1., 2.),
 * horizontal dividers (---), and paragraphs cleanly without dangerouslySetInnerHTML.
 */
export function parseSafeMarkdownBlocks(rawText: string): MarkdownBlock[] {
  if (!rawText || !rawText.trim()) return [];

  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let paragraphLines: string[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) return;
    const joined = paragraphLines.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) {
      blocks.push({ type: 'paragraph', spans: parseInlineMarkdown(joined) });
    }
    paragraphLines = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();

    if (!line) {
      flushParagraph();
      i += 1;
      continue;
    }

    if (/^([-*_])\1{2,}$/.test(line)) {
      flushParagraph();
      blocks.push({ type: 'divider' });
      i += 1;
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      const rawLevel = headingMatch[1].length;
      const level: 2 | 3 | 4 = rawLevel <= 2 ? 2 : rawLevel === 3 ? 3 : 4;
      blocks.push({
        type: 'heading',
        level,
        spans: parseInlineMarkdown(headingMatch[2].trim()),
      });
      i += 1;
      continue;
    }

    // Standalone bold line acts cleanly as a compact section sub-heading
    const standaloneBoldMatch = line.match(/^\*\*([^*]{2,90})\*\*:?$/);
    if (standaloneBoldMatch && paragraphLines.length === 0) {
      blocks.push({
        type: 'heading',
        level: 4,
        spans: [{ type: 'bold', value: standaloneBoldMatch[1].trim() }],
      });
      i += 1;
      continue;
    }

    const bulletMatch = line.match(/^(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      const items: MarkdownInlineSpan[][] = [];
      while (i < lines.length) {
        const current = lines[i].trim();
        const m = current.match(/^(?:[-*•])\s+(.+)$/);
        if (!m) break;
        items.push(parseInlineMarkdown(m[1].trim()));
        i += 1;
      }
      if (items.length > 0) {
        blocks.push({ type: 'ul', items });
      }
      continue;
    }

    const orderedMatch = line.match(/^(\d+)[.)\-]\s+(.+)$/);
    if (orderedMatch) {
      flushParagraph();
      const items: Array<{ index: number; spans: MarkdownInlineSpan[] }> = [];
      while (i < lines.length) {
        const current = lines[i].trim();
        const m = current.match(/^(\d+)[.)\-]\s+(.+)$/);
        if (m) {
          items.push({
            index: Number(m[1]) || items.length + 1,
            spans: parseInlineMarkdown(m[2].trim()),
          });
          i += 1;
          continue;
        }
        // Indented continuation line inside a numbered step
        if (current && lines[i].startsWith('   ') && items.length > 0) {
          const prev = items[items.length - 1];
          prev.spans = [...prev.spans, { type: 'text', value: ' ' }, ...parseInlineMarkdown(current)];
          i += 1;
          continue;
        }
        break;
      }
      if (items.length > 0) {
        blocks.push({ type: 'ol', items });
      }
      continue;
    }

    paragraphLines.push(line);
    i += 1;
  }

  flushParagraph();
  return blocks;
}
