import type { BlockEditProps } from '@wordpress/blocks';
import type { CSSProperties, ReactNode, RefObject } from 'react';

export type CoverContentPosition =
	| 'top left'
	| 'top center'
	| 'top right'
	| 'center left'
	| 'center'
	| 'center center'
	| 'center right'
	| 'bottom left'
	| 'bottom center'
	| 'bottom right';

export type CoverTagName =
	'div' | 'header' | 'main' | 'section' | 'article' | 'aside' | 'footer';

export interface FocalPoint {
	x: number;
	y: number;
}

export interface CoverStyle {
	dimensions?: {
		minHeight?: string;
		aspectRatio?: string;
	};
	color?: {
		background?: string;
		gradient?: string;
		duotone?: string[];
		text?: string;
	};
	[ key: string ]: unknown;
}

export interface CoverAttributes extends Record< string, unknown > {
	url?: string;
	useFeaturedImage: boolean;
	id?: number;
	alt: string;
	hasParallax: boolean;
	isRepeated: boolean;
	dimRatio: number;
	overlayColor?: string;
	customOverlayColor?: string;
	isUserOverlayColor?: boolean;
	backgroundType: string;
	focalPoint?: FocalPoint;
	gradient?: string;
	customGradient?: string;
	contentPosition?: CoverContentPosition;
	isDark: boolean;
	templateLock?: 'all' | 'insert' | 'contentOnly' | false;
	tagName: CoverTagName;
	sizeSlug?: string;
	poster?: string;
	allowedVideoProviders?: string[];
	allowedBlocks?: string[];
	style?: CoverStyle;
	align?: string;
	anchor?: string;
	title?: string;
}

export interface CoverMedia {
	id?: number;
	url?: string;
	src?: string;
	alt?: string;
	type?: string;
	media_type?: string;
	slug?: string;
	source_url?: string;
	sizes?: Record< string, { url?: string; source_url?: string } >;
	media_details?: {
		sizes?: Record< string, { source_url?: string; file?: string } >;
	};
}

export interface OverlayColor {
	color?: string;
	class?: string;
	name?: string;
	slug?: string;
}

export interface CurrentCoverSettings {
	isVideoBackground: boolean;
	isImageBackground: boolean;
	mediaElement: RefObject< HTMLElement | null >;
	hasInnerBlocks: boolean;
	url?: string;
	isImgElement: boolean;
	overlayColor: OverlayColor;
}

export type CoverEditProps = BlockEditProps< CoverAttributes > & {
	overlayColor: OverlayColor;
	setOverlayColor: ( color?: string ) => void;
	toggleSelection: ( isSelectionEnabled: boolean ) => void;
	context: {
		postId?: number;
		postType?: string;
	};
};

export interface CoverBlockControlsProps {
	attributes: CoverAttributes;
	setAttributes: BlockEditProps< CoverAttributes >[ 'setAttributes' ];
	onSelectMedia: ( media: CoverMedia ) => void;
	onSelectURL: ( url: string ) => void;
	currentSettings: CurrentCoverSettings;
	toggleUseFeaturedImage: () => void;
	onClearMedia: () => void;
	/** Leave undefined to hide the "Embed video from URL" item. */
	onOpenEmbedUrlInput?: () => void;
	onEditMedia: () => void;
	editMediaButtonRef: RefObject< HTMLButtonElement | null >;
	showEditMediaButton: boolean;
	isEditMediaDisabled: boolean;
	blockEditingMode?: string | null;
	/** Whether the cover fills a grid cell with a fixed size. */
	isInFixedGridCell?: boolean;
}

export interface CoverInspectorControlsProps {
	attributes: CoverAttributes;
	setAttributes: BlockEditProps< CoverAttributes >[ 'setAttributes' ];
	clientId: string;
	setOverlayColor: ( color?: string ) => void;
	coverRef: RefObject< HTMLElement | null >;
	currentSettings: CurrentCoverSettings;
	onSelectMedia: ( media: CoverMedia ) => void;
	onUploadError: ( message: string ) => void;
	toggleUseFeaturedImage: () => void;
	updateDimRatio: ( dimRatio?: number ) => void;
	onClearMedia: () => void;
	onSelectURL: ( url: string ) => void;
	/** Leave undefined to hide the "Embed video from URL" item. */
	onOpenEmbedUrlInput?: () => void;
	featuredImage?: CoverMedia | null;
	isSelected: boolean;
}

export interface CoverDeprecatedAttributes extends CoverAttributes {
	minHeight?: number;
	minHeightUnit?: string;
	contentAlign?: string;
}

export interface CoverPlaceholderProps {
	disableMediaButtons?: boolean;
	children?: ReactNode;
	onSelectMedia: ( media: CoverMedia ) => void;
	onSelectURL?: ( url: string ) => void;
	onError: ( message: string ) => void;
	style?: CSSProperties;
	toggleUseFeaturedImage: () => void;
}

export interface EmbedVideoUrlInputProps {
	onSubmit: ( url: string ) => void;
	onClose: () => void;
	initialUrl?: string;
	allowedVideoProviders: string[];
}

export interface ResizableCoverPopoverProps {
	className?: string;
	clientId?: string;
	height?: number | null;
	minHeight?: string;
	onResize: ( height?: number ) => void;
	onResizeStart: ( height?: number ) => void;
	onResizeStop: ( height?: number ) => void;
	showHandle: boolean;
	size: { height: number | string; width: string };
	width?: number | null;
}
