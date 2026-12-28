import clsx from 'clsx';
import { isBlobURL, createBlobURL } from '@wordpress/blob';
import { createBlock, getBlockBindingsSource } from '@wordpress/blocks';
import { Placeholder } from '@wordpress/components';
import { useDispatch, useRegistry, useSelect } from '@wordpress/data';
import {
	BlockIcon,
	useBlockProps,
	MediaPlaceholder,
	store as blockEditorStore,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
	useBlockEditingMode,
	useSettings,
	useStyleOverride,
} from '@wordpress/block-editor';
import { useEffect, useRef, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { image as icon, plugins as pluginsIcon } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { useResizeObserver } from '@wordpress/compose';
import { getProtocol, prependHTTPS } from '@wordpress/url';
import { store as uploadStore } from '@wordpress/upload-media';
import {
	getViewportMediaQueries,
	type GlobalStylesSettings,
} from '@wordpress/global-styles-engine';
import type { ReactNode } from 'react';
import {
	useTemporaryURL,
	useUploadMediaFromBlobURL,
	useResumeUploadFromMarker,
} from '../utils/hooks';
import { unlock } from '../lock-unlock';
import {
	getImageCaptionPositionStyles,
	getImageCaptionViewportCSS,
} from './caption-position';
import Image from './image';
import { getDefaultLinkDestination, isValidFileType } from './utils';
import { useMaxWidthObserver } from './use-max-width-observer';
import {
	LINK_DESTINATION_ATTACHMENT,
	LINK_DESTINATION_MEDIA,
	LINK_DESTINATION_NONE,
	ALLOWED_MEDIA_TYPES,
	DEFAULT_MEDIA_SIZE_SLUG,
} from './constants';
import type {
	ImageAttributes,
	ImageComponentProps,
	ImageEditProps,
	ImageMedia,
} from './types';

export const pickRelevantMediaFiles = (
	image: ImageMedia,
	size: string
): Partial< ImageAttributes > & { link?: string } => {
	const imageProps = Object.fromEntries(
		Object.entries( image ?? {} ).filter( ( [ key ] ) =>
			[ 'alt', 'id', 'link', 'caption' ].includes( key )
		)
	) as Partial< ImageAttributes > & { link?: string };

	imageProps.url =
		image?.sizes?.[ size ]?.url ||
		image?.media_details?.sizes?.[ size ]?.source_url ||
		image.url;
	return imageProps;
};

/**
 * Is the url for the image hosted externally. An externally hosted image has no
 * id and is not a blob url.
 *
 * @param id  The id of the image.
 * @param url The url of the image.
 *
 * @return Is the url an externally hosted url?
 */
export const isExternalImage = ( id?: number, url?: string ) =>
	url && ! id && ! isBlobURL( url );

/**
 * Checks if WP generated the specified image size. Size generation is skipped
 * when the image is smaller than the said size.
 *
 * @param image
 * @param size
 *
 * @return Whether or not it has default image size.
 */
function hasSize( image: ImageMedia, size: string ) {
	return (
		'url' in ( image?.sizes?.[ size ] ?? {} ) ||
		'source_url' in ( image?.media_details?.sizes?.[ size ] ?? {} )
	);
}

export function ImageEdit( {
	attributes,
	setAttributes,
	isSelected: isSingleSelected,
	className,
	insertBlocksAfter,
	onReplace,
	context,
	clientId,
	__unstableParentLayout: parentLayout,
}: ImageEditProps ) {
	const {
		url = '',
		id,
		width,
		height,
		sizeSlug,
		aspectRatio,
		scale,
		align,
		metadata,
	} = attributes;

	const [ temporaryURL, setTemporaryURL ] = useTemporaryURL(
		attributes.blob
	);
	const [ resizeSize, setResizeSize ] =
		useState< ImageComponentProps[ 'resizeSize' ] >( null );

	const containerRef = useRef< HTMLElement >( null );
	// Only observe the max width from the parent container when the parent layout is not flex nor grid.
	// This won't work for them because the container width changes with the image.
	// TODO: Find a way to observe the container width for flex and grid layouts.
	const layoutType = parentLayout?.type || parentLayout?.default?.type;
	const isMaxWidthContainerWidth =
		! layoutType || ( layoutType !== 'flex' && layoutType !== 'grid' );
	const [ maxWidthObserver, maxContentWidth ] = useMaxWidthObserver();

	const [ placeholderResizeListener, { width: placeholderWidth } ] =
		useResizeObserver();

	const isSmallContainer = placeholderWidth && placeholderWidth < 160;

	const { __unstableMarkNextChangeAsNotPersistent, replaceBlock } =
		useDispatch( blockEditorStore );

	useEffect( () => {
		if ( [ 'wide', 'full' ].includes( align! ) ) {
			__unstableMarkNextChangeAsNotPersistent();
			setAttributes( {
				width: undefined,
				height: undefined,
			} );
		}
	}, [ __unstableMarkNextChangeAsNotPersistent, align, setAttributes ] );

	const {
		getSettings,
		getBlockRootClientId,
		getBlockName,
		canInsertBlockType,
	} = useSelect( blockEditorStore );
	const blockEditingMode = useBlockEditingMode();

	const registry = useRegistry();
	const { createErrorNotice } = useDispatch( noticesStore );

	function setUploadIdAttribute( uploadId: string ) {
		/*
		 * The marker write must not create its own undo level; otherwise
		 * undoing a finished upload would restore the marker instead of the
		 * pristine block.
		 */
		registry
			.dispatch( blockEditorStore )
			.__unstableMarkNextChangeAsNotPersistent();
		setAttributes( { uploadId } );
	}

	function onUploadError( message: string ) {
		/*
		 * Upload errors explain what went wrong and what to do about it, which
		 * can take a couple of sentences, so they stay put until dismissed
		 * instead of timing out like a success message.
		 */
		createErrorNotice( message, {
			type: 'snackbar',
			explicitDismiss: true,
		} );
		setTemporaryURL( undefined );
		setAttributes( { blob: undefined, uploadId: undefined } );
	}

	function onFilesPreUpload( files: ArrayLike< File > ) {
		if ( files.length === 1 ) {
			setTemporaryURL( createBlobURL( files[ 0 ] ) );
		}
	}

	function onSelectImagesList( images: File[] ) {
		const win = containerRef.current?.ownerDocument.defaultView;

		if ( images.every( ( file ) => file instanceof win!.File ) ) {
			const files: File[] = images;
			const rootClientId = getBlockRootClientId( clientId );

			if ( files.some( ( file ) => ! isValidFileType( file ) ) ) {
				// Copied from the same notice in the gallery block.
				createErrorNotice(
					__(
						'If uploading to a gallery all files need to be image formats'
					),
					{ id: 'gallery-upload-invalid-file', type: 'snackbar' }
				);
			}

			const imageBlocks = files
				.filter( ( file ) => isValidFileType( file ) )
				.map( ( file ) =>
					createBlock( 'core/image', {
						blob: createBlobURL( file ),
					} )
				);

			if ( getBlockName( rootClientId ) === 'core/gallery' ) {
				replaceBlock( clientId, imageBlocks );
			} else if ( canInsertBlockType( 'core/gallery', rootClientId ) ) {
				const galleryBlock = createBlock(
					'core/gallery',
					{},
					imageBlocks
				);

				replaceBlock( clientId, galleryBlock );
			}
		}
	}

	function onSelectImage( media?: ImageMedia | File[] | ArrayLike< File > ) {
		if ( Array.isArray( media ) ) {
			onSelectImagesList( media );
			return;
		}

		const singleMedia = media as ImageMedia | undefined;

		if ( ! singleMedia || ! singleMedia.url ) {
			// The upload failed. Only clear the temporary blob URL, so a failed
			// replacement leaves the current image and its details intact.
			setAttributes( { blob: undefined, uploadId: undefined } );
			setTemporaryURL( undefined );

			return;
		}

		if ( isBlobURL( singleMedia.url ) ) {
			setTemporaryURL( singleMedia.url );

			/*
			 * A placeholder-initiated upload bypasses
			 * useUploadMediaFromBlobURL, so no durable marker was written.
			 * Adopt the queue item's marker so the upload can be reconnected
			 * to this block after a reload. Overwrites a stale marker (e.g.
			 * left behind by undoing a previous upload) so the block always
			 * points at its current upload.
			 */
			const item = unlock(
				registry.select( uploadStore )
			).getItemByPreviewUrl( singleMedia.url );
			if ( item && item.id !== attributes.uploadId ) {
				setUploadIdAttribute( item.id );
				unlock( registry.dispatch( uploadStore ) ).updateItem(
					item.id,
					{ isReconnectable: true }
				);
			}
			return;
		}

		const imageDefaultSize = getSettings().imageDefaultSize as string;

		// Try to use the previous selected image size if its available
		// otherwise try the default image size or fallback to "full"
		let newSize = DEFAULT_MEDIA_SIZE_SLUG;
		if ( sizeSlug && hasSize( singleMedia, sizeSlug ) ) {
			newSize = sizeSlug;
		} else if ( hasSize( singleMedia, imageDefaultSize ) ) {
			newSize = imageDefaultSize;
		}

		let mediaAttributes = pickRelevantMediaFiles( singleMedia, newSize );

		// Normalize newline characters in caption to <br />
		// to preserve line breaks in both editor and frontend.
		if (
			typeof mediaAttributes.caption === 'string' &&
			mediaAttributes.caption.includes( '\n' )
		) {
			mediaAttributes.caption = mediaAttributes.caption.replace(
				/\n/g,
				'<br>'
			);
		}

		// If a caption text was meanwhile written by the user,
		// make sure the text is not overwritten by empty captions.
		if ( ! mediaAttributes.caption ) {
			const { caption: omittedCaption, ...restMediaAttributes } =
				mediaAttributes;
			mediaAttributes = restMediaAttributes;
		}

		let additionalAttributes: Partial< ImageAttributes > | undefined;
		// Reset the dimension attributes if changing to a different image.
		if ( ! singleMedia.id || singleMedia.id !== id ) {
			additionalAttributes = {
				sizeSlug: newSize,
			};
		}

		const linkDestination =
			attributes.linkDestination || getDefaultLinkDestination();

		switch ( linkDestination ) {
			case LINK_DESTINATION_MEDIA:
				mediaAttributes.href = singleMedia.url;
				break;
			case LINK_DESTINATION_ATTACHMENT:
				mediaAttributes.href = singleMedia.link;
				break;
			case LINK_DESTINATION_NONE:
				mediaAttributes.href = undefined;
				break;
		}

		setAttributes( {
			blob: undefined,
			uploadId: undefined,
			...mediaAttributes,
			...additionalAttributes,
			linkDestination,
		} );
		setTemporaryURL( undefined );
	}

	function onResetImage() {
		setAttributes( {
			url: undefined,
			alt: undefined,
			id: undefined,
			title: undefined,
			caption: undefined,
			blob: undefined,
		} );
		setTemporaryURL( undefined );
	}

	function onSelectURL( newURL: string ) {
		// Handle URLs without protocol.
		const normalizedNewURL = getProtocol( newURL )
			? newURL
			: prependHTTPS( newURL );
		if ( normalizedNewURL !== url ) {
			setAttributes( {
				blob: undefined,
				uploadId: undefined,
				url: normalizedNewURL,
				id: undefined,
				sizeSlug: getSettings().imageDefaultSize as string,
			} );
			setTemporaryURL( undefined );
		}
	}

	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		allowedTypes: ALLOWED_MEDIA_TYPES,
		onChange: onSelectImage,
		onError: onUploadError,
		onUploadStart: setUploadIdAttribute,
	} );

	const resumePreviewURL = useResumeUploadFromMarker( {
		uploadId: attributes.uploadId,
		onChange: onSelectImage,
		onError: onUploadError,
	} );

	// Show the recreated preview while a resumed upload is pending.
	const previewURL = temporaryURL || resumePreviewURL;

	const isExternal = isExternalImage( id, url );
	const src = isExternal ? url : undefined;

	const isSideloading = useSelect(
		( select ) => {
			if ( ! window.__clientSideMediaProcessing || ! id ) {
				return false;
			}
			return select( uploadStore ).isUploadingById( id );
		},
		[ id ]
	);

	const mediaPreview = !! url && (
		<img
			alt={ __( 'Edit image' ) }
			title={ __( 'Edit image' ) }
			className="edit-image-preview"
			src={ url }
		/>
	);

	const borderProps = useBorderProps( attributes );
	const shadowProps = getShadowClassesAndStyles( attributes );
	const [ viewportSettings ] = useSettings( 'viewport' ) as [
		GlobalStylesSettings[ 'viewport' ],
	];
	const hasCustomBorder =
		!! borderProps.className || Object.keys( borderProps.style ).length > 0;
	const isCaptionForcedOutside =
		hasCustomBorder ||
		( typeof attributes.className === 'string' &&
			attributes.className
				.split( /\s+/ )
				.includes( 'is-style-rounded' ) );
	// Gallery items and wide or full alignments get their width from the layout.
	const canSizeCaption =
		! isCaptionForcedOutside &&
		context.imageCrop === undefined &&
		align !== 'wide' &&
		align !== 'full';
	const captionAttributes = resizeSize
		? { ...attributes, ...resizeSize }
		: attributes;
	useStyleOverride( {
		css: getImageCaptionViewportCSS(
			`figure[data-block="${ clientId }"]`,
			captionAttributes,
			getViewportMediaQueries( viewportSettings ),
			canSizeCaption
		),
	} );

	const classes = clsx( className, {
		'is-transient': !! previewURL || isSideloading,
		'is-resized': !! width || !! height,
		[ `size-${ sizeSlug }` ]: sizeSlug,
		'has-custom-border': hasCustomBorder,
	} );

	const blockProps = useBlockProps( {
		ref: containerRef,
		className: classes,
		style: getImageCaptionPositionStyles(
			captionAttributes,
			canSizeCaption
		),
	} );

	// Much of this description is duplicated from MediaPlaceholder.
	const { lockUrlControls = false, lockUrlControlsMessage } = useSelect(
		( select ) => {
			if ( ! isSingleSelected ) {
				return {};
			}

			const blockBindingsSource = getBlockBindingsSource(
				metadata?.bindings?.url?.source!
			);

			return {
				lockUrlControls:
					!! metadata?.bindings?.url &&
					! blockBindingsSource?.canUserEditValue?.( {
						select,
						context,
						args: metadata?.bindings?.url?.args,
					} ),
				lockUrlControlsMessage: blockBindingsSource?.label
					? sprintf(
							/* translators: %s: Label of the bindings source. */
							__( 'Connected to %s' ),
							blockBindingsSource.label
						)
					: __( 'Connected to dynamic data' ),
			};
		},
		[ context, isSingleSelected, metadata?.bindings?.url ]
	);
	// `height: 'auto'` is not a pinned dimension (it lets the height follow the
	// aspect ratio, e.g. for an image pasted with both width and height). Treat
	// it as absent so the placeholder box keeps its aspect ratio and pinned
	// width instead of collapsing to a 100%×100% fill.
	const pinnedHeight = height === 'auto' ? undefined : height;
	const placeholder = ( content: ReactNode ) => {
		return (
			<Placeholder
				className={ clsx( 'block-editor-media-placeholder', {
					[ borderProps.className! ]:
						!! borderProps.className && ! isSingleSelected,
				} ) }
				icon={
					( ! isSmallContainer &&
						( lockUrlControls ? pluginsIcon : icon ) ) as
						typeof icon | undefined
				}
				withIllustration={
					( ! isSingleSelected || isSmallContainer ) as boolean
				}
				label={ ( ! isSmallContainer && __( 'Image' ) ) as string }
				instructions={
					( ! lockUrlControls &&
						! isSmallContainer &&
						__(
							'Drag and drop an image, upload, or choose from your library.'
						) ) as string
				}
				style={ {
					aspectRatio:
						! ( width && pinnedHeight ) && aspectRatio
							? aspectRatio
							: undefined,
					width: pinnedHeight && aspectRatio ? '100%' : width,
					height: width && aspectRatio ? '100%' : pinnedHeight,
					objectFit: scale,
					...borderProps.style,
					...shadowProps.style,
				} }
			>
				{ lockUrlControls &&
					! isSmallContainer &&
					lockUrlControlsMessage }

				{ ! lockUrlControls && ! isSmallContainer && content }
				{ placeholderResizeListener }
			</Placeholder>
		);
	};

	return (
		<>
			<figure { ...blockProps }>
				<Image
					temporaryURL={ previewURL }
					isSideloading={ isSideloading }
					isCaptionForcedOutside={ isCaptionForcedOutside }
					attributes={ attributes }
					setAttributes={ setAttributes }
					isSingleSelected={ isSingleSelected }
					insertBlocksAfter={ insertBlocksAfter }
					onReplace={ onReplace }
					onSelectImage={ onSelectImage }
					onSelectURL={ onSelectURL }
					onUploadError={ onUploadError }
					onResetImage={ onResetImage }
					context={ context }
					clientId={ clientId }
					blockEditingMode={ blockEditingMode }
					parentLayoutType={ layoutType }
					maxContentWidth={ maxContentWidth }
					resizeSize={ resizeSize }
					setResizeSize={ setResizeSize }
				/>
				<MediaPlaceholder
					icon={ <BlockIcon icon={ icon } /> }
					onSelect={ onSelectImage }
					onSelectURL={ onSelectURL }
					onFilesPreUpload={ onFilesPreUpload }
					onError={ onUploadError }
					placeholder={ placeholder }
					allowedTypes={ ALLOWED_MEDIA_TYPES }
					handleUpload={ ( files: ArrayLike< File > ) =>
						files.length === 1
					}
					value={ { id, src } }
					mediaPreview={ mediaPreview }
					disableMediaButtons={
						( previewURL || url ) as unknown as boolean
					}
				/>
			</figure>
			{
				// The listener cannot be placed as the first element as it will break the in-between inserter.
				// See https://github.com/WordPress/gutenberg/blob/71134165868298fc15e22896d0c28b41b3755ff7/packages/block-editor/src/components/block-list/use-in-between-inserter.js#L120
				isSingleSelected && isMaxWidthContainerWidth && maxWidthObserver
			}
		</>
	);
}

export default ImageEdit;
