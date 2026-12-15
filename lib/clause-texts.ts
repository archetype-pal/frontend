import type { TextDisplayMode } from '@/types/annotation-viewer';
import type { ClauseListItem } from '@/types/search';

type ClauseText = { field: 'content' | 'translation'; text: string };

/**
 * The texts a clause result shows under `display`, transcription first. A clause
 * that lacks the chosen text shows the one it has, so no result is ever blank.
 */
export function clauseTexts(
  clause: Pick<ClauseListItem, 'content' | 'translation'>,
  display: TextDisplayMode = 'both'
): ClauseText[] {
  const content: ClauseText = { field: 'content', text: clause.content };
  if (!clause.translation || display === 'transcription') return [content];
  const translation: ClauseText = { field: 'translation', text: clause.translation };
  return display === 'translation' ? [translation] : [content, translation];
}
