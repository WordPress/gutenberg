import type { BlockEditProps } from '@wordpress/blocks';

export interface PlaylistTrackAttributes extends Record< string, unknown > {
	blob?: string;
	uploadId?: string;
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
