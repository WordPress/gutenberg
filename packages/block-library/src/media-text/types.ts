import type { BlockEditProps } from '@wordpress/blocks';
import type { RefObject } from 'react';

export interface FocalPoint {
	x: number;
	y: number;
}

export interface MediaTextAttributes extends Record< string, unknown > {
	align: string;
	mediaAlt: string;
	mediaPosition: string;
	mediaId?: number;
	mediaUrl?: string;
	mediaLink?: string;
	linkDestination?: string;
	linkTarget?: string;
	href?: string;
	rel?: string;
	linkClass?: string;
	mediaType?: 'image' | 'video';
	mediaWidth: number;
	mediaSizeSlug?: string;
	isStackedOnMobile: boolean;
	verticalAlignment?:
		'top' | 'center' | 'bottom' | 'stretch' | 'space-between';
	className?: string;
	imageFill?: boolean;
	focalPoint?: FocalPoint;
	useFeaturedImage: boolean;
	allowedBlocks?: string[];
	metadata?: {
		bindings?: Record<
			string,
			{ source?: string; args?: Record< string, unknown > }
		>;
	};
	anchor?: string;
	backgroundColor?: string;
	gradient?: string;
	textColor?: string;
	style?: {
		color?: {
			background?: string;
			gradient?: string;
			text?: string;
		};
		[ key: string ]: unknown;
	};
}

export interface MediaTextMedia {
	id?: number;
	url?: string;
	alt?: string;
	alt_text?: string;
	type?: 'image' | 'video';
	media_type?: string;
	link?: string;
	source_url?: string;
	slug?: string;
	sizes?: {
		large?: {
			url?: string;
		};
	};
	media_details?: {
		sizes?: Record< string, { source_url?: string; file?: string } >;
	};
}

export interface MediaTextDeprecatedAttributes extends MediaTextAttributes {
	customBackgroundColor?: string;
}

export type MediaTextEditProps = BlockEditProps< MediaTextAttributes > & {
	context: {
		postId?: number;
		postType?: string;
		'pattern/overrides'?: Record< string, unknown >;
	};
};

export interface MediaTextResolutionToolProps {
	image?: MediaTextMedia | null;
	value?: string;
	onChange: ( nextSizeSlug: string ) => void;
}

export interface MediaContainerProps {
	className?: string;
	commitWidthChange: ( width: number ) => void;
	focalPoint?: FocalPoint;
	imageFill?: boolean;
	isSelected: boolean;
	isStackedOnMobile: boolean;
	mediaAlt: string;
	mediaId?: number;
	mediaPosition: string;
	mediaType?: 'image' | 'video';
	mediaUrl?: string;
	mediaWidth: number;
	onSelectMedia: ( media?: MediaTextMedia ) => void;
	onWidthChange: ( width: number ) => void;
	enableResize: boolean;
	toggleUseFeaturedImage?: () => void;
	useFeaturedImage: boolean;
	lockUrlControls?: boolean;
	lockUrlControlsMessage?: string;
	featuredImageURL?: string;
	featuredImageAlt?: string;
	refMedia: RefObject< ( HTMLImageElement & HTMLVideoElement ) | null >;
}
