import type { RichTextData } from '@wordpress/rich-text';

export interface AudioAttributes extends Record< string, unknown > {
	blob?: string;
	src?: string;
	caption?: string | RichTextData;
	id?: number;
	autoplay?: boolean;
	loop?: boolean;
	preload?: string;
	cover?: string;
	coverAspectRatio?: string;
}

export interface MediaAudio {
	id?: number;
	url?: string;
	caption?: string;
	/**
	 * The file's featured image, or its type icon when it has none. Only
	 * set when the file is picked from the media library.
	 */
	image?: { src?: string };
	/** The file's type icon. */
	icon?: string;
}

export interface AudioPreloadItem {
	value: string | null;
	label: string;
}
