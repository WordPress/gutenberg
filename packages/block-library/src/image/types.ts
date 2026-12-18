import type { __experimentalUseBorderProps as useBorderProps } from '@wordpress/block-editor';
import type { BlockEditProps } from '@wordpress/blocks';
import type { RichTextData } from '@wordpress/rich-text';
import type { CSSProperties, ReactNode } from 'react';
import type { ImageCaptionPosition } from '../utils/image-caption-position';

export interface WindowWithWp {
	wp?: {
		media?: {
			view?: {
				settings?: {
					defaultProps?: {
						link?: string;
					};
				};
			};
		};
	};
}

export interface ImageMediaDetails {
	media_details?: {
		sizes?: Record< string, { source_url?: string } >;
	};
}

export interface ImageFocalPoint {
	x: number;
	y: number;
}

export interface ImageLightbox {
	enabled?: boolean;
}

export interface ImageMetadata {
	name?: string;
	bindings?: Record<
		string,
		{ source?: string; args?: Record< string, unknown > }
	>;
	[ key: string ]: unknown;
}

export interface ImageAttributes extends Record< string, unknown > {
	blob?: string;
	url?: string;
	alt: string;
	caption?: string | RichTextData;
	captionPosition?: ImageCaptionPosition;
	lightbox?: ImageLightbox;
	title?: string;
	href?: string;
	rel?: string;
	linkClass?: string;
	id?: number;
	width?: string | number;
	height?: string | number;
	aspectRatio?: string;
	scale?: CSSProperties[ 'objectFit' ];
	focalPoint?: ImageFocalPoint;
	sizeSlug?: string;
	linkDestination?: string;
	linkTarget?: string;
	isDecorative: boolean;
	align?: string;
	anchor?: string;
	className?: string;
	style?: Parameters< typeof useBorderProps >[ 0 ][ 'style' ];
	metadata?: ImageMetadata;
}

export interface ImageMedia {
	id?: number;
	url?: string;
	alt?: string;
	alt_text?: string;
	title?: string | { raw?: string; rendered?: string };
	caption?: string | { raw?: string; rendered?: string };
	media_type?: string;
	mime_type?: string;
	source_url?: string;
	link?: string;
	sizes?: Record< string, { url?: string; source_url?: string } >;
	media_details?: {
		width?: number;
		height?: number;
		animated_video?: string;
		animated_video_poster?: string;
		sizes?: Record<
			string,
			{
				source_url?: string;
				width?: number;
				height?: number;
				file?: string;
			}
		>;
	};
	slug?: string;
}

export interface ImageBlockContext {
	allowResize?: boolean;
	imageCrop?: boolean;
	fixedHeight?: boolean;
	navigationButtonType?: string;
	postId?: number;
	postType?: string;
	queryId?: number;
	galleryId?: string;
}

export interface AnimatedGifVideoCompanion {
	src: string;
	poster?: string;
	width?: number;
	height?: number;
}

export type MaxWidthObserverResult = [ ReactNode, number | null ];

export type ImageDeprecatedAttributes = Partial< ImageAttributes >;

export interface ImageV8Attributes extends ImageDeprecatedAttributes {
	behaviors?: {
		lightbox?: {
			enabled?: boolean;
		};
	};
}

export type ImageEditProps = BlockEditProps< ImageAttributes > & {
	context: ImageBlockContext;
	__unstableParentLayout?: {
		type?: string;
		default?: {
			type?: string;
		};
	};
};

export interface ImagePixelSize {
	width?: number;
	height?: number;
}

export interface ImageLoadedNaturalSize {
	loadedNaturalWidth?: number;
	loadedNaturalHeight?: number;
}

export interface ImageHrefProps {
	url?: string;
	linkDestination?: string;
	linkTarget?: string;
	rel?: string;
	linkClass?: string;
}

export type MediaSideloadFromUrl = ( options: {
	url: string;
	onSuccess: ( img: ImageMedia ) => void;
	onError: ( message: string ) => void;
} ) => void;

export interface ImageDimensionsChange {
	width?: string;
	height?: string;
	scale?: string;
	aspectRatio?: string;
}

export interface FeaturedImageControlProps {
	canEdit: boolean;
	selectedClientIds: string[];
}

export type OpenMediaEditorModal = ( options: {
	id: number;
	onUpdate: ( updated: MediaEditorUpdatedMedia ) => void;
	onUndo: () => void;
	onClose?: () => void;
} ) => void;

export interface UseOpenImageMediaEditorModalOptions {
	attributes: Partial< ImageAttributes >;
	setAttributes: BlockEditProps< ImageAttributes >[ 'setAttributes' ];
	onClose?: () => void;
	onUrlChange?: ( url?: string ) => void;
}

export interface MediaEditorUpdatedMedia {
	id?: number;
	url?: string;
}

export interface MediaEditorUndoState {
	undoAttributes: Partial< ImageAttributes > & Record< string, unknown >;
	isUndone: boolean;
}

export interface ImageSyncAttributes {
	id?: number;
	url?: string;
	alt?: string;
	caption?: string | RichTextData;
	sizeSlug?: string;
	linkDestination?: string;
	href?: string;
	[ key: string ]: unknown;
}

export interface ImageWrapperProps {
	href?: string;
	children?: ReactNode;
}

export interface ContentOnlyControlsProps {
	attributes: ImageAttributes;
	setAttributes: BlockEditProps< ImageAttributes >[ 'setAttributes' ];
	lockAltControls: boolean;
	lockAltControlsMessage?: string;
	lockTitleControls: boolean;
	lockTitleControlsMessage?: string;
}

export interface ImageComponentProps {
	temporaryURL?: string;
	isSideloading: boolean;
	isCaptionForcedOutside: boolean;
	attributes: ImageAttributes;
	setAttributes: BlockEditProps< ImageAttributes >[ 'setAttributes' ];
	isSingleSelected: boolean;
	insertBlocksAfter?: BlockEditProps< ImageAttributes >[ 'insertBlocksAfter' ];
	onReplace?: BlockEditProps< ImageAttributes >[ 'onReplace' ];
	onSelectImage: ( media?: ImageMedia | File[] | ArrayLike< File > ) => void;
	onSelectURL: ( newURL: string ) => void;
	onUploadError: ( message: string ) => void;
	onResetImage: () => void;
	context: ImageBlockContext & Record< string, unknown >;
	clientId: string;
	blockEditingMode?: string | null;
	parentLayoutType?: string;
	maxContentWidth?: number | null;
	resizeSize: Required< ImagePixelSize > | null;
	setResizeSize: ( size: Required< ImagePixelSize > | null ) => void;
}

export interface ImageSizeOption {
	name: string;
	slug: string;
}

export interface LightboxSetting {
	enabled?: boolean;
	allowEditing?: boolean;
}

export interface LightboxTouchDragState {
	isDragging: boolean;
	direction: 'horizontal' | 'vertical' | null;
	slideEls: HTMLElement[];
	animations: Animation[];
	settle: ( () => void ) | null;
}

export interface LightboxImageMetadata {
	galleryId?: string;
	order?: number;
	navigationButtonType?: string;
	customAriaLabel?: string;
	uploadedSrc?: string;
	lightboxSrcset?: string;
	figureStyles?: string;
	imgStyles?: string;
	caption?: string;
	imageRef?: Pick<
		HTMLImageElement,
		| 'getBoundingClientRect'
		| 'currentSrc'
		| 'naturalWidth'
		| 'naturalHeight'
		| 'complete'
		| 'offsetWidth'
		| 'offsetHeight'
	> | null;
	buttonRef?: Pick< HTMLElement, 'focus' > | null;
	currentSrc?: string;
	scaleAttr?: string;
	targetWidth?: string;
	targetHeight?: string;
	buttonTop?: number;
	buttonRight?: number;
}

export interface LightboxImageContext {
	imageId: string;
}

export interface LightboxGalleryContext {
	galleryId?: string;
}

export interface LightboxConfig {
	defaultAriaLabel?: string;
	closeButtonText?: string;
	prevButtonText?: string;
	nextButtonText?: string;
}

export interface LightboxStore {
	state: {
		metadata: Record< string, LightboxImageMetadata >;
		selectedImageId: string | null;
		selectedGalleryId: string | null;
		preloadTimers: Map< string, ReturnType< typeof setTimeout > >;
		preloadedImageIds: Set< string >;
		loadedEnlargedSrcs: Record< string, boolean >;
		overlayEnabled: boolean;
		overlayStyles: string;
		scrollTopReset: number;
		scrollLeftReset: number;
		readonly galleryImages: ( string | null )[];
		readonly selectedImageIndex: number;
		readonly selectedImage: LightboxImageMetadata | undefined;
		readonly hasNavigationIcon: boolean;
		readonly hasNavigationText: boolean;
		readonly thisImage: LightboxImageMetadata | undefined;
		readonly hasNavigation: boolean;
		readonly hasNextImage: boolean;
		readonly hasPreviousImage: boolean;
		readonly overlayOpened: boolean;
		readonly roleAttribute: string | null;
		readonly ariaModal: string | null;
		readonly ariaLabel: string | undefined;
		readonly closeButtonAriaLabel: string | undefined;
		readonly prevButtonAriaLabel: string | undefined;
		readonly nextButtonAriaLabel: string | undefined;
		readonly enlargedSrc: string;
		readonly enlargedSrcset: string;
		readonly isEnlargedImageLoading: boolean;
		readonly figureStyles: string | false;
		readonly imgStyles: string | false;
		readonly isContentHidden: boolean;
		readonly isContentVisible: boolean;
	};
	actions: {
		showLightbox: () => void;
		hideLightbox: () => void;
		showPreviousImage: ( event: Event ) => void;
		showNextImage: ( event: Event ) => void;
		handleEnlargedImageLoad: () => void;
		handleKeydown: ( event: KeyboardEvent ) => void;
		handleTouchMove: ( event: TouchEvent ) => void;
		handleTouchStart: ( event: TouchEvent ) => void;
		handleTouchCancel: () => void;
		handleTouchEnd: ( event: TouchEvent ) => void;
		handleCaptionWheel: ( event: WheelEvent ) => void;
		handleScroll: () => void;
		preloadImage: () => void;
		preloadImageWithDelay: () => void;
		cancelPreload: () => void;
	};
	callbacks: {
		setOverlayStyles: () => void;
		setButtonStyles: () => void;
		setOverlayFocus: () => void;
		setInertElements: () => void;
		initTriggerButton: () => void;
		setCaption: () => void;
	};
}
