import type { BlockEditProps } from '@wordpress/blocks';

export interface PlaylistTrackAttributes extends Record< string, unknown > {
	blob?: string;
	id?: number;
	src?: string;
	type: string;
	album?: string;
	artist?: string;
	image?: string;
	imageAlt?: string;
	length?: string;
	title?: string;
}

export interface PlaylistTrackContext {
	showArtists?: boolean;
	showImages?: boolean;
}

export type PlaylistTrackEditProps =
	BlockEditProps< PlaylistTrackAttributes > & {
		context: PlaylistTrackContext;
	};

export interface UploadErrorOptions {
	removeTrackOnError?: boolean;
}

export interface MediaTrackImage {
	src?: string;
	url?: string;
	source_url?: string;
	alt?: string;
	alt_text?: string;
}

export interface MediaTrack {
	id?: number;
	url?: string;
	source_url?: string;
	title?: string | { raw?: string; rendered?: string };
	artist?: string;
	album?: string;
	fileLength?: string;
	meta?: {
		artist?: string;
		album?: string;
	};
	media_details?: {
		artist?: string;
		album?: string;
		length_formatted?: string;
	};
	image?: MediaTrackImage;
}
