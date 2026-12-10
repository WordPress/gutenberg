import clsx from 'clsx';
import {
	ResizableBox,
	Spinner as WCSpinner,
	Placeholder,
} from '@wordpress/components';
import {
	BlockControls,
	BlockIcon,
	MediaPlaceholder,
	MediaReplaceFlow,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import { __ } from '@wordpress/i18n';
import { useViewportMatch } from '@wordpress/compose';
import { useDispatch } from '@wordpress/data';
import { forwardRef } from '@wordpress/element';
import type {
	ComponentProps,
	ComponentType,
	ForwardedRef,
	RefObject,
} from 'react';
import { createBlobURL, isBlobURL } from '@wordpress/blob';
import { store as noticesStore } from '@wordpress/notices';
import { media as icon } from '@wordpress/icons';
import { imageFillStyles } from './image-fill';
import { ALLOWED_MEDIA_TYPES } from './constants';
import type { MediaContainerProps, MediaTextMedia } from './types';

/**
 * Constants
 */
const noop = () => {};

const ResizableBoxContainer = forwardRef<
	HTMLElement,
	{ isSelected: boolean; isStackedOnMobile: boolean } & Record<
		string,
		unknown
	>
>( ( { isSelected, isStackedOnMobile, ...props }, ref ) => {
	const isMobile = useViewportMatch( 'small', '<' ) as boolean;
	return (
		<ResizableBox
			ref={ ref as ComponentProps< typeof ResizableBox >[ 'ref' ] }
			showHandle={
				( isSelected &&
					( ! isMobile || ! isStackedOnMobile ) ) as boolean
			}
			{ ...( props as Record< string, unknown > ) }
		/>
	);
} );

function ToolbarEditButton( {
	mediaId,
	mediaUrl,
	onSelectMedia,
	toggleUseFeaturedImage,
	useFeaturedImage,
}: {
	mediaId?: number;
	mediaUrl?: string;
	onSelectMedia: ( media?: MediaTextMedia ) => void;
	toggleUseFeaturedImage: () => void;
	useFeaturedImage: boolean;
} ) {
	return (
		<BlockControls group="other">
			<MediaReplaceFlow
				mediaId={ mediaId }
				mediaURL={ mediaUrl }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				onSelect={ onSelectMedia }
				onToggleFeaturedImage={ toggleUseFeaturedImage }
				useFeaturedImage={ useFeaturedImage }
				name={ mediaUrl ? __( 'Replace' ) : __( 'Add media' ) }
				onReset={ () => onSelectMedia( undefined ) }
			/>
		</BlockControls>
	);
}

function PlaceholderContainer( {
	className,
	dimensionsProps,
	mediaUrl,
	onSelectMedia,
	toggleUseFeaturedImage,
}: Pick<
	MediaContainerProps,
	| 'className'
	| 'dimensionsProps'
	| 'mediaUrl'
	| 'onSelectMedia'
	| 'toggleUseFeaturedImage'
> ) {
	const { createErrorNotice } = useDispatch( noticesStore );

	const onUploadError = ( message: string ) => {
		createErrorNotice( message, { type: 'snackbar' } );
	};

	const onFilesPreUpload = ( files: ArrayLike< File > ) => {
		if ( files.length === 1 ) {
			onSelectMedia( { url: createBlobURL( files[ 0 ] ) } );
		}
	};

	return (
		<MediaPlaceholder
			icon={ <BlockIcon icon={ icon } /> }
			labels={ {
				title: __( 'Media area' ),
			} }
			className={ clsx( className, dimensionsProps.className ) }
			style={ dimensionsProps.style }
			onSelect={ onSelectMedia }
			onToggleFeaturedImage={ toggleUseFeaturedImage }
			allowedTypes={ ALLOWED_MEDIA_TYPES }
			onFilesPreUpload={ onFilesPreUpload }
			onError={ onUploadError }
			disableMediaButtons={ mediaUrl as unknown as boolean }
		/>
	);
}

function MediaContainer(
	props: MediaContainerProps,
	ref: ForwardedRef< HTMLElement >
) {
	const {
		dimensionsProps,
		className,
		commitWidthChange,
		focalPoint,
		imageFill,
		isAspectRatioAware,
		isSelected,
		isStackedOnMobile,
		mediaAlt,
		mediaId,
		mediaPosition,
		mediaType,
		mediaUrl,
		mediaWidth,
		onSelectMedia,
		onWidthChange,
		enableResize,
		toggleUseFeaturedImage,
		useFeaturedImage,
		featuredImageURL,
		featuredImageAlt,
		refMedia,
	} = props;

	const isTemporaryMedia = ! mediaId && isBlobURL( mediaUrl );

	const { toggleSelection } = useDispatch( blockEditorStore );

	const toolbarEditButton = (
		<ToolbarEditButton
			onSelectMedia={ onSelectMedia }
			mediaUrl={
				useFeaturedImage && featuredImageURL
					? featuredImageURL
					: mediaUrl
			}
			mediaId={ mediaId }
			toggleUseFeaturedImage={ toggleUseFeaturedImage }
			useFeaturedImage={ useFeaturedImage }
		/>
	);

	if ( mediaUrl || featuredImageURL || useFeaturedImage ) {
		const onResizeStart = () => {
			toggleSelection( false );
		};
		const onResize = (
			_event: unknown,
			_direction: unknown,
			elt: HTMLElement
		) => {
			onWidthChange( parseInt( elt.style.width ) );
		};
		const onResizeStop = (
			_event: unknown,
			_direction: unknown,
			elt: HTMLElement
		) => {
			toggleSelection( true );
			commitWidthChange( parseInt( elt.style.width ) );
		};
		const enablePositions = {
			right: enableResize && mediaPosition === 'left',
			left: enableResize && mediaPosition === 'right',
		};

		const imageFillStyle =
			mediaType === 'image' && imageFill
				? imageFillStyles( mediaUrl || featuredImageURL, focalPoint )
				: {};

		const mediaClassName = ! imageFill
			? dimensionsProps.className
			: undefined;

		let mediaStyles = imageFill ? imageFillStyle : dimensionsProps.style;
		if ( ! imageFill && isAspectRatioAware && focalPoint ) {
			mediaStyles = {
				...dimensionsProps.style,
				...imageFillStyles( mediaUrl || featuredImageURL, focalPoint ),
			};
		}

		const mediaTypeRenderers = {
			image: () =>
				useFeaturedImage && featuredImageURL ? (
					<img
						ref={ refMedia as RefObject< HTMLImageElement > }
						src={ featuredImageURL }
						alt={ featuredImageAlt }
						className={ mediaClassName }
						style={ mediaStyles }
					/>
				) : (
					mediaUrl && (
						<img
							ref={ refMedia as RefObject< HTMLImageElement > }
							src={ mediaUrl }
							alt={ mediaAlt }
							className={ mediaClassName }
							style={ mediaStyles }
						/>
					)
				),
			video: () => (
				<video
					controls
					ref={ refMedia as RefObject< HTMLVideoElement > }
					src={ mediaUrl }
					className={ dimensionsProps.className }
					style={ dimensionsProps.style }
				/>
			),
		};

		return (
			<ResizableBoxContainer
				as="figure"
				className={ clsx(
					className,
					'editor-media-container__resizer',
					{ 'is-transient': isTemporaryMedia }
				) }
				size={ { width: mediaWidth + '%' } }
				minWidth="10%"
				maxWidth="100%"
				enable={ enablePositions }
				onResizeStart={ onResizeStart }
				onResize={ onResize }
				onResizeStop={ onResizeStop }
				axis="x"
				isSelected={ isSelected }
				isStackedOnMobile={ isStackedOnMobile }
				ref={ ref }
			>
				{ toolbarEditButton }
				{ ( mediaTypeRenderers[ mediaType! ] || noop )() }
				{ isTemporaryMedia && <WCSpinner /> }
				{ ! useFeaturedImage && <PlaceholderContainer { ...props } /> }
				{ ! featuredImageURL && useFeaturedImage && (
					<Placeholder
						className={ clsx(
							'wp-block-media-text--placeholder-image',
							dimensionsProps.className
						) }
						style={ {
							...imageFillStyle,
							...dimensionsProps.style,
						} }
						withIllustration
					/>
				) }
			</ResizableBoxContainer>
		);
	}

	return (
		<>
			{ toolbarEditButton }
			<PlaceholderContainer { ...props } />
		</>
	);
}

export default forwardRef(
	MediaContainer
) as ComponentType< MediaContainerProps >;
