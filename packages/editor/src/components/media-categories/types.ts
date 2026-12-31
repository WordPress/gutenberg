export type InserterMediaRequest = Record< string, unknown >;

export interface InserterMediaItem {
	id?: number;
	sourceId?: string;
	title?: string;
	url?: string;
	previewUrl?: string;
	alt?: string;
	caption?: string;
	[ key: string ]: unknown;
}

export interface MediaItemInput {
	id?: number;
	type?: string;
	media_type?: string;
	mime_type?: string;
}

export interface InserterMediaCategory {
	name: string;
	labels: {
		name: string;
		search_items?: string;
	};
	mediaType?: string;
	fetch?: ( query?: InserterMediaRequest ) => Promise<
		| InserterMediaItem[]
		| {
				mediaItems: InserterMediaItem[];
				totalItems?: number | null;
				totalPages?: number | null;
		  }
	>;
	subscribe?: (
		onChange: () => void,
		query?: InserterMediaRequest
	) => () => void;
	attach?: (
		mediaItems: MediaItemInput | MediaItemInput[]
	) => Promise< number >;
	detach?: ( mediaItem: { id: number } ) => Promise< void >;
	invalidate?: ( query?: InserterMediaRequest ) => void;
	getReportUrl?: ( item: { sourceId?: string | number } ) => string;
	isExternalResource?: boolean;
	[ key: string ]: unknown;
}

export interface OpenverseMediaItem {
	id: string;
	title?: string;
	foreign_landing_url: string;
	creator?: string;
	creator_url?: string;
	license: string;
	license_version?: string;
	license_url?: string;
	thumbnail?: string;
	url: string;
}

export interface CoreMediaAttachmentRecord {
	id: number;
	alt_text?: string;
	source_url?: string;
	media_details?: {
		sizes?: {
			medium?: {
				source_url?: string;
			};
		};
	};
	caption?: {
		raw?: string;
	};
	url?: string;
	[ key: string ]: unknown;
}

export interface CoreMediaCategoryConfig {
	name: string;
	labels: {
		name: string;
		search_items?: string;
	};
	mediaType?: string;
	postTypeLabel?: string | null;
	emptyMessage?: string;
	attach?: (
		mediaItems: MediaItemInput | MediaItemInput[]
	) => Promise< number >;
	detach?: ( mediaItem: { id: number } ) => Promise< void >;
	invalidate?: ( query?: InserterMediaRequest ) => void;
	getQuery: (
		query: InserterMediaRequest
	) => InserterMediaRequest & Record< string, unknown >;
}
