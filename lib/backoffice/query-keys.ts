/**
 * Centralised React Query key factory for the backoffice.
 *
 * Usage:
 *   queryKey: backofficeKeys.manuscripts.list({ offset: 0 })
 *   queryKey: backofficeKeys.manuscripts.detail(42)
 *
 * Invalidation:
 *   queryClient.invalidateQueries({ queryKey: backofficeKeys.manuscripts.all() })
 */

export const backofficeKeys = {
  all: ['backoffice'] as const,

  // ── Symbols ────────────────────────────────────────────────
  characters: {
    all: () => [...backofficeKeys.all, 'characters'] as const,
    detail: (id: number) => [...backofficeKeys.characters.all(), 'detail', id] as const,
  },
  characterTypes: {
    all: () => [...backofficeKeys.all, 'character-types'] as const,
  },
  components: {
    all: () => [...backofficeKeys.all, 'components'] as const,
  },
  features: {
    all: () => [...backofficeKeys.all, 'features'] as const,
  },
  positions: {
    all: () => [...backofficeKeys.all, 'positions'] as const,
  },

  // ── Manuscripts ────────────────────────────────────────────
  manuscripts: {
    all: () => [...backofficeKeys.all, 'manuscripts'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.manuscripts.all(), 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.manuscripts.all(), 'detail', id] as const,
    /** ItemPart id → its HistoricalItem id (public deep links carry the part id). */
    byItemPart: (itemPartId: number) =>
      [...backofficeKeys.manuscripts.all(), 'by-item-part', itemPartId] as const,
  },
  currentItems: {
    all: () => [...backofficeKeys.all, 'currentItems'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.all, 'currentItems', 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.all, 'currentItems', 'detail', id] as const,
  },
  repositories: {
    all: () => [...backofficeKeys.all, 'repositories'] as const,
  },
  sources: {
    all: () => [...backofficeKeys.all, 'sources'] as const,
  },
  formats: {
    all: () => [...backofficeKeys.all, 'formats'] as const,
  },
  itemTypes: {
    all: () => [...backofficeKeys.all, 'item-types'] as const,
  },
  dates: {
    all: () => [...backofficeKeys.all, 'dates'] as const,
  },
  places: {
    all: () => [...backofficeKeys.all, 'places'] as const,
  },
  texts: {
    all: () => [...backofficeKeys.all, 'texts'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.texts.all(), 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.texts.all(), 'detail', id] as const,
  },

  // ── Publications ───────────────────────────────────────────
  publications: {
    all: () => [...backofficeKeys.all, 'publications'] as const,
    lists: () => [...backofficeKeys.publications.all(), 'list'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.publications.lists(), filters] as const,
    detail: (slug: string) => [...backofficeKeys.publications.all(), 'detail', slug] as const,
    options: () => [...backofficeKeys.publications.all(), 'options'] as const,
  },
  comments: {
    all: () => [...backofficeKeys.all, 'comments'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.comments.all(), 'list', filters] as const,
  },
  carousel: {
    all: () => [...backofficeKeys.all, 'carousel'] as const,
    mediaPicker: (path: string) => [...backofficeKeys.carousel.all(), 'mediaPicker', path] as const,
  },
  pages: {
    all: () => [...backofficeKeys.all, 'pages'] as const,
    list: () => [...backofficeKeys.pages.all(), 'list'] as const,
    detail: (slug: string) => [...backofficeKeys.pages.all(), 'detail', slug] as const,
    headings: () => [...backofficeKeys.pages.all(), 'headings'] as const,
  },
  partners: {
    all: () => [...backofficeKeys.all, 'partners'] as const,
  },

  // ── Scribes ────────────────────────────────────────────────
  scribes: {
    all: () => [...backofficeKeys.all, 'scribes'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.scribes.all(), 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.scribes.all(), 'detail', id] as const,
  },
  hands: {
    all: () => [...backofficeKeys.all, 'hands'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.hands.all(), 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.hands.all(), 'detail', id] as const,
  },
  scripts: {
    all: () => [...backofficeKeys.all, 'scripts'] as const,
  },

  // ── Image texts ──────────────────────────────────────────
  imageTexts: {
    all: () => [...backofficeKeys.all, 'image-texts'] as const,
    list: (filters?: Record<string, unknown>) =>
      filters === undefined
        ? ([...backofficeKeys.imageTexts.all(), 'list'] as const)
        : ([...backofficeKeys.imageTexts.all(), 'list', filters] as const),
    detail: (id: number) => [...backofficeKeys.imageTexts.all(), 'detail', id] as const,
    history: (id: number) => [...backofficeKeys.imageTexts.all(), 'detail', id, 'history'] as const,
    forImage: (itemImage?: number) =>
      itemImage === undefined
        ? ([...backofficeKeys.imageTexts.all(), 'for-image'] as const)
        : ([...backofficeKeys.imageTexts.all(), 'for-image', itemImage] as const),
  },
  textsMonitor: {
    all: () => [...backofficeKeys.all, 'texts-monitor'] as const,
    overview: () => [...backofficeKeys.textsMonitor.all(), 'overview'] as const,
  },
  uncoveredImages: {
    all: () => [...backofficeKeys.all, 'uncovered-images'] as const,
    list: (mode: string, page: number, pageSize: number) =>
      [...backofficeKeys.uncoveredImages.all(), mode, page, pageSize] as const,
  },
  pageDrafts: {
    all: () => [...backofficeKeys.all, 'page-drafts'] as const,
    active: () => [...backofficeKeys.pageDrafts.all(), 'active'] as const,
  },
  pageLetters: {
    all: () => [...backofficeKeys.all, 'page-letters'] as const,
    active: () => [...backofficeKeys.pageLetters.all(), 'active'] as const,
    page: (id: number) => [...backofficeKeys.pageLetters.all(), 'page', id] as const,
  },
  reviewQueue: {
    all: () => [...backofficeKeys.all, 'review-queue'] as const,
  },
  allographs: {
    // The labels-only list every allograph picker shares.
    summaries: () => [...backofficeKeys.all, 'allographs', 'summaries'] as const,
  },
  annotationProposals: {
    all: () => [...backofficeKeys.all, 'annotation-proposals'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.annotationProposals.all(), 'list', filters] as const,
    depth: () => [...backofficeKeys.annotationProposals.all(), 'depth'] as const,
  },
  diplomaticProposals: {
    all: () => [...backofficeKeys.all, 'diplomatic-proposals'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.diplomaticProposals.all(), 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.diplomaticProposals.all(), 'detail', id] as const,
    depth: () => [...backofficeKeys.diplomaticProposals.all(), 'depth'] as const,
  },
  mlJobs: {
    all: () => [...backofficeKeys.all, 'ml-jobs'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.mlJobs.all(), 'list', filters] as const,
    detail: (id: number) => [...backofficeKeys.mlJobs.all(), 'detail', id] as const,
    summary: () => [...backofficeKeys.mlJobs.all(), 'summary'] as const,
  },
  previewAsPublic: (textId: number) =>
    [...backofficeKeys.all, 'preview-as-public', textId] as const,
  teiRefSearch: (segment: string, query: string) =>
    [...backofficeKeys.all, 'tei-ref-search', segment, query] as const,

  // ── Item images ─────────────────────────────────────────────
  itemImages: {
    all: () => [...backofficeKeys.all, 'item-images'] as const,
    forPart: (itemPart: number | undefined) =>
      [...backofficeKeys.itemImages.all(), 'for-part', itemPart] as const,
    detail: (id: number | undefined) => [...backofficeKeys.itemImages.all(), 'detail', id] as const,
  },
  itemPartSearch: {
    all: () => [...backofficeKeys.all, 'item-part-search'] as const,
    list: (query: string) => [...backofficeKeys.itemPartSearch.all(), query] as const,
  },

  // ── Annotations ──────────────────────────────────────────
  graphs: {
    all: () => [...backofficeKeys.all, 'graphs'] as const,
    list: (filters?: Record<string, unknown>) =>
      [...backofficeKeys.all, 'graphs', 'list', filters] as const,
    trashActors: () => [...backofficeKeys.all, 'graphs', 'trash-actors'] as const,
  },

  // ── Users ────────────────────────────────────────────────────
  users: {
    all: () => [...backofficeKeys.all, 'users'] as const,
  },

  // ── Indexing ────────────────────────────────────────────────
  searchEngine: {
    stats: () => [...backofficeKeys.all, 'searchEngine', 'stats'] as const,
  },

  // ── Health ──────────────────────────────────────────────────
  apiVersion: () => [...backofficeKeys.all, 'api-version'] as const,
  qualityDashboard: () => [...backofficeKeys.all, 'quality-dashboard'] as const,
  sanityChecks: () => [...backofficeKeys.all, 'sanity-checks'] as const,
  commentEmailSetting: () => [...backofficeKeys.all, 'comment-email-setting'] as const,
  userCommentEmailSetting: (userId: number) =>
    [...backofficeKeys.commentEmailSetting(), userId] as const,
} as const;
