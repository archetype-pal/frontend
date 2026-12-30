import type { MsDescAreaId } from '@/lib/msdesc-vocab';

// ── Pagination ──────────────────────────────────────────────────────────

export interface PaginatedResponse<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

// ── Common ──────────────────────────────────────────────────────────────

export interface BackofficeDate {
  id: number;
  date: string;
  min_weight: number;
  max_weight: number;
}

export interface BackofficePlace {
  id: number;
  name: string;
}

// ── Symbols ─────────────────────────────────────────────────────────────

export interface Feature {
  id: number;
  name: string;
}

export interface Component {
  id: number;
  name: string;
  features: number[];
}

export interface Position {
  id: number;
  name: string;
}

export interface CharacterListItem {
  id: number;
  name: string;
  type: string | null;
  allograph_count: number;
}

/** Nested feature within an allograph component (read shape). */
export interface AllographComponentFeatureNested {
  id: number;
  name: string;
  set_by_default: boolean;
}

/** Nested component within an allograph (read shape). */
export interface AllographComponentNested {
  id: number;
  component_id: number;
  component_name: string;
  features: AllographComponentFeatureNested[];
}

/** Nested allograph within a character detail (read shape). */
export interface AllographNested {
  id: number;
  name: string;
  components: AllographComponentNested[];
}

export interface CharacterDetail {
  id: number;
  name: string;
  type: string | null;
  allographs: AllographNested[];
}

/** Payload for the update-structure endpoint. */
export interface CharacterStructurePayload {
  name?: string;
  type?: string | null;
  allographs: {
    id?: number;
    name: string;
    components?: {
      id?: number;
      component_id: number;
      features?: { id: number; set_by_default: boolean }[];
    }[];
  }[];
}

// ── Manuscripts ─────────────────────────────────────────────────────────

export interface Repository {
  id: number;
  name: string;
  label: string;
  place: number | null;
  place_display: string | null;
  url: string | null;
  type: string | null;
  rights_statement: string;
  attribution: string;
  /** Staff-only. */
  rights_notes: string;
  current_item_count?: number;
}

export interface BibliographicSource {
  id: number;
  name: string;
  label: string;
}

export interface ItemFormat {
  id: number;
  name: string;
}

export interface CatalogueNumber {
  id: number;
  historical_item: number;
  number: string;
  catalogue: number;
  catalogue_label: string;
  url: string | null;
}

export interface HistoricalItemOrigin {
  id: number;
  historical_item: number;
  place: number;
  place_display: string;
  evidence: string;
  dubitable: boolean;
}

export interface HistoricalItemDescription {
  id: number;
  historical_item: number;
  source: number;
  source_label: string;
  content: string;
}

/** One TEI msDesc area fragment; unique per (item_part, area). */
export interface MsDescArea {
  id: number;
  item_part: number;
  area: MsDescAreaId;
  content: string;
  is_published: boolean;
}

export interface ItemPartImage {
  id: number;
  image: string | null;
  image_path: string | null;
  locus: string;
  /** Its place among the part's images; those without one follow, by locus. */
  sequence?: number | null;
  tags: string[];
  /** The image's own copyright notice; empty inherits the repository's. */
  rights_statement: string;
  attribution: string;
  text_count: number;
}

export interface ItemPartNested {
  id: number;
  custom_label: string;
  current_item: number | null;
  current_item_display: string | null;
  current_item_locus: string;
  display_label: string;
  repository: number | null;
  repository_name: string | null;
  shelfmark: string | null;
  images: ItemPartImage[];
  /** TEI msDesc areas (0–4 rows; unpublished included — management payload). */
  msdesc_areas: MsDescArea[];
  texts?: TextItemPart[];
}

export interface BackofficeText {
  id: number;
  name: string;
  date: number | null;
  date_display: string | null;
  probable_dates?: number[];
  dating_notes?: string;
  item_part_count: number;
}

export interface TextItemPart {
  id: number;
  item_part: number;
  text: number;
  text_name: string;
  text_date: number | null;
  text_date_display: string | null;
  text_probable_dates?: number[];
  text_dating_notes?: string;
  copy_date: number | null;
  copy_date_display: string | null;
  locus: string;
}

export interface CurrentItemOption {
  id: number;
  description: string;
  repository: number;
  repository_name: string;
  shelfmark: string;
  part_count: number;
}

export interface HistoricalItemListItem {
  id: number;
  type: string;
  /** The type as shown ("Papal letter"); absent before backend#334. */
  type_display?: string;
  format: number | null;
  format_display: string | null;
  language: string | null;
  hair_type: string | null;
  date: number | null;
  date_display: string | null;
  catalogue_numbers_display: string;
  part_count: number;
  location_display: string | null;
  repository_label: string | null;
  shelfmark: string | null;
  image_count: number;
}

export interface HistoricalItemDetail {
  id: number;
  type: string;
  format: number | null;
  format_display: string | null;
  language: string | null;
  hair_type: string | null;
  date: number | null;
  date_display: string | null;
  probable_dates: number[];
  probable_text_date: string;
  dating_notes: string;
  catalogue_numbers: CatalogueNumber[];
  descriptions: HistoricalItemDescription[];
  origins: HistoricalItemOrigin[];
  item_parts: ItemPartNested[];
}

// ── Scribes ─────────────────────────────────────────────────────────────

export interface AdminScribeListItem {
  id: number;
  name: string;
  period: number | null;
  period_display: string | null;
  probable_dates: number[];
  dating_notes: string;
  scriptorium: number | null;
  scriptorium_display: string | null;
  hand_count: number;
}

export interface AdminHandListItem {
  id: number;
  name: string;
  scribe: number;
  scribe_name: string;
  item_part: number;
  item_part_display: string;
  script: number | null;
  script_name: string | null;
  display_order: number;
  date: number | null;
  date_display: string | null;
  probable_dates: number[];
  dating_notes: string;
  internal_note: string;
  place: number | null;
  place_display: string | null;
  descriptions: HandDescription[];
  item_part_images: number[];
}

export interface HandDescription {
  id: number;
  hand: number;
  source: number | null;
  source_label: string | null;
  content: string;
}

export interface Script {
  id: number;
  name: string;
}

// ── Publications ────────────────────────────────────────────────────────

export interface PublicationListItem {
  id: number;
  title: string;
  slug: string;
  status: 'Draft' | 'Published';
  is_blog_post: boolean;
  is_news: boolean;
  is_featured: boolean;
  author: number;
  author_name: string | null;
  published_at: string | null;
  created_at: string;
  comment_count: number;
}

export interface PublicationDetail extends PublicationListItem {
  content: string;
  preview: string;
  keywords: string;
  allow_comments: boolean;
  similar_posts: number[];
  updated_at: string;
}

export interface CommentItem {
  id: number;
  post: number;
  post_title: string;
  post_slug: string;
  parent_author_name: string | null;
  parent_content: string | null;
  content: string;
  author_name: string;
  author_email: string;
  author_website: string | null;
  is_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface CarouselItem {
  id: number;
  title: string;
  url: string;
  image: string;
  ordering: number;
}

export interface PartnerItem {
  id: number;
  name: string;
  url: string;
  logo: string;
  ordering: number;
}

// ── Users ──────────────────────────────────────────────────────────────

export interface UserListItem {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
  date_joined: string;
  last_login: string | null;
}

export type UserDetail = UserListItem;

export interface UserCreatePayload {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  password: string;
  is_staff: boolean;
  is_superuser: boolean;
  is_active: boolean;
}

export interface UserUpdatePayload {
  username?: string;
  email?: string;
  first_name?: string;
  last_name?: string;
  password?: string;
  is_staff?: boolean;
  is_superuser?: boolean;
  is_active?: boolean;
}

// ── Annotations ─────────────────────────────────────────────────────────

export interface GraphComponentNested {
  id: number;
  graph: number;
  component: number;
  component_name: string;
  features: number[];
}

export interface GraphItem {
  id: number;
  item_image: number;
  image_display: string;
  historical_item: number;
  item_part?: number;
  annotation: Record<string, unknown>;
  annotation_type: string | null;
  // Null for editorial and TEXT-typed graphs: the backend's
  // graph_editorial_or_required_allograph_hand constraint only requires these
  // for image graphs.
  allograph: number | null;
  allograph_name: string | null;
  hand: number | null;
  hand_name: string | null;
  positions: number[];
  graphcomponent_set: GraphComponentNested[];
  created: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
}
