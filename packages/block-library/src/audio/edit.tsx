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
	useToolsPanelDropdownMenuProps,
} from '../utils/hooks';
import { Caption } from '../utils/caption';
import type { AudioAttributes, AudioPreloadItem, MediaAudio } from './types';
import { MediaControl } from '../utils/media-control';
import CoverAspectRatioControl from './cover-aspect-ratio-control';

const ALLOWED_MEDIA_TYPES = [ 'audio' ];
const COVER_ALLOWED_MEDIA_TYPES = [ 'image' ];

/**
 * Returns the featured image of an audio file picked from the media library,
 * which WordPress also fills from album art embedded in the file.
 *
 * @param media The selected audio file.
 *
 * @return The image URL, or `undefined` when the file has none.
 */
function getCoverFromMedia( media: MediaAudio ) {
	const src = media.image?.src;
	// Without a featured image, `image` holds the file's type icon instead.
	return src && src !== media.icon ? src : undefined;
}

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
 * @param props.attributes        Block attributes: `blob`, `src`, `caption`, `id`, `autoplay`, `loop`, `preload`, `cover` and `coverAspectRatio`.
 * @param props.className         Class name generated for the block.
 * @param props.setAttributes     Callback for updating block attributes.
 * @param props.onReplace         Callback for replacing this block with other blocks.
 * @param props.isSelected        Whether the block is the only selected block.
 * @param props.insertBlocksAfter Callback for inserting blocks after this one.
 * @param props.clientId          The block's client ID.
 *
 * @return React element.
 */
function AudioEdit( {
	attributes,
	className,
	setAttributes,
	onReplace,
	isSelected: isSingleSelected,
	insertBlocksAfter,
	clientId,
}: BlockEditProps< AudioAttributes > ) {
	const { id, autoplay, cover, coverAspectRatio, loop, preload, src } =
		attributes;
	const [ temporaryURL, setTemporaryURL ] = useTemporaryURL(
		attributes.blob
	);
	const blockEditingMode = useBlockEditingMode();
	const hasNonContentControls = blockEditingMode === 'default';

	useUploadMediaFromBlobURL( {
		url: temporaryURL,
		allowedTypes: ALLOWED_MEDIA_TYPES,
		onChange: onSelectAudio,
		onError: onUploadError,
	} );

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
			setAttributes( { src: newSrc, id: undefined, blob: undefined } );
			setTemporaryURL( undefined );
		}
	}

	const { createErrorNotice } = useDispatch( noticesStore );
	function onUploadError( message: string ) {
		createErrorNotice( message, { type: 'snackbar' } );
	}

	function onSelectAudio( media?: MediaAudio ) {
		if ( ! media || ! media.url ) {
			// The upload failed. Only clear the temporary blob URL, so a failed
			// replacement leaves the current audio and its caption intact.
			setAttributes( { blob: undefined } );
			setTemporaryURL( undefined );
			return;
		}

		if ( isBlobURL( media.url ) ) {
			setTemporaryURL( media.url );
			return;
		}

		// Sets the block's attribute and updates the edit component from the
		// selected media, then switches off the editing UI.
		setAttributes( {
			blob: undefined,
			src: media.url,
			id: media.id,
			caption: media.caption,
			cover: getCoverFromMedia( media ),
		} );
		setTemporaryURL( undefined );
	}

	function onResetAudio() {
		setAttributes( {
			src: undefined,
			id: undefined,
			caption: undefined,
			blob: undefined,
			cover: undefined,
			coverAspectRatio: undefined,
		} );
		setTemporaryURL( undefined );
	}

	function onSelectCover( media?: { url?: string } ) {
		// Wait for an upload to finish rather than saving its temporary URL.
		if ( ! media?.url || isBlobURL( media.url ) ) {
			return;
		}
		setAttributes( { cover: media.url } );
	}

	function onResetCover() {
		setAttributes( { cover: undefined, coverAspectRatio: undefined } );
	}

	const classes = clsx( className, {
		'is-transient': !! temporaryURL,
		'has-cover': !! cover,
	} );

	const blockProps = useBlockProps( {
		className: classes,
	} );
	const dropdownMenuProps = useToolsPanelDropdownMenuProps();

	/*
	 * Rendered whether or not audio has been set, so that an audio block in its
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
		<InspectorControls key="media-inspector-panel" group="content">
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
						isUploading={ !! temporaryURL }
						emptyLabel={ __( 'Add audio' ) }
					/>
				</ToolsPanelItem>
				{ !! src && (
					<ToolsPanelItem
						label={ __( 'Cover image' ) }
						hasValue={ () => !! cover }
						onDeselect={ onResetCover }
						isShownByDefault
					>
						<MediaControl
							mediaUrl={ cover }
							mediaType="image"
							filename={ getFilename( cover ?? '' ) }
							allowedTypes={ COVER_ALLOWED_MEDIA_TYPES }
							onSelect={ onSelectCover }
							onSelectURL={ ( url: string ) =>
								setAttributes( { cover: url } )
							}
							onError={ onUploadError }
							onReset={ onResetCover }
							emptyLabel={ __( 'Add cover image' ) }
						/>
					</ToolsPanelItem>
				) }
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
			{ !! cover && (
				<InspectorControls
					group="dimensions"
					resetAllFilter={ ( attrs: Record< string, unknown > ) => ( {
						...attrs,
						coverAspectRatio: undefined,
					} ) }
				>
					<CoverAspectRatioControl
						clientId={ clientId }
						value={ coverAspectRatio }
						onChange={ ( value ) =>
							setAttributes( { coverAspectRatio: value } )
						}
					/>
				</InspectorControls>
			) }
			<figure { ...blockProps }>
				{ cover && (
					<img
						className="wp-block-audio__cover"
						src={ cover }
						alt=""
						style={
							coverAspectRatio
								? { aspectRatio: coverAspectRatio }
								: undefined
						}
					/>
				) }
				<audio
					// @ts-expect-error `controls` is typed boolean, but trunk passes `"controls"`.
					controls="controls"
					inert={ inertValue( ! isSingleSelected ) }
					src={ src ?? temporaryURL }
				/>
				{ !! temporaryURL && <WCSpinner /> }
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
