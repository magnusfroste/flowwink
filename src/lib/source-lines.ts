/**
 * Where a rendered block came from in its markdown — the thread that lets a
 * reader switch to the source and land on the same paragraph, and back.
 *
 * `rehypeSourceLines` stamps `data-source-line` (1-based, the block's first
 * line) on every block element react-markdown draws. The rest are the
 * arithmetic both directions need.
 */
import type { Root, Element, ElementContent } from 'hast';

const BLOCKS = new Set(['p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'pre', 'blockquote', 'table', 'tr', 'hr', 'ul', 'ol']);

export function rehypeSourceLines() {
  const walk = (node: Root | Element) => {
    for (const child of node.children as ElementContent[]) {
      if (child.type !== 'element') continue;
      const line = child.position?.start.line;
      if (BLOCKS.has(child.tagName) && line) {
        child.properties = { ...child.properties, dataSourceLine: line };
      }
      walk(child);
    }
  };
  return (tree: Root) => walk(tree);
}

/** The character offset where 1-based `line` starts in `text` (the end when past it). */
export function lineStartOffset(text: string, line: number): number {
  let offset = 0;
  for (let l = 1; l < line; l++) {
    const next = text.indexOf('\n', offset);
    if (next < 0) return text.length;
    offset = next + 1;
  }
  return offset;
}

/** The 1-based line `offset` sits on. */
export function lineAt(text: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < Math.min(offset, text.length); i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

/** The nearest ancestor that scrolls — the admin's <main>, or the document. */
export function scrollParent(el: HTMLElement | null): HTMLElement {
  for (let n = el?.parentElement; n; n = n.parentElement) {
    const { overflowY } = getComputedStyle(n);
    if ((overflowY === 'auto' || overflowY === 'scroll') && n.scrollHeight > n.clientHeight) return n;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

/**
 * How far below a textarea's top edge the character at `offset` is drawn —
 * measured with a mirror element that wraps text exactly as the textarea does.
 */
export function caretTop(ta: HTMLTextAreaElement, offset: number): number {
  const style = getComputedStyle(ta);
  const mirror = document.createElement('div');
  for (const prop of [
    'boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
    'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight',
    'textTransform', 'wordSpacing', 'textIndent', 'tabSize',
  ] as const) {
    mirror.style[prop] = style[prop];
  }
  mirror.style.position = 'absolute';
  mirror.style.visibility = 'hidden';
  mirror.style.top = '0';
  mirror.style.left = '-9999px';
  mirror.style.whiteSpace = 'pre-wrap';
  mirror.style.overflowWrap = 'break-word';
  mirror.textContent = ta.value.slice(0, offset);
  const marker = document.createElement('span');
  marker.textContent = '​';
  mirror.appendChild(marker);
  document.body.appendChild(mirror);
  const top = marker.offsetTop;
  mirror.remove();
  return top;
}
