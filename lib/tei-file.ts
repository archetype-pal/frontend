/** What may stand before the root element: declaration, instructions, comments, a DOCTYPE. */
const PROLOG_RE =
  /^\s*(?:(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>)\s*)*/;
/** A whole TEI document, also when its elements carry a prefix (`<tei:TEI>`). */
const DOCUMENT_RE = /^<(?:[\w.-]+:)?(?:TEI|teiCorpus)\b/;

export type TeiFragment = {
  content: string;
  /** Lines of the file before the fragment, to give an error its line in the file. */
  linesBefore: number;
};

/**
 * The part of a TEI file that an image-text stores: the inside of `<body>`. A file that holds
 * only such a fragment is taken whole. Null for a document without a body we can read, which
 * would otherwise be stored header and all.
 *
 * Links to image regions are left out: a region belongs to one image, and the file may be
 * imported to another.
 */
export function teiFragment(source: string): TeiFragment | null {
  let start = PROLOG_RE.exec(source)?.[0].length ?? 0;
  let end = source.length;
  if (DOCUMENT_RE.test(source.slice(start))) {
    const open = /<body(?:\s[^>]*)?(?<!\/)>/.exec(source);
    end = source.lastIndexOf('</body>');
    if (!open || end < open.index) return null;
    start = open.index + open[0].length;
  }
  const body = source.slice(start, end);
  if (!body.trim()) return null;
  start += body.length - body.trimStart().length;
  return {
    content: withoutRegionLinks(body.trim()),
    linesBefore: source.slice(0, start).split('\n').length - 1,
  };
}

function withoutRegionLinks(xml: string): string {
  return xml.replace(/\scorresp=(["'])([^"']*)\1/g, (attribute, quote: string, value: string) => {
    const targets = value.split(/\s+/).filter(Boolean);
    const kept = targets.filter((target) => !/^#?gid-\d+$/.test(target));
    if (kept.length === targets.length) return attribute;
    return kept.length > 0 ? ` corresp=${quote}${kept.join(' ')}${quote}` : '';
  });
}
