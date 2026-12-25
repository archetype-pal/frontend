import { describe, expect, it } from 'vitest';

import { teiFragment } from './tei-file';

const DOWNLOAD = `<?xml version="1.0" encoding="UTF-8"?>
<?xml-model href="https://tei-c.org/tei_all.rng" type="application/xml"?>
<TEI xmlns="http://www.tei-c.org/ns/1.0">
  <teiHeader><fileDesc/></teiHeader>
  <text>
    <body><p>Omnibus <seg corresp="#gid-7">sancte</seg></p>
<p>Testibus</p></body>
  </text>
</TEI>
`;

describe('teiFragment', () => {
  it('takes the inside of the body of a full document, and knows its line', () => {
    expect(teiFragment(DOWNLOAD)).toEqual({
      content: '<p>Omnibus <seg>sancte</seg></p>\n<p>Testibus</p>',
      linesBefore: 5,
    });
  });

  it('takes a loose fragment whole, without what stands before it', () => {
    expect(teiFragment('﻿<?xml version="1.0"?>\n<!-- mine -->\n<p>Omnibus</p>\n')).toEqual({
      content: '<p>Omnibus</p>',
      linesBefore: 2,
    });
    expect(teiFragment('<p>Omnibus</p>')?.linesBefore).toBe(0);
  });

  it.each([
    '<TEI><text/></TEI>',
    '<TEI><text><body/></text></TEI>',
    '<TEI><text><body> </body></text></TEI>',
    '<tei:TEI xmlns:tei="http://www.tei-c.org/ns/1.0"><tei:text><tei:body><tei:p/></tei:body></tei:text></tei:TEI>',
    '<?xml version="1.0"?><teiCorpus><teiHeader/></teiCorpus>',
    '',
  ])('refuses a document without a body it can read: %s', (source) => {
    expect(teiFragment(source)).toBeNull();
  });

  it('leaves out only the links to image regions', () => {
    const { content } = teiFragment(
      `<p><seg corresp="#gid-7 #note1" type="x">a</seg><seg corresp='#gid-8'>b</seg><seg corresp="#n">c</seg></p>`
    )!;
    expect(content).toBe(
      '<p><seg corresp="#note1" type="x">a</seg><seg>b</seg><seg corresp="#n">c</seg></p>'
    );
  });

  it('skips a DOCTYPE with its own declarations', () => {
    expect(
      teiFragment('<!DOCTYPE TEI [<!ENTITY a "b">]><TEI><text><body><p/></body></text></TEI>')
        ?.content
    ).toBe('<p/>');
  });
});
