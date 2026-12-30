export interface ManuscriptImage {
  id: number;
  iiif_image: string;
  locus: string;
  number_of_annotations: number;
  item_part: number;
  /** The copyright notice, inherited from the repository where the image has none of its own. */
  rights?: {
    rights_statement: string;
    attribution: string;
  };
  texts: Array<{
    type: string;
    content: string;
    language?: string;
  }>;
}
