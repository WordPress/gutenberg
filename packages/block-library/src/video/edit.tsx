import clsx from 'clsx';
import { isBlobURL } from '@wordpress/blob';
import {
	Spinner as WCSpinner,
	Placeholder,
	ToolbarButton,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	BlockControls,
	BlockIcon,
	InspectorControls,
	MediaPlaceholder,
	MediaReplaceFlow,
	store as blockEditorStore,
	useBlockProps,
	useBlockEditingMode,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalGetDimensionsClassesAndStyles as getDimensionsClassesAndStyles,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
} from '@wordpress/block-editor';
import { useState } from '@wordpress/element';
import { useReducedMotion, useRefEffect } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { inertValue } from '@wordpress/react-inert-value';
import { useDispatch, useSelect } from '@wordpress/data';
import { image as imageIcon, video as icon } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { store as coreStore } from '@wordpress/core-data';
import { createBlock } from '@wordpress/blocks';
import { getFilename, prependHTTPS } from '@wordpress/url';
import type { BlockEditProps } from '@wordpress/blocks';
import type { FocusEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { createUpgradedEmbedBlock } from '../embed/util';
import {
	useUploadMediaFromBlobURL,
	useToolsPanelDropdownMenuProps,
} from '../utils/hooks';
import VideoCommonSettings from './edit-common-settings';
import TracksEditor from './tracks-editor';
import Tracks from './tracks';
import { Caption } from '../utils/caption';
import PosterImage from '../utils/poster-image';
import { getCarriedMotionConversionAttributes } from '../utils/motion-companion';
import { isLivePhoto as isLivePhotoAttributes } from './live-photo';
import LivePhotoStillFrame from './live-photo-still-frame';
import type { MediaVideo, VideoAttributes } from './types';
import type { ImageMedia } from '../image/types';
import { MediaControl } from '../utils/media-control';

const ALLOWED_MEDIA_TYPES = [ 'video' ];

function VideoEdit( {
	isSelected: isSingleSelected,
	attributes,
	className,
	clientId,
	setAttributes,
	insertBlocksAfter,
	onReplace,
}: BlockEditProps< VideoAttributes > ) {
	const {
		id,
		controls,
		poster,
		src,
		tracks,
		width,
		height,
		autoplay,
		loop,
		muted,
		playsInline,
	} = attributes;
	const isLivePhoto = isLivePhotoAttributes( attributes );
	// `auto` makes the ratio size the content box, so a border does not shrink
	// the picture under `box-sizing: border-box`. Until metadata loads the video
	// has no natural ratio, so `W / H` holds the height and avoids the runaway
	// height Chrome computed during the GIF-to-video swap (#78410).
	const aspectRatio =
		width && height ? `auto ${ width } / ${ height }` : undefined;
	const borderProps = useBorderProps( attributes );
	const videoStyle = {
		...( aspectRatio && { aspectRatio } ),
		...getDimensionsClassesAndStyles( attributes ).style,
		...getShadowClassesAndStyles( attributes ).style,
		...borderProps.style,
	};
	const [ temporaryURL, setTemporaryURL ] = useState< string | undefined >(
		attributes.blob
	);
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const blockEditingMode = useBlockEditingMode();
	const hasNonContentControls = blockEditingMode === 'default';
	const prefersReducedMotion = useReducedMotion();

	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		allowedTypes: ALLOWED_MEDIA_TYPES,
		onChange: onSelectVideo,
		onError: onUploadError,
	} );

	// `autoPlay` only applies when the video loads, so reload it when reduced
	// motion changes.
	const videoRef = useRefEffect< HTMLVideoElement >(
		( node ) => {
			node.load();
		},
		[ poster, prefersReducedMotion ]
	);

	/*
	 * A Live photo rests on its still frame and plays only while the pointer
	 * is over it, while it has keyboard focus, or, on a touch screen, from one
	 * tap to the next. These mirror the front-end module (view.ts).
	 */
	function playLivePhoto( player: HTMLVideoElement ) {
		// Browsers allow muted videos to be played programmatically.
		player.play().catch( () => {} );
	}

	// Reloading, rather than rewinding, brings back the poster, which may be
	// a frame picked from the middle of the motion.
	function restLivePhoto( player: HTMLVideoElement ) {
		player.pause();
		player.load();
	}

	const livePhotoProps = isLivePhoto
		? {
				onPointerEnter( event: PointerEvent< HTMLVideoElement > ) {
					if ( event.pointerType !== 'touch' ) {
						playLivePhoto( event.currentTarget );
					}
				},
				onPointerLeave( event: PointerEvent< HTMLVideoElement > ) {
					if ( event.pointerType !== 'touch' ) {
						restLivePhoto( event.currentTarget );
					}
				},
				onFocus( event: FocusEvent< HTMLVideoElement > ) {
					// A tap focuses the video too; only keyboard focus plays it.
					if ( event.currentTarget.matches( ':focus-visible' ) ) {
						playLivePhoto( event.currentTarget );
					}
				},
				onBlur( event: FocusEvent< HTMLVideoElement > ) {
					restLivePhoto( event.currentTarget );
				},
				// A mouse already plays it on hover; only a tap toggles.
				onClick( event: MouseEvent< HTMLVideoElement > ) {
					const { pointerType } =
						event.nativeEvent as globalThis.PointerEvent;
					if ( pointerType !== 'touch' ) {
						return;
					}
					if ( event.currentTarget.paused ) {
						playLivePhoto( event.currentTarget );
					} else {
						restLivePhoto( event.currentTarget );
					}
				},
			}
		: undefined;

	// TODO: Whether the video was obtained from the media library or was provided by URL, obtain the `videoWidth` and `videoHeight` of the video once its metadata has loaded and persist in the block attributes.
	function onSelectVideo( media?: MediaVideo ) {
		if ( ! media || ! media.url ) {
			// The upload failed. Only clear the temporary blob URL, so a failed
			// replacement leaves the current video, poster and caption intact.
			setAttributes( { blob: undefined } );
			setTemporaryURL( undefined );
			return;
		}

		if ( isBlobURL( media.url ) ) {
			setTemporaryURL( media.url );
			return;
		}

		// Sets the block's attribute and updates the edit component from the
		// selected media.
		setAttributes( {
			blob: undefined,
			src: media.url,
			id: media.id,
			poster:
				media.image?.src !== media.icon ? media.image?.src : undefined,
			caption: media.caption,
		} );
		setTemporaryURL( undefined );
	}

	function onResetVideo() {
		setAttributes( {
			src: undefined,
			id: undefined,
			poster: undefined,
			caption: undefined,
			blob: undefined,
		} );
		setTemporaryURL( undefined );
	}

	function onSelectURL( newSrc: string ) {
		if ( newSrc !== src ) {
			const url = prependHTTPS( newSrc );
			// Check if there's an embed block that handles this URL.
			const embedBlock = createUpgradedEmbedBlock( {
				attributes: { url },
			} );
			if ( undefined !== embedBlock && onReplace ) {
				onReplace( embedBlock );
				return;
			}
			setAttributes( {
				blob: undefined,
				src: url,
				id: undefined,
				poster: undefined,
			} );
			setTemporaryURL( undefined );
		}
	}

	const { createErrorNotice } = useDispatch( noticesStore );
	function onUploadError( message: string ) {
		createErrorNotice( message, { type: 'snackbar' } );
	}

	/*
	 * A Live photo plays a companion video of an image attachment, so this
	 * block can be turned back into the still image it was converted from.
	 * That needs the attachment record, which only resolves asynchronously —
	 * hence a dedicated control rather than a block-switcher transform, which
	 * has to decide synchronously whether it applies.
	 */
	const stillImage = useSelect(
		( select ) =>
			isLivePhoto && id && isSingleSelected
				? select( coreStore ).getEntityRecord(
						'postType',
						'attachment',
						id,
						{ context: 'view' }
					)
				: null,
		[ isLivePhoto, id, isSingleSelected ]
	) as ImageMedia | null | undefined;

	const { replaceBlocks } = useDispatch( blockEditorStore );

	function convertToStillImage() {
		if ( ! stillImage ) {
			return;
		}
		replaceBlocks(
			clientId,
			createBlock( 'core/image', {
				...getCarriedMotionConversionAttributes( attributes ),
				id,
				// Show the frame the Live photo rests on, which the author may
				// have picked from the motion.
				url: poster || stillImage.source_url,
				alt: stillImage.alt_text,
				caption: attributes.caption,
				/*
				 * Without this the Image block would convert straight back to
				 * a Live photo, since its companion video is still there.
				 */
				preserveStillImage: true,
			} )
		);
	}

	// Much of this description is duplicated from MediaPlaceholder.
	const placeholder = ( content: ReactNode ) => {
		return (
			<Placeholder
				className={ clsx(
					'block-editor-media-placeholder',
					borderProps.className
				) }
				withIllustration={ ! isSingleSelected }
				icon={ icon }
				label={ __( 'Video' ) }
				instructions={ __(
					'Drag and drop a video, upload, or choose from your library.'
				) }
				style={ borderProps.style }
			>
				{ content }
			</Placeholder>
		);
	};

	const classes = clsx( className, {
		'is-transient': !! temporaryURL,
	} );

	const blockProps = useBlockProps( {
		className: classes,
	} );

	/*
	 * Rendered whether or not a video has been set, so that a video block in its
	 * setup state can be given media from the toolbar and the inspector as well
	 * as from the placeholder.
	 */
	const mediaToolbar = isSingleSelected && (
		<BlockControls group="other">
			<MediaReplaceFlow
				mediaId={ id }
				mediaURL={ src }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				accept="video/*"
				onSelect={ onSelectVideo }
				onSelectURL={ onSelectURL }
				onError={ onUploadError }
				onReset={ onResetVideo }
				name={ src ? __( 'Replace' ) : __( 'Add video' ) }
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = isSingleSelected && (
		<InspectorControls group="content">
			<ToolsPanel
				label={ __( 'Media' ) }
				resetAll={ onResetVideo }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					label={ __( 'Video' ) }
					hasValue={ () => !! src }
					onDeselect={ onResetVideo }
					isShownByDefault
				>
					<MediaControl
						mediaId={ id }
						mediaUrl={ src }
						mediaType="video"
						filename={ getFilename( src ) }
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						onSelect={ onSelectVideo }
						onSelectURL={ onSelectURL }
						onError={ onUploadError }
						onReset={ onResetVideo }
						isUploading={ !! temporaryURL }
						emptyLabel={ __( 'Add video' ) }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	if ( ! src && ! temporaryURL ) {
		return (
			<>
				{ mediaToolbar }
				{ mediaInspectorPanel }
				<div { ...blockProps }>
					<MediaPlaceholder
						icon={ <BlockIcon icon={ icon } /> }
						onSelect={ onSelectVideo }
						onSelectURL={ onSelectURL }
						accept="video/*"
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						value={ attributes }
						onError={ onUploadError }
						placeholder={ placeholder }
					/>
				</div>
			</>
		);
	}

	return (
		<>
			{ isSingleSelected && (
				<>
					<BlockControls>
						<TracksEditor
							tracks={ tracks }
							onChange={ ( newTracks ) => {
								setAttributes( { tracks: newTracks } );
							} }
						/>
					</BlockControls>
					{ isLivePhoto && !! stillImage && (
						<BlockControls group="other">
							<ToolbarButton
								icon={ imageIcon }
								label={ __( 'Display as still image' ) }
								onClick={ convertToStillImage }
							/>
						</BlockControls>
					) }
				</>
			) }
			{ mediaToolbar }
			{ mediaInspectorPanel }
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						setAttributes( {
							autoplay: false,
							controls: true,
							loop: false,
							muted: false,
							playsInline: false,
							preload: 'metadata',
							poster: undefined,
						} );
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<VideoCommonSettings
						setAttributes={ setAttributes }
						attributes={ attributes }
					/>
					{ ! isLivePhoto && (
						<PosterImage
							poster={ poster }
							onChange={ ( posterImage ) =>
								setAttributes( {
									poster: posterImage?.url as
										string | undefined,
								} )
							}
						/>
					) }
				</ToolsPanel>
				{ /* A Live photo's poster is a frame of its own motion. */ }
				{ isLivePhoto &&
					!! id &&
					!! src &&
					!! stillImage?.source_url && (
						<LivePhotoStillFrame
							src={ src }
							poster={ poster }
							attachmentId={ id }
							stillUrl={ stillImage.source_url }
							onChange={ ( newPoster ) =>
								setAttributes( { poster: newPoster } )
							}
						/>
					) }
			</InspectorControls>
			<figure { ...blockProps }>
				<video
					controls={ controls }
					inert={ inertValue( ! isSingleSelected ) }
					poster={ poster }
					src={ src || temporaryURL }
					className={ borderProps.className }
					ref={ videoRef }
					autoPlay={ autoplay && ! prefersReducedMotion }
					loop={ loop }
					muted={ muted }
					playsInline={ playsInline }
					{ ...livePhotoProps }
					width={ width }
					height={ height }
					style={
						Object.keys( videoStyle ).length
							? videoStyle
							: undefined
					}
				>
					<Tracks tracks={ tracks } />
				</video>
				{ !! temporaryURL && <WCSpinner /> }
				<Caption
					attributes={ attributes }
					setAttributes={ setAttributes }
					isSelected={ isSingleSelected }
					insertBlocksAfter={ insertBlocksAfter }
					label={ __( 'Video caption text' ) }
					showToolbarButton={
						isSingleSelected && hasNonContentControls
					}
				/>
			</figure>
		</>
	);
}

export default VideoEdit;
