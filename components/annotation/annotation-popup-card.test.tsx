import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as React from 'react';

import { AnnotationPopupCard } from './annotation-popup-card';
import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { useDraggablePosition } from '@/hooks/use-draggable-position';
import { getDefaultModelLabelsConfig } from '@/lib/model-labels';

type AnnotationPopupCardProps = React.ComponentProps<typeof AnnotationPopupCard>;

function renderCard(overrides: Partial<AnnotationPopupCardProps> = {}) {
  const props: AnnotationPopupCardProps = {
    title: 'Annotation',
    isDraftAnnotation: true,
    annotationKind: 'public',
    popupCapabilities: {
      canShare: true,
      canUseCollection: false,
      canEditDraft: true,
      canPersistDraft: true,
      canViewEditorMeta: true,
      canEditEditorial: true,
    },
    popupTransform: 'translate3d(0, 0, 0)',
    hasLocalChanges: false,
    isShareUrlVisible: false,
    shareUrl: '',
    onCopyShareUrl: vi.fn(),
    onHideShareUrl: vi.fn(),
    onShareSelectedAnnotation: vi.fn(),
    onCloseSelectedAnnotation: vi.fn(),
    draftAllographText: '',
    onDraftAllographTextChange: vi.fn(),
    draftNoteText: '',
    onDraftNoteTextChange: vi.fn(),
    popupEditorMode: 'standard_draft',
    allographOptions: [],
    handOptions: [],
    draftAllographId: null,
    allographLocked: false,
    draftHandId: null,
    onDraftAllographIdChange: vi.fn(),
    onDraftHandIdChange: vi.fn(),
    draftGraphcomponentSet: [],
    onDraftGraphcomponentSetChange: vi.fn(),
    draftPositionIds: [],
    onDraftPositionIdsChange: vi.fn(),
    draftInternalNoteText: '',
    onDraftInternalNoteTextChange: vi.fn(),
    onCancelDraftAnnotation: vi.fn(),
    onConfirmDraftAnnotation: vi.fn(),
    popupTab: 'details',
    onPopupTabChange: vi.fn(),
    hasPositionsTab: false,
    selectedComponentGroups: [],
    selectedPositionLabels: [],
    selectedNotes: [],
    ...overrides,
  };

  render(
    <ModelLabelsProvider initialConfig={getDefaultModelLabelsConfig()}>
      <AnnotationPopupCard {...props} />
    </ModelLabelsProvider>
  );

  return props;
}

describe('AnnotationPopupCard', () => {
  it('moves standard annotation notes into a separate tab', () => {
    const props = renderCard();

    expect(screen.getByRole('tab', { name: 'Details' }).getAttribute('data-state')).toBe('active');
    expect(screen.getByRole('tab', { name: 'Components' }).getAttribute('data-state')).toBe(
      'inactive'
    );
    expect(screen.getByRole('tab', { name: 'Positions' }).getAttribute('data-state')).toBe(
      'inactive'
    );
    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('data-state')).toBe('inactive');
    expect(screen.queryByPlaceholderText('Type note')).toBeNull();

    fireEvent.mouseDown(screen.getByRole('tab', { name: 'Notes' }), {
      button: 0,
      ctrlKey: false,
    });
    expect(props.onPopupTabChange).toHaveBeenCalledWith('notes');
  });

  it('renders standard components in their own tab', () => {
    renderCard({ popupTab: 'components' });

    expect(screen.getByRole('tab', { name: 'Components' }).getAttribute('data-state')).toBe(
      'active'
    );
    expect(screen.getAllByText('Components').length).toBeGreaterThan(1);
    expect(
      screen.getByText('Choose an allograph to load the related components and features.')
    ).not.toBeNull();
  });

  it('says where defaults are set, also on hover of the greyed-out button', () => {
    renderCard({
      popupTab: 'components',
      allographOptions: [
        {
          id: 5,
          name: 'Caroline',
          components: [
            {
              component_id: 1,
              component_name: 'Stem',
              features: [{ id: 2, name: 'Curved', set_by_default: false }],
            },
          ],
          positions: [],
        },
      ],
      draftAllographId: 5,
      draftGraphcomponentSet: [
        { component: 1, componentName: 'Stem', features: [], featureDetails: [] },
      ],
    });

    const button = screen.getByRole('button', { name: 'Check defaults' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toContain('set in Backoffice, under Characters');
    expect(button.className).toContain('disabled:pointer-events-auto');
  });

  it('renders standard positions in their own tab', () => {
    renderCard({ popupTab: 'positions' });

    expect(screen.getByRole('tab', { name: 'Positions' }).getAttribute('data-state')).toBe(
      'active'
    );
    expect(screen.getAllByText('Positions').length).toBeGreaterThan(1);
    expect(screen.getByText('None selected')).not.toBeNull();
  });

  it('renders the standard note editor when the notes tab is selected', () => {
    renderCard({ popupTab: 'notes' });

    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('data-state')).toBe('active');
    expect(screen.getByPlaceholderText('Type note')).not.toBeNull();
  });

  it('renders editorial annotation notes in the shared tab layout', () => {
    renderCard({
      annotationKind: 'editorial',
      popupEditorMode: 'editorial_draft',
      popupTab: 'notes',
    });

    expect(screen.getByRole('tab', { name: 'Details' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Notes' }).getAttribute('data-state')).toBe('active');
    expect(screen.getByPlaceholderText('Type internal note')).not.toBeNull();
  });

  it('shows saved editorial components, features and positions when present', () => {
    renderCard({
      annotationKind: 'editorial',
      popupEditorMode: 'editorial_existing',
      isDraftAnnotation: false,
      popupTab: 'components',
      hasPositionsTab: true,
      selectedComponentGroups: [
        { componentId: 1, componentName: 'Stem', featureNames: ['Curved', 'Long'] },
      ],
      selectedPositionLabels: ['Initial'],
    });

    expect(screen.getByRole('tab', { name: 'Components' }).getAttribute('data-state')).toBe(
      'active'
    );
    expect(screen.getByRole('tab', { name: 'Positions' })).toBeTruthy();
    expect(screen.getByText('Stem')).toBeTruthy();
    expect(screen.getByText('Curved')).toBeTruthy();
    expect(screen.getByText('Long')).toBeTruthy();
  });

  it('shows a saved editorial annotation read only to a user who may not edit it', () => {
    renderCard({
      annotationKind: 'editorial',
      popupEditorMode: 'editorial_read_only',
      isDraftAnnotation: false,
      popupTab: 'notes',
      draftInternalNoteText: 'Check the witness list',
    });

    const note = screen.getByDisplayValue('Check the witness list');
    expect(note.hasAttribute('readonly')).toBe(true);
    expect(note.hasAttribute('disabled')).toBe(false);
    expect(screen.queryByRole('button', { name: 'OK' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('includes saved editorial components and positions in the details overview', () => {
    renderCard({
      annotationKind: 'editorial',
      popupEditorMode: 'editorial_existing',
      isDraftAnnotation: false,
      hasPositionsTab: true,
      selectedComponentGroups: [
        { componentId: 1, componentName: 'Stem', featureNames: ['Curved'] },
      ],
      selectedPositionLabels: ['Initial'],
    });

    expect(screen.getByText('Components & features')).toBeTruthy();
    expect(screen.getByText('Stem')).toBeTruthy();
    expect(screen.getByText('Curved')).toBeTruthy();
    expect(screen.getAllByText('Positions').length).toBeGreaterThan(1);
    expect(screen.getByText('Initial')).toBeTruthy();
  });

  it('shows component and position details to public readers without separate tabs', () => {
    renderCard({
      popupEditorMode: 'public_existing',
      isDraftAnnotation: false,
      metaSummary: {
        kindLabel: 'Public',
        allographLabel: 'a, Caroline',
        handLabel: 'Hand A',
      },
      hasPositionsTab: true,
      selectedComponentGroups: [
        { componentId: 1, componentName: 'Stem', featureNames: ['Curved'] },
      ],
      selectedPositionLabels: ['Initial'],
    });

    expect(screen.getByRole('tab', { name: 'Details' }).getAttribute('data-state')).toBe('active');
    expect(screen.queryByRole('tab', { name: 'Components' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Positions' })).toBeNull();
    expect(screen.getByText('Annotation details')).toBeTruthy();
    expect(screen.getByText('a, Caroline')).toBeTruthy();
    expect(screen.getByText('Hand A')).toBeTruthy();
    expect(screen.getByText('Components & features')).toBeTruthy();
    expect(screen.getByText('Stem')).toBeTruthy();
    expect(screen.getByText('Curved')).toBeTruthy();
    // Public readers see the Positions section inline (no Positions tab), so the
    // label appears exactly once.
    expect(screen.getByText('Positions')).toBeTruthy();
    expect(screen.getByText('Initial')).toBeTruthy();
  });

  it('shows live component and position details in the saved standard editor overview', () => {
    renderCard({
      popupEditorMode: 'standard_existing',
      isDraftAnnotation: false,
      allographOptions: [
        {
          id: 5,
          name: 'Caroline',
          character_name: 'a',
          components: [],
          positions: [{ id: 7, name: 'Initial' }],
        },
      ],
      draftAllographId: 5,
      draftGraphcomponentSet: [
        {
          component: 1,
          componentName: 'Stem',
          features: [2],
          featureDetails: [{ id: 2, name: 'Curved' }],
        },
      ],
      draftPositionIds: [7],
    });

    expect(screen.getByText('Components & features')).toBeTruthy();
    expect(screen.getByText('Stem')).toBeTruthy();
    expect(screen.getByText('Curved')).toBeTruthy();
    expect(screen.getAllByText('Positions').length).toBeGreaterThan(1);
    expect(screen.getByText('Initial')).toBeTruthy();
  });

  it('shows the allograph read-only and compact when locked from the header (standard draft)', () => {
    renderCard({
      popupEditorMode: 'standard_draft',
      allographLocked: true,
      draftAllographId: 5,
      allographOptions: [
        { id: 5, name: 'Caroline', character_name: 'a', components: [], positions: [] },
      ],
      handOptions: [{ id: 1, name: 'Main Hand' }],
      draftHandId: 1,
    });

    // Read-only label is present...
    expect(screen.getByText('a, Caroline')).toBeTruthy();
    // ...and the editable searchable select is gone.
    expect(screen.queryByText('Choose an allograph')).toBeNull();
    // The single hand renders read-only with the same compact layout.
    expect(screen.getByText('Main Hand')).toBeTruthy();
  });

  it('keeps the allograph editable when nothing is locked from the header (standard draft)', () => {
    renderCard({
      popupEditorMode: 'standard_draft',
      allographLocked: false,
      draftAllographId: null,
      allographOptions: [
        { id: 5, name: 'Caroline', character_name: 'a', components: [], positions: [] },
      ],
      handOptions: [
        { id: 1, name: 'Main Hand' },
        { id: 2, name: 'Second Hand' },
      ],
    });

    expect(screen.getByText('Choose an allograph')).toBeTruthy();
  });

  it('shows allograph and hand read-only in the anonymous demo editor when locked', () => {
    renderCard({
      popupEditorMode: 'public_demo_draft',
      allographLocked: true,
      draftAllographId: 5,
      allographOptions: [
        { id: 5, name: 'Caroline', character_name: 'a', components: [], positions: [] },
      ],
      draftHandId: 1,
      handOptions: [{ id: 1, name: 'Main Hand' }],
    });

    expect(screen.queryByPlaceholderText('Type allograph')).toBeNull();
    expect(screen.getByText('a, Caroline')).toBeTruthy();
    expect(screen.getByText('Main Hand')).toBeTruthy();
  });

  it('keeps the free-text allograph input in the demo editor when nothing is locked', () => {
    renderCard({
      popupEditorMode: 'public_demo_draft',
      allographLocked: false,
      draftAllographId: null,
    });

    expect(screen.getByPlaceholderText('Type allograph')).toBeTruthy();
  });

  it('uses compact fixed sizing for lighter popup modes without a resize grip', () => {
    renderCard();

    const dialog = screen.getByRole('dialog');
    // jsdom drops CSS min()/calc() values, so the fixed size is verified via the
    // numeric height seam; production renders `min(${height}px, calc(100vh - 2rem))`.
    expect(dialog.getAttribute('data-popup-height')).toBe('440');
    expect(screen.queryByRole('slider', { name: /resize panel/i })).toBeNull();
  });

  it('uses a slightly taller fixed height for public annotation details', () => {
    renderCard({
      popupEditorMode: 'public_existing',
      isDraftAnnotation: false,
    });

    expect(screen.getByRole('dialog').getAttribute('data-popup-height')).toBe('480');
  });

  it('keeps the expanded fixed height for saved standard editors', () => {
    renderCard({
      popupEditorMode: 'standard_existing',
      isDraftAnnotation: false,
    });

    expect(screen.getByRole('dialog').getAttribute('data-popup-height')).toBe('560');
  });

  it('explains both save paths and disables OK for an unchanged existing annotation', () => {
    renderCard({
      isDraftAnnotation: false,
      popupEditorMode: 'standard_existing',
    });

    expect(
      screen.getByText(/Press OK to keep changes local for the main toolbar Save/)
    ).toBeTruthy();
    expect(screen.getByText(/Save Annotation \(s\) in this popup header/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'OK' }).hasAttribute('disabled')).toBe(true);
  });

  it('enables OK when an existing annotation has local popup changes', () => {
    renderCard({
      isDraftAnnotation: false,
      popupEditorMode: 'editorial_existing',
      annotationKind: 'editorial',
      hasLocalChanges: true,
    });

    expect(screen.getByRole('button', { name: 'OK' }).hasAttribute('disabled')).toBe(false);
  });

  it('passes the popup save disabled state through to the header action', () => {
    renderCard({
      canSaveAnnotationShortcut: true,
      isSaveAnnotationShortcutDisabled: true,
      onSaveAnnotationShortcut: vi.fn(),
    });

    const saveAnnotation = screen.getByRole('button', { name: 'Save Annotation' });
    expect(saveAnnotation.hasAttribute('disabled')).toBe(true);
    expect(saveAnnotation.getAttribute('aria-keyshortcuts')).toBe('S');
  });

  it('takes focus when a draft opens, and Enter confirms it', () => {
    const props = renderCard();

    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(dialog);

    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(props.onConfirmDraftAnnotation).toHaveBeenCalledTimes(1);
  });

  it('leaves focus alone for a saved annotation, and Enter needs a change to confirm', () => {
    const saved = { isDraftAnnotation: false, popupEditorMode: 'standard_existing' } as const;
    const props = renderCard(saved);

    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(dialog, { key: 'Enter' });
    expect(props.onConfirmDraftAnnotation).not.toHaveBeenCalled();

    cleanup();
    const changed = renderCard({ ...saved, hasLocalChanges: true });
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
    expect(changed.onConfirmDraftAnnotation).toHaveBeenCalledTimes(1);
  });

  it('confirms with Enter from a checkbox but not from a button or the note field', () => {
    const allograph = {
      id: 1,
      name: 'Caroline',
      components: [],
      positions: [{ id: 5, name: 'Initial' }],
    } as unknown as AnnotationPopupCardProps['allographOptions'][number];
    const props = renderCard({
      popupTab: 'positions',
      allographOptions: [allograph],
      draftAllographId: 1,
    });

    fireEvent.keyDown(screen.getByRole('button', { name: 'Discard' }), { key: 'Enter' });
    expect(props.onConfirmDraftAnnotation).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole('checkbox', { name: 'Initial' }), { key: 'Enter' });
    expect(props.onConfirmDraftAnnotation).toHaveBeenCalledTimes(1);

    cleanup();
    const notes = renderCard({ popupTab: 'notes' });
    fireEvent.keyDown(screen.getByPlaceholderText('Type note'), { key: 'Enter' });
    expect(notes.onConfirmDraftAnnotation).not.toHaveBeenCalled();
  });

  it.each<[AnnotationPopupCardProps['popupEditorMode'], boolean, number]>([
    ['public_demo_draft', true, 1],
    ['editorial_draft', true, 1],
    ['editorial_existing', false, 1],
    ['editorial_read_only', false, 0],
  ])(
    'confirms the %s popup with Enter only where it has an OK',
    (popupEditorMode, isDraft, times) => {
      const props = renderCard({
        popupEditorMode,
        isDraftAnnotation: isDraft,
        annotationKind: popupEditorMode === 'public_demo_draft' ? 'public' : 'editorial',
        popupTab: 'details',
        hasLocalChanges: true,
      });

      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter' });
      fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Enter', repeat: true });
      expect(props.onConfirmDraftAnnotation).toHaveBeenCalledTimes(times);
    }
  );

  it('confirms with Enter from the tab panel and the drag handle, which a click focuses', () => {
    const { result } = renderHook(() => useDraggablePosition());
    const props = renderCard({ dragHandleProps: result.current.bindDrag });

    fireEvent.keyDown(screen.getByRole('tabpanel'), { key: 'Enter' });
    expect(props.onConfirmDraftAnnotation).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText(/^Move panel/), { key: 'Enter' });
    expect(props.onConfirmDraftAnnotation).toHaveBeenCalledTimes(2);
  });

  it('leaves Enter in the portalled hand menu to the menu', () => {
    const props = renderCard({
      handOptions: [
        { id: 1, name: 'Main Hand' },
        { id: 2, name: 'Second Hand' },
      ],
    });

    fireEvent.keyDown(screen.getAllByRole('combobox')[1], { key: 'Enter' });
    fireEvent.keyDown(screen.getByRole('option', { name: 'Second Hand' }), { key: 'Enter' });
    expect(props.onDraftHandIdChange).toHaveBeenCalledWith(2);
    expect(props.onConfirmDraftAnnotation).not.toHaveBeenCalled();
  });

  describe('allograph list', () => {
    const openList = (overrides: Partial<AnnotationPopupCardProps> = {}) => {
      const props = renderCard({
        allographOptions: [
          { id: 5, name: 'Caroline', character_name: 'a', components: [], positions: [] },
        ],
        handOptions: [{ id: 1, name: 'Main Hand' }],
        ...overrides,
      });
      const field = screen.getByRole('combobox');
      fireEvent.click(field);
      const search = screen.getByPlaceholderText('Search allographs...');
      fireEvent.change(search, { target: { value: 'car' } });
      return { props, field, search };
    };
    // Radix hands focus back a tick after the list is gone.
    const listClosed = async (search: HTMLElement) => {
      await waitFor(() => expect(search.isConnected).toBe(false));
      await new Promise((resolve) => setTimeout(resolve));
    };

    it('moves focus to OK as soon as a draft gets its allograph', async () => {
      const { props, search } = openList();
      const ok = screen.getByRole('button', { name: 'OK' });

      fireEvent.keyDown(search, { key: 'Enter' });
      expect(props.onDraftAllographIdChange).toHaveBeenCalledWith(5);
      expect(document.activeElement).toBe(ok);
      await listClosed(search);
      expect(document.activeElement).toBe(ok);

      // Still held down, that Enter must not press OK; a new one does.
      expect(fireEvent.keyDown(ok, { key: 'Enter', repeat: true })).toBe(false);
      expect(fireEvent.keyDown(ok, { key: 'Enter' })).toBe(true);
      expect(props.onConfirmDraftAnnotation).not.toHaveBeenCalled();
    });

    it('opens on A even when the image has the focus and would take the key', () => {
      renderCard({ allographOptions: [], handOptions: [] });
      const image = document.body.appendChild(document.createElement('div'));
      image.addEventListener('keydown', (event) => event.preventDefault());

      fireEvent.keyDown(image, { key: 'a' });
      image.remove();

      expect(screen.getByPlaceholderText('Search allographs...')).toBeTruthy();
    });

    it('returns focus to the field on Escape, without confirming', async () => {
      const { props, field, search } = openList();

      fireEvent.keyDown(search, { key: 'Escape' });
      await listClosed(search);
      expect(document.activeElement).toBe(field);
      expect(props.onDraftAllographIdChange).not.toHaveBeenCalled();
      expect(props.onConfirmDraftAnnotation).not.toHaveBeenCalled();
    });

    it('returns focus to the field after a pick on a saved annotation', async () => {
      const { props, field, search } = openList({
        isDraftAnnotation: false,
        popupEditorMode: 'standard_existing',
        hasLocalChanges: true,
      });

      fireEvent.keyDown(search, { key: 'Enter' });
      await listClosed(search);
      expect(props.onDraftAllographIdChange).toHaveBeenCalledWith(5);
      expect(document.activeElement).toBe(field);
    });
  });
});
