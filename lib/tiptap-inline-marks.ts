import { Mark } from '@tiptap/react';

/**
 * Marks the toolbar has no button for, kept so that opening and saving imported
 * HTML does not drop them. Not inclusive: text typed after one is plain.
 */
export const Superscript = Mark.create({
  name: 'superscript',
  inclusive: false,
  parseHTML: () => [{ tag: 'sup' }],
  renderHTML: () => ['sup', 0],
});

export const Subscript = Mark.create({
  name: 'subscript',
  inclusive: false,
  parseHTML: () => [{ tag: 'sub' }],
  renderHTML: () => ['sub', 0],
});

export const SmallCaps = Mark.create({
  name: 'smallCaps',
  inclusive: false,
  parseHTML: () => [{ style: 'font-variant=small-caps' }],
  renderHTML: () => ['span', { style: 'font-variant: small-caps' }, 0],
});
