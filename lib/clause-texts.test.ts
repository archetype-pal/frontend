import { describe, expect, it } from 'vitest';
import { clauseTexts } from './clause-texts';

const both = { content: 'Salutem', translation: 'greeting' };
const fields = (...args: Parameters<typeof clauseTexts>) =>
  clauseTexts(...args).map(({ text }) => text);

describe('clauseTexts', () => {
  it('shows the texts the setting names, both by default', () => {
    expect(fields(both)).toEqual(['Salutem', 'greeting']);
    expect(fields(both, 'transcription')).toEqual(['Salutem']);
    expect(fields(both, 'translation')).toEqual(['greeting']);
  });

  it('shows the only text a clause has, whatever the setting', () => {
    expect(fields({ content: 'Salutem' }, 'translation')).toEqual(['Salutem']);
    expect(fields({ content: 'greeting' }, 'transcription')).toEqual(['greeting']);
  });
});
