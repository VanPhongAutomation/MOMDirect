import type { Content, ContentText } from 'pdfmake/interfaces';

const HTML_TAG_REGEX = /<\/?(?:p|div|br|b|strong|i|em|u|s|strike|del|span|font|ul|ol|li)\b[^>]*>/i;

export function isRichHtml(value: string | undefined | null): boolean {
  if (!value) return false;
  return HTML_TAG_REGEX.test(value);
}

/**
 * Converts rgb(r, g, b) / rgba(...) or 3-digit #rgb into #RRGGBB hex required by pdfmake.
 */
export function cssColorToHex(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const s = raw.trim().toLowerCase();
  if (!s || s === 'transparent' || s === 'inherit' || s === 'initial' || s === 'none') {
    return undefined;
  }

  // Already #RRGGBB
  if (/^#[0-9a-f]{6}$/i.test(s)) {
    return s.toUpperCase();
  }

  // Short #RGB
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toUpperCase();
  }

  // rgb(...) or rgba(...)
  const rgbMatch = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgbMatch) {
    const alpha = rgbMatch[4] !== undefined ? parseFloat(rgbMatch[4]) : 1;
    if (alpha === 0) return undefined;
    const toHex = (n: string) =>
      Math.max(0, Math.min(255, parseInt(n, 10)))
        .toString(16)
        .padStart(2, '0');
    return `#${toHex(rgbMatch[1])}${toHex(rgbMatch[2])}${toHex(rgbMatch[3])}`.toUpperCase();
  }

  // Common named colors fallback
  const named: Record<string, string> = {
    black: '#000000',
    white: '#FFFFFF',
    red: '#DC2626',
    blue: '#1D4ED8',
    green: '#059669',
    orange: '#D97706',
    yellow: '#FEF08A',
    purple: '#7C3AED',
    gray: '#64748B',
    grey: '#64748B',
  };
  return named[s];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Converts legacy plain text into clean HTML for the WYSIWYG editor.
 */
export function toEditorHtml(value: string): string {
  if (!value) return '';
  if (isRichHtml(value)) return sanitizeRichHtml(value);
  return escapeHtml(value).replace(/\n/g, '<br>');
}

const ALLOWED_TAGS = new Set([
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'SPAN',
  'FONT',
  'BR',
  'P',
  'DIV',
  'UL',
  'OL',
  'LI',
]);

/**
 * Strict DOM-based allowlist sanitizer. Strips scripts, classes, event handlers,
 * and extraneous Word/browser CSS while preserving Bold, Italic, Underline,
 * Strikethrough, Text Color, Background Highlight, and Lists.
 */
export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof document === 'undefined') return rawHtml;

  const template = document.createElement('template');
  template.innerHTML = rawHtml;

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) {
      return null;
    }

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    // Drop dangerous/non-content tags completely
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'META') {
      return null;
    }

    // Unwrap disallowed container tags while keeping their safe children
    if (!ALLOWED_TAGS.has(tag)) {
      const frag = document.createDocumentFragment();
      Array.from(el.childNodes).forEach((child) => {
        const cleaned = cleanNode(child);
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    // Normalize <font color="..."> to <span style="color: ...">
    const outTag = tag === 'FONT' ? 'SPAN' : tag === 'STRIKE' ? 'S' : tag;
    const outEl = document.createElement(outTag.toLowerCase());

    const colorHex =
      cssColorToHex(el.style?.color) ||
      (tag === 'FONT' ? cssColorToHex(el.getAttribute('color')) : undefined);
    const bgHex = cssColorToHex(el.style?.backgroundColor);

    if (colorHex) outEl.style.color = colorHex;
    if (bgHex && bgHex !== '#FFFFFF') outEl.style.backgroundColor = bgHex;

    const fw = el.style?.fontWeight;
    if (fw === 'bold' || (fw && parseInt(fw, 10) >= 600)) {
      outEl.style.fontWeight = 'bold';
    }
    if (el.style?.fontStyle === 'italic') {
      outEl.style.fontStyle = 'italic';
    }
    const td = el.style?.textDecoration || el.style?.textDecorationLine || '';
    if (td.includes('underline') && td.includes('line-through')) {
      outEl.style.textDecoration = 'underline line-through';
    } else if (td.includes('underline')) {
      outEl.style.textDecoration = 'underline';
    } else if (td.includes('line-through')) {
      outEl.style.textDecoration = 'line-through';
    }

    Array.from(el.childNodes).forEach((child) => {
      const cleaned = cleanNode(child);
      if (cleaned) outEl.appendChild(cleaned);
    });

    return outEl;
  };

  const container = document.createElement('div');
  Array.from(template.content.childNodes).forEach((child) => {
    const cleaned = cleanNode(child);
    if (cleaned) container.appendChild(cleaned);
  });

  // Return empty string if no visible text exists
  const plain = (container.textContent || '').replace(/\u00A0/g, ' ').trim();
  if (!plain) return '';

  return container.innerHTML;
}

/**
 * Extracts clean plain text from either plain text or formatted HTML
 * (for search, CSV, Email, Markdown, Translation, and validation).
 */
export function richTextToPlain(value: string | undefined | null): string {
  if (!value) return '';
  if (!isRichHtml(value)) return value;
  if (typeof document === 'undefined') {
    return value.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
  }

  const div = document.createElement('div');
  div.innerHTML = sanitizeRichHtml(value);

  const lines: string[] = [];
  let current = '';

  const flush = () => {
    lines.push(current.replace(/\u00A0/g, ' ').trimEnd());
    current = '';
  };

  const walk = (node: Node, listCtx?: { type: 'ul' | 'ol'; index: number }) => {
    if (node.nodeType === Node.TEXT_NODE) {
      current += node.textContent || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();

    if (tag === 'BR') {
      flush();
      return;
    }

    if (tag === 'UL' || tag === 'OL') {
      if (current.trim()) flush();
      let idx = 0;
      Array.from(el.children).forEach((child) => {
        if (child.tagName.toUpperCase() === 'LI') {
          idx += 1;
          walk(child, { type: tag === 'OL' ? 'ol' : 'ul', index: idx });
        }
      });
      return;
    }

    if (tag === 'LI') {
      if (current.trim()) flush();
      const prefix = listCtx?.type === 'ol' ? `${listCtx.index}. ` : '• ';
      current += prefix;
      Array.from(el.childNodes).forEach((c) => walk(c));
      flush();
      return;
    }

    if (tag === 'P' || tag === 'DIV') {
      if (current.trim()) flush();
      Array.from(el.childNodes).forEach((c) => walk(c));
      if (current.trim()) flush();
      return;
    }

    Array.from(el.childNodes).forEach((c) => walk(c, listCtx));
  };

  Array.from(div.childNodes).forEach((c) => walk(c));
  if (current.trim()) flush();

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

interface InlineStyleState {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  lineThrough?: boolean;
  color?: string;
  background?: string;
}

function mergeStyleFromElement(el: HTMLElement, parent: InlineStyleState): InlineStyleState {
  const next: InlineStyleState = { ...parent };
  const tag = el.tagName.toUpperCase();

  if (tag === 'B' || tag === 'STRONG') next.bold = true;
  if (tag === 'I' || tag === 'EM') next.italics = true;
  if (tag === 'U') next.underline = true;
  if (tag === 'S' || tag === 'STRIKE' || tag === 'DEL') next.lineThrough = true;

  const fw = el.style?.fontWeight;
  if (fw === 'bold' || (fw && parseInt(fw, 10) >= 600)) next.bold = true;
  if (el.style?.fontStyle === 'italic') next.italics = true;

  const td = el.style?.textDecoration || el.style?.textDecorationLine || '';
  if (td.includes('underline')) next.underline = true;
  if (td.includes('line-through')) next.lineThrough = true;

  const colorHex =
    cssColorToHex(el.style?.color) ||
    (tag === 'FONT' ? cssColorToHex(el.getAttribute('color')) : undefined);
  if (colorHex) next.color = colorHex;

  const bgHex = cssColorToHex(el.style?.backgroundColor);
  if (bgHex && bgHex !== '#FFFFFF') next.background = bgHex;

  return next;
}

function buildTextFragment(text: string, style: InlineStyleState): ContentText | string {
  const hasFormatting =
    style.bold ||
    style.italics ||
    style.underline ||
    style.lineThrough ||
    style.color ||
    style.background;

  if (!hasFormatting) return text;

  const obj: ContentText = { text };
  if (style.bold) obj.bold = true;
  if (style.italics) obj.italics = true;
  if (style.underline) obj.decoration = 'underline';
  else if (style.lineThrough) obj.decoration = 'lineThrough';
  if (style.color) obj.color = style.color;
  if (style.background) obj.background = style.background;
  return obj;
}

/**
 * Converts either plain text or sanitized Rich HTML into native pdfmake vector Content blocks,
 * preserving Bold, Italic, Underline, Strikethrough, Text Color, Highlight Background, and Lists.
 */
export function richTextToPdfMake(
  value: string | undefined | null,
  baseOpts: { fontSize?: number; color?: string; lineHeight?: number } = {},
): Content[] {
  const fontSize = baseOpts.fontSize ?? 8.2;
  const defaultColor = baseOpts.color ?? '#0F172A';
  const lineHeight = baseOpts.lineHeight ?? 1.35;

  if (!value || !value.trim()) {
    return [{ text: '—', fontSize, color: defaultColor, lineHeight }];
  }

  if (!isRichHtml(value) || typeof document === 'undefined') {
    return [{ text: value, fontSize, color: defaultColor, lineHeight }];
  }

  const root = document.createElement('div');
  root.innerHTML = sanitizeRichHtml(value);

  const blocks: Content[] = [];
  let inlineBuffer: Array<ContentText | string> = [];

  const flushInline = (extraMarginBottom = 2) => {
    if (inlineBuffer.length === 0) return;
    // Skip purely whitespace single buffers
    const joined = inlineBuffer
      .map((item) => (typeof item === 'string' ? item : String(item.text || '')))
      .join('');
    if (!joined.replace(/\u00A0/g, ' ').trim()) {
      inlineBuffer = [];
      return;
    }
    blocks.push({
      text: inlineBuffer,
      fontSize,
      color: defaultColor,
      lineHeight,
      margin: [0, 0, 0, extraMarginBottom],
    });
    inlineBuffer = [];
  };

  const collectInlineSegments = (node: Node, style: InlineStyleState): Array<ContentText | string> => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/\u00A0/g, ' ');
      if (!txt) return [];
      return [buildTextFragment(txt, style)];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    if (tag === 'BR') return ['\n'];
    const nextStyle = mergeStyleFromElement(el, style);
    const out: Array<ContentText | string> = [];
    Array.from(el.childNodes).forEach((child) => {
      out.push(...collectInlineSegments(child, nextStyle));
    });
    return out;
  };

  const walk = (node: Node, style: InlineStyleState) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = (node.textContent || '').replace(/\u00A0/g, ' ');
      if (txt) inlineBuffer.push(buildTextFragment(txt, style));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const el = node as HTMLElement;
    const tag = el.tagName.toUpperCase();
    const nextStyle = mergeStyleFromElement(el, style);

    if (tag === 'BR') {
      inlineBuffer.push('\n');
      return;
    }

    if (tag === 'UL' || tag === 'OL') {
      flushInline(2);
      const listItems: Content[] = [];
      Array.from(el.children).forEach((li) => {
        if (li.tagName.toUpperCase() !== 'LI') return;
        const liStyle = mergeStyleFromElement(li as HTMLElement, nextStyle);
        const segs: Array<ContentText | string> = [];
        Array.from(li.childNodes).forEach((child) => {
          segs.push(...collectInlineSegments(child, liStyle));
        });
        if (segs.length > 0) {
          listItems.push({
            text: segs,
            fontSize,
            color: defaultColor,
            lineHeight,
            margin: [0, 0, 0, 1.5],
          });
        }
      });

      if (listItems.length > 0) {
        if (tag === 'OL') {
          blocks.push({ ol: listItems, margin: [2, 1, 0, 3] });
        } else {
          blocks.push({ ul: listItems, margin: [2, 1, 0, 3] });
        }
      }
      return;
    }

    if (tag === 'P' || tag === 'DIV') {
      flushInline(2);
      Array.from(el.childNodes).forEach((child) => walk(child, nextStyle));
      flushInline(2);
      return;
    }

    Array.from(el.childNodes).forEach((child) => walk(child, nextStyle));
  };

  Array.from(root.childNodes).forEach((child) => walk(child, {}));
  flushInline(0);

  if (blocks.length === 0) {
    return [{ text: richTextToPlain(value) || '—', fontSize, color: defaultColor, lineHeight }];
  }

  return blocks;
}
