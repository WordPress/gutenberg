import clsx from 'clsx';
import { speak } from '@wordpress/a11y';
import { isBlobURL } from '@wordpress/blob';
import {
	Spinner as WCSpinner,
	Placeholder,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import {
	BlockControls,
	BlockIcon,
	InspectorControls,
	MediaPlaceholder,
	MediaReplaceFlow,
	useBlockProps,
	useBlockEditingMode,
	store as blockEditorStore,
	__experimentalUseBorderProps as useBorderProps,
	__experimentalGetDimensionsClassesAndStyles as getDimensionsClassesAndStyles,
	__experimentalGetShadowClassesAndStyles as getShadowClassesAndStyles,
} from '@wordpress/block-editor';
import type { MediaUploadFunction } from '@wordpress/block-editor';
import { useReducedMotion, useRefEffect } from '@wordpress/compose';
import { __ } from '@wordpress/i18n';
import { inertValue } from '@wordpress/react-inert-value';
import { useDispatch, useSelect } from '@wordpress/data';
import { video as icon } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import { getFilename, prependHTTPS } from '@wordpress/url';
import type { BlockEditProps } from '@wordpress/blocks';
import type { ReactNode } from 'react';
import { createUpgradedEmbedBlock } from '../embed/util';
import {
	useTemporaryURL,
	useUploadMediaFromBlobURL,
	useToolsPanelDropdownMenuProps,
} from '../utils/hooks';
import VideoCommonSettings from './edit-common-settings';
import TracksEditor from './tracks-editor';
import Tracks from './tracks';
import { Caption } from '../utils/caption';
import PosterImage from '../utils/poster-image';
import type { MediaVideo, VideoAttributes } from './types';
import { MediaControl } from '../utils/media-control';

const ALLOWED_MEDIA_TYPES = [ 'video' ];

/**
 * Whether a media selection callback received files to upload rather than
 * media.
 *
 * @param media Selected media or files.
 * @return Whether `media` is a list of files.
 */
function isFileList(
	media: MediaVideo | ArrayLike< File >
): media is ArrayLike< File > {
	return media instanceof FileList || Array.isArray( media );
}

function VideoEdit( {
	isSelected: isSingleSelected,
	attributes,
	className,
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
	const [ temporaryURL, setTemporaryURL ] = useTemporaryURL(
		attributes.blob
	);
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();
	const blockEditingMode = useBlockEditingMode();
	const hasNonContentControls = blockEditingMode === 'default';
	const prefersReducedMotion = useReducedMotion();

	const { getSettings } = useSelect( blockEditorStore );

	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		allowedTypes: ALLOWED_MEDIA_TYPES,
		generatePoster: true,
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
			// `media.poster` is set by the upload pipeline (e.g. a locally
			// generated poster); `media.image.src` comes from the media
			// library model.
			poster:
				media.poster ||
				( media.image?.src !== media.icon
					? media.image?.src
					: undefined ),
			caption: media.caption,
		} );
		setTemporaryURL( undefined );
	}

	// The block uploads files itself so it can ask for a generated poster.
	function uploadVideoFiles( files: ArrayLike< File > ) {
		const { mediaUpload } = getSettings() as {
			mediaUpload?: MediaUploadFunction;
		};
		mediaUpload?.( {
			allowedTypes: ALLOWED_MEDIA_TYPES,
			filesList: files,
			generatePoster: true,
			onFileChange: ( [ media ] ) => onSelectVideo( media as MediaVideo ),
			onError: onUploadError,
			multiple: false,
		} );
	}

	function onSelectVideoOrFiles( media: MediaVideo | ArrayLike< File > ) {
		if ( isFileList( media ) ) {
			uploadVideoFiles( media );
			return;
		}
		onSelectVideo( media );
	}

	function onReplaceVideo( media: MediaVideo | FileList ) {
		if ( isFileList( media ) ) {
			uploadVideoFiles( media );
			// `MediaReplaceFlow` only announces media it uploads itself.
			speak(
				src
					? __( 'The media file has been replaced' )
					: __( 'The media file has been added' )
			);
			return;
		}
		onSelectVideo( media );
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
	 *
	 * Keyed, so that the placeholder and the filled block share one toolbar and
	 * one panel. Without a key, React matches them by position, which differs
	 * between the two, and remounts them, losing focus when media is added or
	 * reset.
	 */
	const mediaToolbar = isSingleSelected && (
		<BlockControls key="media-toolbar" group="other">
			<MediaReplaceFlow
				mediaId={ id }
				mediaURL={ src }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				accept="video/*"
				handleUpload={ false }
				onSelect={ onReplaceVideo }
				onSelectURL={ onSelectURL }
				onError={ onUploadError }
				onReset={ onResetVideo }
				name={ src ? __( 'Replace' ) : __( 'Add video' ) }
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = isSingleSelected && (
		<InspectorControls key="media-inspector-panel" group="content">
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
						onFilesUpload={ uploadVideoFiles }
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
						handleUpload={ false }
						onSelect={ onSelectVideoOrFiles }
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
				<BlockControls>
					<TracksEditor
						tracks={ tracks }
						onChange={ ( newTracks ) => {
							setAttributes( { tracks: newTracks } );
						} }
					/>
				</BlockControls>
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
					<PosterImage
						poster={ poster }
						onChange={ ( posterImage ) =>
							setAttributes( {
								poster: posterImage?.url as string | undefined,
							} )
						}
					/>
				</ToolsPanel>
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
