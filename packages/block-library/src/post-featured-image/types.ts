import type { BlockStyle } from '@wordpress/block-editor';

export interface PostFeaturedImageAttributes {
	isLink?: boolean;
	aspectRatio?: string;
	width?: string;
	height?: string;
	scale?: string;
	sizeSlug?: string;
	rel: string;
	linkTarget?: string;
	overlayColor?: string;
	customOverlayColor?: string;
	dimRatio?: number;
	gradient?: string;
	customGradient?: string;
	useFirstImageFromPost?: boolean;
	style?: BlockStyle;
	borderColor?: string;
	className?: string;
	[ key: string ]: unknown;
}

export interface PostFeaturedImageContext {
	postId?: number;
	postType?: string;
	queryId?: number;
	/** Whether the post is shown read-only, e.g. in a template for it. */
	postIsReadOnly?: boolean;
}

export interface AttachmentMedia {
	source_url?: string;
	alt_text?: string;
	media_details?: {
		sizes?: Record< string, { source_url?: string } >;
	};
}

export interface OverlayColorValue {
	color?: string;
	class?: string;
	name?: string;
	slug?: string;
}
