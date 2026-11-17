/** Alignments the editor can store. Anything else is dropped. */
export const TEXT_ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;
export type TextAlignment = typeof TEXT_ALIGNMENTS[number];

const CLASS_PREFIX = 'text-align-';

function asAlignment(value: string | null | undefined): TextAlignment | null {
  const normalized = (value ?? '').trim().toLowerCase();
  return (TEXT_ALIGNMENTS as readonly string[]).includes(normalized) ? (normalized as TextAlignment) : null;
}

function alignmentClassOf(element: Element): TextAlignment | null {
  for (const name of Array.from(element.classList)) {
    if (name.startsWith(CLASS_PREFIX)) {
      const alignment = asAlignment(name.slice(CLASS_PREFIX.length));
      if (alignment) return alignment;
    }
  }
  return null;
}

/**
 * Rewrites rich text into its stored form: alignment is a `text-align-*` class instead of an
 * inline style or `align` attribute. The HTML sanitizer removes `style` but keeps `class`,
 * so only this form survives being loaded again. The markup is parsed in an inert document.
 */
export function alignmentToClasses(html: string): string {
  if (!html) return '';
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  body.querySelectorAll<HTMLElement>('[style], [align]').forEach(element => {
    const alignment = asAlignment(element.style.textAlign) ?? asAlignment(element.getAttribute('align'));
    element.style.removeProperty('text-align');
    if (!element.getAttribute('style')?.trim()) {
      element.removeAttribute('style');
    }
    element.removeAttribute('align');
    if (alignment) {
      Array.from(element.classList)
        .filter(name => name.startsWith(CLASS_PREFIX))
        .forEach(name => element.classList.remove(name));
      element.classList.add(`${CLASS_PREFIX}${alignment}`);
    }
  });
  return body.innerHTML;
}

/**
 * Applies the stored alignment classes of sanitized content as inline styles, which the
 * browser's editing commands read and toggle. Every class is removed afterwards: the
 * alignment classes are the only ones the editor writes, so no other class is trusted.
 */
export function applyAlignmentClasses(root: HTMLElement): void {
  root.querySelectorAll<HTMLElement>('[class]').forEach(element => {
    const alignment = alignmentClassOf(element);
    element.removeAttribute('class');
    if (alignment) {
      element.style.textAlign = alignment;
    }
  });
}
