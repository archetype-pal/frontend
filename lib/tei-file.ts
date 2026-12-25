/** What may stand before the root element: declaration, instructions, comments, a DOCTYPE. */
const PROLOG_RE =
  /^﻿?\s*(?:(?:<\?[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?[^>]*>)\s*)*/;

export type TeiFragment = {
  content: string;
  /** Lines of the file before the fragment, to give an error its line in the file. */
  linesBefore: number;
};

/**
 * The part of a TEI file that an image-text stores: the inside of `<body>`. A file that holds
 * only such a fragment is taken whole, so both our own download and a loose fragment import.
 */
export function teiFragment(source: string): TeiFragment {
  const prolog = PROLOG_RE.exec(source)?.[0].length ?? 0;
  let start = prolog;
  let end = source.length;
  if (/^<TEI[\s>]/.test(source.slice(prolog))) {
    const open = /<body\b[^>]*>/.exec(source);
    const close = source.lastIndexOf('</body>');
    if (open && close > open.index) {
      start = open.index + open[0].length;
      end = close;
    }
  }
  const body = source.slice(start, end);
  start += body.length - body.trimStart().length;
  return { content: body.trim(), linesBefore: source.slice(0, start).split('\n').length - 1 };
}
