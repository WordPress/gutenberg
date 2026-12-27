import clsx from 'clsx';
import { isBlobURL } from '@wordpress/blob';
import {
	Spinner as WCSpinner,
	ToggleControl,
	__experimentalToolsPanel as ToolsPanel,
	__experimentalToolsPanelItem as ToolsPanelItem,
} from '@wordpress/components';
import { inertValue } from '@wordpress/react-inert-value';
import { SelectControl, Text } from '@wordpress/ui';
import {
	BlockControls,
	BlockIcon,
	InspectorControls,
	MediaPlaceholder,
	MediaReplaceFlow,
	useBlockProps,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { __, _x } from '@wordpress/i18n';
import { useDispatch } from '@wordpress/data';
import { audio as icon } from '@wordpress/icons';
import { store as noticesStore } from '@wordpress/notices';
import type { BlockEditProps } from '@wordpress/blocks';
import { getFilename } from '@wordpress/url';
import { createUpgradedEmbedBlock } from '../embed/util';
import {
	useTemporaryURL,
	useUploadMediaFromBlobURL,
	useResumeUploadFromMarker,
	useUploadId,
	useToolsPanelDropdownMenuProps,
} from '../utils/hooks';
import { Caption } from '../utils/caption';
import type { AudioAttributes, AudioPreloadItem, MediaAudio } from './types';
import { MediaControl } from '../utils/media-control';

const ALLOWED_MEDIA_TYPES = [ 'audio' ];

const PRELOAD_ITEMS: AudioPreloadItem[] = [
	{ value: null, label: __( 'Browser default' ) },
	{ value: 'auto', label: __( 'Auto' ) },
	{ value: 'metadata', label: __( 'Metadata' ) },
	{ value: 'none', label: _x( 'None', 'Preload value' ) },
];

/**
 * Renders the `core/audio` block on the editor.
 *
 * @param props                   React props.
 * @param props.clientId          Client ID of the block.
 * @param props.attributes        Block attributes: `blob`, `src`, `caption`, `id`, `autoplay`, `loop` and `preload`.
 * @param props.className         Class name generated for the block.
 * @param props.setAttributes     Callback for updating block attributes.
 * @param props.onReplace         Callback for replacing this block with other blocks.
 * @param props.isSelected        Whether the block is the only selected block.
 * @param props.insertBlocksAfter Callback for inserting blocks after this one.
 *
 * @return React element.
 */
function AudioEdit( {
	clientId,
	attributes,
	className,
	setAttributes,
	onReplace,
	isSelected: isSingleSelected,
	insertBlocksAfter,
}: BlockEditProps< AudioAttributes > ) {
	const { id, autoplay, loop, preload, src } = attributes;
	const [ temporaryURL, setTemporaryURL ] = useTemporaryURL(
		attributes.blob
	);
	const { setUploadId, setUploadIdFromPreview, getUploadStatus } =
		useUploadId( clientId, setAttributes );
	const blockEditingMode = useBlockEditingMode();
	const hasNonContentControls = blockEditingMode === 'default';

	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		allowedTypes: ALLOWED_MEDIA_TYPES,
		onChange: onSelectAudio,
		onError: onOwnUploadError,
		onUploadStart: setUploadId,
	} );

	const resumePreviewURL = useResumeUploadFromMarker( {
		uploadId: attributes.uploadId,
		onChange: onSelectAudio,
		onError: onOwnUploadError,
	} );

	// Show the recreated preview while a resumed upload is pending.
	const previewURL = temporaryURL || resumePreviewURL;

	function toggleAttribute( attribute: 'autoplay' | 'loop' ) {
		return ( newValue: boolean ) => {
			setAttributes( { [ attribute ]: newValue } );
		};
	}

	function onSelectURL( newSrc: string ) {
		// Set the block's src from the edit component's state, and switch off
		// the editing UI.
		if ( newSrc !== src ) {
			// Check if there's an embed block that handles this URL.
			const embedBlock = createUpgradedEmbedBlock( {
				attributes: { url: newSrc },
			} );
			if ( undefined !== embedBlock && onReplace ) {
				onReplace( embedBlock );
				return;
			}
			setAttributes( {
				src: newSrc,
				id: undefined,
				blob: undefined,
				uploadId: undefined,
			} );
			setTemporaryURL( undefined );
		}
	}

	const { createErrorNotice } = useDispatch( noticesStore );
	function onUploadError( message: string ) {
		createErrorNotice( message, { type: 'snackbar' } );
		// The error can be about another file than the one being uploaded.
		if ( getUploadStatus() === 'failed' ) {
			clearUpload();
		}
	}

	// For the upload that the block started or resumed itself.
	function onOwnUploadError( message: string ) {
		createErrorNotice( message, { type: 'snackbar' } );
		clearUpload();
	}

	function clearUpload() {
		setTemporaryURL( undefined );
		setAttributes( { blob: undefined, uploadId: undefined } );
	}

	function onSelectAudio( media?: MediaAudio ) {
		if ( ! media || ! media.url ) {
			// The upload failed. Only clear the temporary blob URL, so a failed
			// replacement leaves the current audio and its caption intact.
			setAttributes( { blob: undefined, uploadId: undefined } );
			setTemporaryURL( undefined );
			return;
		}

		if ( isBlobURL( media.url ) ) {
			setTemporaryURL( media.url );
			setUploadIdFromPreview( media.url, attributes.uploadId );
			return;
		}

		// Sets the block's attribute and updates the edit component from the
		// selected media, then switches off the editing UI.
		setAttributes( {
			blob: undefined,
			uploadId: undefined,
			src: media.url,
			id: media.id,
			caption: media.caption,
		} );
		setTemporaryURL( undefined );
	}

	function onResetAudio() {
		setAttributes( {
			src: undefined,
			id: undefined,
			caption: undefined,
			blob: undefined,
			uploadId: undefined,
		} );
		setTemporaryURL( undefined );
	}

	const classes = clsx( className, {
		'is-transient': !! previewURL,
	} );

	const blockProps = useBlockProps( {
		className: classes,
	} );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	/*
	 * Rendered whether or not audio has been set, so that an audio block in its
	 * setup state can be given media from the toolbar and the inspector as well
	 * as from the placeholder.
	 */
	const mediaToolbar = isSingleSelected && (
		<BlockControls group="other">
			<MediaReplaceFlow
				mediaId={ id }
				mediaURL={ src }
				allowedTypes={ ALLOWED_MEDIA_TYPES }
				accept="audio/*"
				onSelect={ onSelectAudio }
				onSelectURL={ onSelectURL }
				onError={ onUploadError }
				onReset={ onResetAudio }
				name={ src ? __( 'Replace' ) : __( 'Add audio' ) }
			/>
		</BlockControls>
	);

	const mediaInspectorPanel = isSingleSelected && (
		<InspectorControls group="content">
			<ToolsPanel
				label={ __( 'Media' ) }
				resetAll={ onResetAudio }
				dropdownMenuProps={ dropdownMenuProps }
			>
				<ToolsPanelItem
					label={ __( 'Audio' ) }
					hasValue={ () => !! src }
					onDeselect={ onResetAudio }
					isShownByDefault
				>
					<MediaControl
						mediaId={ id }
						mediaUrl={ src }
						mediaType="audio"
						filename={ getFilename( src ) }
						allowedTypes={ ALLOWED_MEDIA_TYPES }
						onSelect={ onSelectAudio }
						onSelectURL={ onSelectURL }
						onError={ onUploadError }
						onReset={ onResetAudio }
						isUploading={ !! previewURL }
						emptyLabel={ __( 'Add audio' ) }
					/>
				</ToolsPanelItem>
			</ToolsPanel>
		</InspectorControls>
	);

	if ( ! src && ! previewURL ) {
		return (
			<>
				{ mediaToolbar }
				{ mediaInspectorPanel }
				<div { ...blockProps }>
					<MediaPlaceholder
						icon={ <BlockIcon icon={ icon } /> }
						onSelect={ onSelectAudio }
						onSelectURL={ onSelectURL }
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
			<InspectorControls>
				<ToolsPanel
					label={ __( 'Settings' ) }
					resetAll={ () => {
						setAttributes( {
							autoplay: false,
							loop: false,
							preload: undefined,
						} );
					} }
					dropdownMenuProps={ dropdownMenuProps }
				>
					<Text className="wp-block-audio__autoplay-help-text">
						{ __(
							'Most browsers block audio until a visitor interacts with the page, so autoplay often won’t work, especially on mobile. Unexpected sound can also be disruptive for screen reader users.'
						) }
					</Text>
					<ToolsPanelItem
						label={ __( 'Autoplay' ) }
						isShownByDefault
						hasValue={ () => !! autoplay }
						onDeselect={ () =>
							setAttributes( {
								autoplay: false,
							} )
						}
					>
						<ToggleControl
							label={ __( 'Autoplay' ) }
							onChange={ toggleAttribute( 'autoplay' ) }
							checked={ !! autoplay }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Loop' ) }
						isShownByDefault
						hasValue={ () => !! loop }
						onDeselect={ () =>
							setAttributes( {
								loop: false,
							} )
						}
					>
						<ToggleControl
							label={ __( 'Loop' ) }
							onChange={ toggleAttribute( 'loop' ) }
							checked={ !! loop }
						/>
					</ToolsPanelItem>
					<ToolsPanelItem
						label={ __( 'Preload' ) }
						isShownByDefault
						hasValue={ () => !! preload }
						onDeselect={ () =>
							setAttributes( {
								preload: undefined,
							} )
						}
					>
						<SelectControl
							label={ _x(
								'Preload',
								'noun; Audio block parameter'
							) }
							items={ PRELOAD_ITEMS }
							value={
								PRELOAD_ITEMS.find(
									( item ) =>
										item.value === ( preload || null )
								) ?? PRELOAD_ITEMS[ 0 ]
							}
							// `undefined` is required for the preload attribute to be unset.
							onValueChange={ ( item ) =>
								item &&
								setAttributes( {
									preload: item.value || undefined,
								} )
							}
						/>
					</ToolsPanelItem>
				</ToolsPanel>
			</InspectorControls>
			<figure { ...blockProps }>
				<audio
					// @ts-expect-error `controls` is typed boolean, but trunk passes `"controls"`.
					controls="controls"
					inert={ inertValue( ! isSingleSelected ) }
					src={ src ?? previewURL }
				/>
				{ !! previewURL && <WCSpinner /> }
				<Caption
					attributes={ attributes }
					setAttributes={ setAttributes }
					isSelected={ isSingleSelected }
					insertBlocksAfter={ insertBlocksAfter }
					label={ __( 'Audio caption text' ) }
					showToolbarButton={
						isSingleSelected && hasNonContentControls
					}
				/>
			</figure>
		</>
	);
}

export default AudioEdit;
