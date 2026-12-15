type InserterMediaCategory =
	import( '../../../store/types' ).InserterMediaCategory;

/**
 * Taken from the registration interface so the two cannot drift.
 */
export type MediaType = InserterMediaCategory[ 'mediaType' ];

/**
 * A registered media category, plus the display label the tab derives from
 * `labels.name` so the UI has one field to read.
 *
 * Core's own categories carry further capabilities — `attach`, `detach`,
 * `subscribe` — which are private and typed where they are consumed, in
 * `use-attachment-actions`.
 */
export type MediaCategory = InserterMediaCategory & { label: string };

/**
 * An `InserterMediaItem` (see the `registerInserterMediaCategory` typedef in
 * the store actions). Core sources spread the attachment record in, so `date`
 * is present for them and absent for external sources, and `title` arrives as
 * the REST `{ raw, rendered }` object rather than the plain string the
 * interface promises.
 */
export type MediaItem = {
	id?: number;
	sourceId?: number | string;
	title?: string | { raw?: string; rendered?: string };
	url: string;
	mime_type?: string;
	// The MIME type as the classic media modal names it.
	mime?: string;
	previewUrl?: string;
	alt?: string;
	caption?: string;
	date?: string;
	/**
	 * The size of the media in pixels, when the source gives it: at the top
	 * for external sources such as Openverse, and inside `media_details` for
	 * the attachment records core sources spread in.
	 */
	width?: number | null;
	height?: number | null;
	media_details?: { width?: number; height?: number };
};

/**
 * Where the tab's media comes from: the media library, the media attached to
 * the post, or any other registered category such as Openverse.
 */
export type MediaSource = {
	name: string;
	label: string;
};

export interface MediaCategoryPanelProps {
	onInsert: ( block: import( '@wordpress/blocks' ).Block ) => void;
	category: MediaCategory;
	search: string;
	onChangeSearch: ( search: string ) => void;
	/** Fewer than two offers no choice of media type. */
	mediaTypes?: { value: MediaType; label: string }[];
	mediaType: MediaType;
	onChangeMediaType?: ( mediaType: MediaType ) => void;
	/** Fewer than two offers no choice of source. */
	sources?: MediaSource[];
	/** The name of the source being browsed. */
	source?: string;
	onChangeSource?: ( source: string ) => void;
	/** Rendered at the end of the tab. */
	footer?: import( 'react' ).ReactNode;
}
