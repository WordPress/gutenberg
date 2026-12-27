import { isBlobURL } from '@wordpress/blob';
import { useContext, useEffect, useState } from '@wordpress/element';
import {
	MediaPlaceholder,
	MediaReplaceFlow,
	MediaUploadCheck,
	BlockIcon,
	useBlockProps,
	BlockControls,
	InspectorControls,
	PlainText,
} from '@wordpress/block-editor';
import {
	TextControl,
	TextareaControl as WCTextareaControl,
	BaseControl,
	Spinner as WCSpinner,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { Link } from '@wordpress/ui';
import { useDispatch } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { __ } from '@wordpress/i18n';
import { audio as icon } from '@wordpress/icons';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { getFilename } from '@wordpress/url';
import { PlaylistContext } from '../playlist/context';
import { getTrackAttributes, getTrackImageAttributes } from '../playlist/utils';
import {
	useTemporaryURL,
	useToolsPanelDropdownMenuProps,
	useUploadMediaFromBlobURL,
	useResumeUploadFromMarker,
	useUploadId,
} from '../utils/hooks';
import { MediaControl } from '../utils/media-control';
import type { MediaTrack, MediaTrackImage } from '../playlist/types';
import type { PlaylistTrackEditProps, UploadErrorOptions } from './types';

const ALLOWED_MEDIA_TYPES = [ 'audio' ];
const TRACK_IMAGE_ALLOWED_MEDIA_TYPES = [ 'image' ];

const PlaylistTrackEdit = ( {
	attributes,
	setAttributes,
	context,
	clientId,
	isSelected,
}: PlaylistTrackEditProps ) => {
	const { id, src, album, artist, image, imageAlt, length, title } =
		attributes;
	const [ temporaryURL, setTemporaryURL ] = useTemporaryURL(
		attributes.blob
	);
	const { setUploadId, setUploadIdFromPreview, getUploadStatus } =
		useUploadId( clientId, setAttributes );
	// Temporary object URL while a track image upload is in progress. Matches
	// the Image block: never persist blob: URLs into attributes (they get
	// revoked). MediaControl receives the persisted image URL only; this flag
	// drives isUploading (spinner) during the upload.
	const [ temporaryImageURL, setTemporaryImageURL ] = useState<
		string | undefined
	>();
	const showArtists = context?.showArtists;
	const showImages = context?.showImages ?? true;
	const blockProps = useBlockProps();
	const { currentTrackClientId, setCurrentTrackClientId, removeTrack } =
		useContext( PlaylistContext );
	const { createErrorNotice } = useDispatch( noticesStore );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	/**
	 * Handle audio upload errors.
	 *
	 * @param message                      Error message to show.
	 * @param [options]
	 * @param [options.removeTrackOnError] Remove the track as well. Useful for drag/drop where a track is optimistically created before upload finishes.
	 */
	function onUploadError(
		message: string,
		{ removeTrackOnError = false }: UploadErrorOptions = {}
	) {
		createErrorNotice( message, { type: 'snackbar' } );

		if ( removeTrackOnError ) {
			removeTrack!( clientId );
			return;
		}

		// Set temporaryURL back to default state
		setTemporaryURL( undefined );
		if ( getUploadStatus() !== 'pending' ) {
			setAttributes( { blob: undefined, uploadId: undefined } );
		}
	}

	// A track whose resumed upload fails is not removed. If no track has a file
	// left, the playlist goes back to its placeholder.
	const resumePreviewURL = useResumeUploadFromMarker( {
		uploadId: attributes.uploadId,
		onChange: onSelectTrack,
		onError: onUploadError,
	} );

	// Show the recreated preview while a resumed upload is pending.
	const previewURL = temporaryURL || resumePreviewURL;
	const hasTrackSource = !! src || !! previewURL;

	useEffect( () => {
		if (
			isSelected &&
			hasTrackSource &&
			currentTrackClientId !== clientId
		) {
			setCurrentTrackClientId( clientId );
		}
	}, [
		isSelected,
		hasTrackSource,
		clientId,
		currentTrackClientId,
		setCurrentTrackClientId,
	] );

	// Handles drag/drop uploads
	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		allowedTypes: ALLOWED_MEDIA_TYPES,
		onChange: onSelectTrack,
		onError: ( message ) => {
			onUploadError( message, { removeTrackOnError: true } );
		},
		onUploadStart: setUploadId,
	} );

	function onSelectTrack( media?: MediaTrack ) {
		const mediaUrl = media?.url ?? media?.source_url;

		if ( ! media || ! mediaUrl ) {
			// The upload failed. Only clear the temporary blob URL, so a failed
			// replacement leaves the current track and its details intact.
			setAttributes( { blob: undefined, uploadId: undefined } );
			setTemporaryURL( undefined );
			return;
		}

		if ( isBlobURL( mediaUrl ) ) {
			setTemporaryURL( mediaUrl );
			setUploadIdFromPreview( mediaUrl, attributes.uploadId );
			return;
		}

		setAttributes( {
			blob: undefined,
			uploadId: undefined,
			...getTrackAttributes( media ),
		} );
		setTemporaryURL( undefined );
	}

	function onResetTrack() {
		// Everything below comes from the audio file, so it goes with it, and
		// the track returns to its placeholder.
		setAttributes( {
			blob: undefined,
			uploadId: undefined,
			id: undefined,
			src: undefined,
			album: undefined,
			artist: undefined,
			image: undefined,
			imageAlt: undefined,
			length: undefined,
			title: undefined,
		} );
		setTemporaryURL( undefined );
	}

	function onSelectTrackImage( trackImage?: MediaTrackImage ) {
		if ( ! trackImage ) {
			// Failed uploads call onSelect( undefined ). Clear only the temporary
			// preview; onReset handles intentional removal.
			setTemporaryImageURL( undefined );
			return;
		}

		const imageSrc =
			trackImage?.src ?? trackImage?.url ?? trackImage?.source_url;

		// Do not persist blob URLs; keep them in temporary state for isUploading
		// (same pattern as the Image block's temporaryURL).
		if ( imageSrc && isBlobURL( imageSrc ) ) {
			setTemporaryImageURL( imageSrc );
			return;
		}

		setTemporaryImageURL( undefined );
		setAttributes( getTrackImageAttributes( trackImage ) );
	}

	function onRemoveTrackImage() {
		setTemporaryImageURL( undefined );
		setAttributes( { image: undefined, imageAlt: undefined } );
	}

	function onResetTrackDetails() {
		setTemporaryImageURL( undefined );
		setAttributes( {
			// Title is only offered for a single selection.
			...( isSelected && { title: undefined } ),
			artist: undefined,
			album: undefined,
			image: undefined,
			imageAlt: undefined,
		} );
	}

	function onTrackImageUploadError( message: string ) {
		/*
		 * Match the Image block: long server messages stay until dismissed
		 * instead of timing out like a snackbar success notice.
		 */
		createErrorNotice( stripHTML( message ), {
			type: 'snackbar',
			explicitDismiss: true,
		} );
		setTemporaryImageURL( undefined );
	}

	/*
	 * Rendered whether or not the track has audio, so that a track in its
	 * setup state can be given audio from the toolbar and the inspector as
	 * well as from the placeholder. Only shown for a single selection.
	 */
	const mediaToolbar = isSelected && (
		<BlockControls group="other">
			<MediaReplaceFlow
				name={ src ? __( 'Replace' ) : __( 'Add audio' ) }
				onSelect={ onSelectTrack }
				accept="audio/*"
				mediaId={ id }
				mediaURL={ src }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				onError={ onUploadError }
				onReset={ onResetTrack }
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = isSelected && (
		<InspectorControls group="content">
			<ToolsPanel
				label={ __( 'Media' ) }
				resetAll={ onResetTrack }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					label={ __( 'Audio' ) }
					hasValue={ () => !! src }
					onDeselect={ onResetTrack }
					isShownByDefault
				>
					<MediaControl
						mediaId={ id }
						mediaUrl={ src }
						mediaType="audio"
						filename={ src ? getFilename( src ) : undefined }
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						onSelect={ onSelectTrack }
						onError={ onUploadError }
						onReset={ onResetTrack }
						isUploading={ !! previewURL }
						emptyLabel={ __( 'Add audio' ) }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	if ( ! hasTrackSource ) {
		return (
			<>
				{ mediaToolbar }
				{ mediaInspectorPanel }
				<div { ...blockProps }>
					<MediaPlaceholder
						icon={ <BlockIcon icon={ icon } /> }
						labels={ {
							title: __( 'Track' ),
							instructions: __(
								'Upload an audio file or pick one from your media library.'
							),
						} }
						onSelect={ onSelectTrack }
						accept="audio/*"
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						value={ attributes }
						onError={ onUploadError }
					/>
				</div>
			</>
		);
	}

	return (
		<>
			{ mediaToolbar }
			{ mediaInspectorPanel }
			<InspectorControls group="content">
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ onResetTrackDetails }
					dropdownMenuProps={ dropdownMenuProps }
				>
					{ /* Only show if this is a single selection (not multiselect) */ }
					{ isSelected && (
						<ToolsPanelItem
							label={ __( 'Title' ) }
							hasValue={ () => !! title }
							onDeselect={ () =>
								setAttributes( { title: undefined } )
							}
							isShownByDefault
						>
							<TextControl
								label={ __( 'Title' ) }
								value={ title ? stripHTML( title ) : '' }
								onChange={ ( titleValue ) => {
									setAttributes( { title: titleValue } );
								} }
							/>
						</ToolsPanelItem>
					) }
					<ToolsPanelItem
						label={ __( 'Artist' ) }
						hasValue={ () => !! artist }
						onDeselect={ () =>
							setAttributes( { artist: undefined } )
						}
						isShownByDefault
					>
						<TextControl
							label={ __( 'Artist' ) }
							value={ artist ? stripHTML( artist ) : '' }
							onChange={ ( artistValue ) => {
								setAttributes( { artist: artistValue } );
							} }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Album' ) }
						hasValue={ () => !! album }
						onDeselect={ () =>
							setAttributes( { album: undefined } )
						}
						isShownByDefault
					>
						<TextControl
							label={ __( 'Album' ) }
							value={ album ? stripHTML( album ) : '' }
							onChange={ ( albumValue ) => {
								setAttributes( { album: albumValue } );
							} }
						/>
					</ToolsPanelItem>
					<MediaUploadCheck>
						<ToolsPanelItem
							label={ __( 'Track image' ) }
							hasValue={ () => !! image }
							onDeselect={ onRemoveTrackImage }
							isShownByDefault
						>
							<BaseControl>
								<BaseControl.VisualLabel>
									{ __( 'Track image' ) }
								</BaseControl.VisualLabel>
								<MediaControl
									mediaUrl={ image }
									filename={
										image ? getFilename( image ) : undefined
									}
									allowedTypes={
										TRACK_IMAGE_ALLOWED_MEDIA_TYPES
									}
									onSelect={ onSelectTrackImage }
									onError={ onTrackImageUploadError }
									onReset={ onRemoveTrackImage }
									isUploading={ !! temporaryImageURL }
									emptyLabel={ __( 'Add image' ) }
								/>
							</BaseControl>
						</ToolsPanelItem>
					</MediaUploadCheck>
					{ !! image && (
						<ToolsPanelItem
							label={ __( 'Alternative text' ) }
							hasValue={ () => !! imageAlt }
							onDeselect={ () =>
								setAttributes( { imageAlt: undefined } )
							}
							isShownByDefault
						>
							<WCTextareaControl
								label={ __( 'Alternative text' ) }
								value={ imageAlt || '' }
								onChange={ ( value ) =>
									setAttributes( { imageAlt: value } )
								}
								help={
									<Link
										openInNewTab
										href={
											// translators: Localized tutorial, if one exists. W3C Web Accessibility Initiative link has list of existing translations.
											__(
												'https://www.w3.org/WAI/tutorials/images/decision-tree/'
											)
										}
									>
										{ __(
											'Describe the purpose of the image.'
										) }
									</Link>
								}
							/>
						</ToolsPanelItem>
					) }
				</ToolsPanel>
			</InspectorControls>
			<li { ...blockProps }>
				<button
					className="wp-block-playlist-track__button"
					onClick={ () => setCurrentTrackClientId( clientId ) }
					aria-current={
						currentTrackClientId === clientId ? 'true' : 'false'
					}
				>
					{ showImages && !! image && (
						<img
							className="wp-block-playlist-track__image"
							src={ image }
							alt={ imageAlt || '' }
						/>
					) }
					<span className="wp-block-playlist-track__content">
						<PlainText
							tagName="span"
							className="wp-block-playlist-track__title"
							value={ title }
							aria-label={ __( 'Track title' ) }
							placeholder={ __( 'Track title' ) }
							onChange={ ( value ) => {
								setAttributes( { title: value } );
							} }
							__experimentalVersion={ 2 }
						/>
						{ showArtists && (
							<PlainText
								tagName="span"
								className="wp-block-playlist-track__artist"
								value={ artist }
								aria-label={ __( 'Track artist' ) }
								placeholder={ __( 'Track artist' ) }
								onChange={ ( value ) =>
									setAttributes( { artist: value } )
								}
								__experimentalVersion={ 2 }
							/>
						) }
					</span>
					<span className="wp-block-playlist-track__length">
						{ length && (
							<span className="screen-reader-text">
								{
									/* translators: Visually hidden label for the track duration (screen reader text). */
									__( 'Duration:' )
								}
							</span>
						) }
						{ length }
						{ !! previewURL && (
							<WCSpinner className="wp-block-playlist-track__spinner" />
						) }
					</span>
					<span className="screen-reader-text">{ __( 'Play' ) }</span>
				</button>
			</li>
		</>
	);
};

export default PlaylistTrackEdit;
