import type { Block, BlockEditProps } from '@wordpress/blocks';
import type { ReactNode } from 'react';
import type { Order } from './order-options';

export interface GalleryImageAttribute {
	url?: string;
	fullUrl?: string;
	link?: string;
	alt?: string;
	id?: string;
	caption?: string;
}

export interface DynamicContentArgs {
	orderBy?: string;
	order?: string;
	// Set by the `core/media-folder` source: the folder the gallery resolves.
	folderId?: number;
}

export interface DynamicContentSource {
	source?: string;
	args?: DynamicContentArgs;
}

export interface GalleryLayout {
	type?: string;
	columnCount?: number;
	minimumColumnWidth?: string;
	[ key: string ]: unknown;
}

export interface GalleryViewportStyle {
	columns?: number;
	imageCrop?: boolean;
	aspectRatio?: string;
	spacing?: {
		blockGap?: string | { top?: string; left?: string };
	};
	[ key: string ]: unknown;
}

export interface GalleryStyle {
	spacing?: {
		blockGap?: string | { top?: string; left?: string };
	};
	[ viewport: string ]: GalleryViewportStyle | unknown;
}

export interface GalleryAttributes extends Record< string, unknown > {
	images: GalleryImageAttribute[];
	ids: number[];
	dynamicContent?: DynamicContentSource;
	navigationButtonType: 'icon' | 'text' | 'both';
	shortCodeTransforms: Record< string, unknown >[];
	columns?: number;
	caption?: string;
	imageCrop: boolean;
	randomOrder: boolean;
	fixedHeight: boolean;
	linkTarget?: string;
	linkTo?: string;
	sizeSlug: string;
	allowResize: boolean;
	aspectRatio: string;
	align?: string;
	layout?: GalleryLayout;
	style?: GalleryStyle;
}

export interface GalleryMedia {
	id?: number;
	url?: string;
	source_url?: string;
	link?: string;
	alt_text?: string;
	caption?: {
		raw?: string;
	};
	date?: string;
	title?: {
		raw?: string;
		rendered?: string;
	};
	sizes?: Record< string, { url?: string } >;
	media_details?: {
		sizes?: Record< string, { source_url?: string } >;
	};
}

export interface GalleryImageBlockAttributes extends Record< string, unknown > {
	id?: number;
	url?: string;
	fullUrl?: string;
	link?: string;
	alt?: string;
	caption?: string;
	sizeSlug?: string;
	linkDestination?: string;
	linkTarget?: string;
	rel?: string;
	className?: string;
	aspectRatio?: string;
	scale?: string;
	lightbox?: {
		enabled?: boolean;
		allowEditing?: boolean;
	};
}

export interface DynamicSourceDescriptor {
	title: string;
	description: string;
	emptyMessage: string;
	// Whether the source resolves against the current post, so it can only be
	// previewed where there is one.
	requiresPost?: boolean;
	// Whether the source is registered at all, e.g. behind an experiment.
	isAvailable?: () => boolean;
	// Copy for the folder picker of the `core/media-folder` source.
	selectFolderLabel?: string;
	noFolderMessage?: string;
}

export type DynamicSourceEntry = [ string, DynamicSourceDescriptor ];

export interface DynamicGalleryState {
	dynamicContent?: DynamicContentSource;
	canUseDynamicSource: boolean;
	sourceDescriptor?: DynamicSourceDescriptor;
	hasMoreImagesThanCap: boolean;
	dynamicMediaTotal: number;
	sourceOrderby: string;
	sourceOrder: string;
	dynamicMedia: GalleryMedia[];
	dynamicImageBlocks: Block[];
	isResolvingDynamic: boolean;
	galleryContext: {
		allowResize: boolean;
		imageCrop: boolean;
		fixedHeight: boolean;
		navigationButtonType: 'icon' | 'text' | 'both';
	};
	// The sources offered in the inspector: those that can resolve here.
	availableSources: DynamicSourceEntry[];
	// The sources offered on the block placeholder, which ignores
	// `requiresPost`.
	enterableSources: DynamicSourceEntry[];
	sourceFolderId?: number;
	enableDynamicMode: ( source: string ) => void;
	convertToStatic: () => void;
	setSourceOrder: ( nextOrderby?: string, nextOrder?: string ) => void;
	setSourceFolderId: ( folderId?: number ) => void;
}

export interface AppliedSort {
	order: Order;
	clientIds: string[];
}

export type GalleryEditProps = BlockEditProps< GalleryAttributes > & {
	context?: {
		galleryId?: string;
		postId?: number;
		postType?: string;
	};
};

export interface GalleryComponentProps extends BlockEditProps< GalleryAttributes > {
	blockProps: Record< string, unknown > & { className?: string };
	__unstableLayoutClassNames?: string;
	multiGallerySelection?: boolean | number;
	children?: ReactNode;
}

export interface DetachGalleryDialogProps {
	onConfirm: () => void;
	onCancel: () => void;
}

export interface GallerySourcePanelProps {
	dynamic: DynamicGalleryState;
	hasImages: boolean;
}

export interface GalleryImagesPreviewProps {
	imageBlocks: Block[];
	layout?: GalleryLayout;
}

export type GalleryDynamicViewProps = GalleryComponentProps & {
	dynamic: DynamicGalleryState;
	innerBlocksProps: { children?: ReactNode };
};

export interface GalleryControlsProps {
	attributes: GalleryAttributes;
	setAttributes: BlockEditProps< GalleryAttributes >[ 'setAttributes' ];
	clientId: string;
	viewport?: string;
	innerBlockImages: Block< GalleryImageBlockAttributes >[];
	mediaById: Map< number, GalleryMedia >;
	dynamic: DynamicGalleryState;
	updateInnerImages: (
		getAttributes: (
			block: Block< GalleryImageBlockAttributes >,
			media?: GalleryMedia
		) => Record< string, unknown >
	) => void;
	appliedSort: AppliedSort | null;
	setAppliedSort: ( sort: AppliedSort | null ) => void;
	multiGallerySelection?: boolean | number;
}

export interface UseDynamicGalleryOptions {
	attributes: GalleryAttributes;
	setAttributes: BlockEditProps< GalleryAttributes >[ 'setAttributes' ];
	clientId: string;
	postId?: number;
	postType?: string;
}

export interface GalleryStylesProps {
	style?: GalleryStyle;
	clientId: string;
	isFlexLayout: boolean;
}

export interface GetUpdatedGalleryStyleOptions {
	style?: GalleryStyle;
	viewport: string;
	baseSettings: Record< string, unknown >;
	settings: Record< string, unknown >;
}

export interface SelectedGalleryImage {
	id?: number;
	url?: string;
	blob?: string;
	caption?: string;
	alt?: string;
	type?: string;
}
