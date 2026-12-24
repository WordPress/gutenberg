import type { RichTextData } from '@wordpress/rich-text';

export interface AudioAttributes extends Record< string, unknown > {
	blob?: string;
	uploadId?: string;
	src?: string;
	caption?: string | RichTextData;
	id?: number;
	autoplay?: boolean;
	loop?: boolean;
	preload?: string;
}

export interface MediaAudio {
	id?: number;
	url?: string;
	caption?: string;
}

export interface AudioPreloadItem {
	value: string | null;
	label: string;
}
