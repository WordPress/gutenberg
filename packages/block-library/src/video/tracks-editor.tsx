import { __, _x, sprintf } from '@wordpress/i18n';
import {
	NavigableMenu,
	MenuItem,
	FormFileUpload,
	MenuGroup,
	ToolbarGroup,
	ToolbarButton,
	Dropdown,
	Button as WCButton,
	TextControl,
	ToggleControl,
	__experimentalGrid as Grid,
	__experimentalHStack as HStack,
	__experimentalVStack as VStack,
} from '@wordpress/components';
import { Badge, SelectControl } from '@wordpress/ui';
import {
	MediaUpload,
	MediaUploadCheck,
	store as blockEditorStore,
	useBlockEditContext,
} from '@wordpress/block-editor';
import { upload, media } from '@wordpress/icons';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	createInterpolateElement,
	useState,
	useRef,
	useEffect,
} from '@wordpress/element';
import { getFilename } from '@wordpress/url';
import type { ChangeEvent } from 'react';
import type {
	MediaTrackItem,
	SingleTrackEditorProps,
	TrackListProps,
	TracksEditorProps,
	VideoTrack,
} from './types';

const ALLOWED_TYPES = [ 'text/vtt' ];

const DEFAULT_KIND = 'subtitles';

const KIND_OPTIONS = [
	{ label: __( 'Subtitles' ), value: 'subtitles' },
	{ label: __( 'Captions' ), value: 'captions' },
	{ label: __( 'Descriptions' ), value: 'descriptions' },
	{ label: __( 'Chapters' ), value: 'chapters' },
	{ label: __( 'Metadata' ), value: 'metadata' },
];

const DEFAULT_TRACK = {
	src: '',
	label: '',
	srcLang: 'en',
	kind: DEFAULT_KIND,
	default: false,
};

function TrackList( { tracks, onEditPress }: TrackListProps ) {
	const content = tracks.map( ( track, index ) => {
		return (
			<HStack
				key={ track.id ?? track.src }
				className="block-library-video-tracks-editor__track-list-track"
			>
				<span>{ track.label }</span>
				<HStack justify="flex-end">
					{ track.default && (
						<Badge intent="none">{ __( 'Default' ) }</Badge>
					) }
					<WCButton
						__next40pxDefaultSize
						variant="tertiary"
						onClick={ () => onEditPress( index ) }
						aria-label={ sprintf(
							/* translators: %s: Label of the video text track e.g: "French subtitles". */
							_x( 'Edit %s', 'text tracks' ),
							track.label
						) }
					>
						{ __( 'Edit' ) }
					</WCButton>
				</HStack>
			</HStack>
		);
	} );

	return (
		<MenuGroup
			label={ __( 'Text tracks' ) }
			className="block-library-video-tracks-editor__track-list"
		>
			{ content }
		</MenuGroup>
	);
}

function SingleTrackEditor( {
	track,
	onChange,
	onClose,
	onRemove,
	allowSettingDefault,
}: SingleTrackEditorProps ) {
	const [ trackState, setTrackState ] = useState( {
		...DEFAULT_TRACK,
		...track,
	} );

	const { src, label, srcLang, kind, default: isDefaultTrack } = trackState;
	const fileName = src.startsWith( 'blob:' ) ? '' : getFilename( src ) || '';
	return (
		<VStack
			className="block-library-video-tracks-editor__single-track-editor"
			spacing="4"
		>
			<span className="block-library-video-tracks-editor__single-track-editor-edit-track-label">
				{ __( 'Edit track' ) }
			</span>
			<span>
				{ createInterpolateElement(
					/* translators: <Filename /> is the name of the text track file. */
					__( 'File: <Filename />' ),
					{ Filename: <b>{ fileName }</b> }
				) }
			</span>
			<Grid columns={ 2 } gap={ 4 }>
				<TextControl
					onChange={ ( newLabel ) =>
						setTrackState( ( prevTrackState ) => ( {
							...prevTrackState,
							label: newLabel,
						} ) )
					}
					label={ __( 'Label' ) }
					value={ label }
					help={ __( 'Title of track' ) }
				/>
				<TextControl
					onChange={ ( newSrcLang ) =>
						setTrackState( ( prevTrackState ) => ( {
							...prevTrackState,
							srcLang: newSrcLang,
						} ) )
					}
					label={ __( 'Source language' ) }
					value={ srcLang }
					help={ __( 'Language tag (en, fr, etc.)' ) }
				/>
			</Grid>
			<VStack spacing="4">
				<SelectControl
					className="block-library-video-tracks-editor__single-track-editor-kind-select"
					items={ KIND_OPTIONS }
					value={
						KIND_OPTIONS.find( ( item ) => item.value === kind ) ??
						null
					}
					label={ __( 'Kind' ) }
					onValueChange={ ( item ) => {
						if ( item ) {
							setTrackState( ( prevTrackState ) => ( {
								...prevTrackState,
								kind: item.value as string,
							} ) );
						}
					} }
				/>
				<ToggleControl
					label={ __( 'Set as default track' ) }
					checked={ isDefaultTrack }
					disabled={ ! allowSettingDefault }
					onChange={ ( defaultTrack ) =>
						setTrackState( ( prevTrackState ) => ( {
							...prevTrackState,
							default: defaultTrack,
						} ) )
					}
				/>
				<HStack className="block-library-video-tracks-editor__single-track-editor-buttons-container">
					<WCButton
						__next40pxDefaultSize
						isDestructive
						variant="link"
						onClick={ onRemove }
					>
						{ __( 'Remove track' ) }
					</WCButton>
					<WCButton
						__next40pxDefaultSize
						variant="primary"
						onClick={ () => {
							onChange( trackState );
							onClose();
						} }
					>
						{ __( 'Apply' ) }
					</WCButton>
				</HStack>
			</VStack>
		</VStack>
	);
}

function createTrack( { id, title, url }: MediaTrackItem ): VideoTrack {
	return { ...DEFAULT_TRACK, id, label: title || '', src: url };
}

export default function TracksEditor( {
	tracks = [],
	onChange,
}: TracksEditorProps ) {
	const { clientId } = useBlockEditContext();
	const { getBlockAttributes } = useSelect( blockEditorStore );
	const { updateBlockAttributes } = useDispatch( blockEditorStore );
	const mediaUpload = useSelect( ( select ) => {
		return (
			select( blockEditorStore ).getSettings() as {
				mediaUpload: ( options: {
					allowedTypes: string[];
					filesList: FileList | null;
					onFileChange: ( selectedTracks: MediaTrackItem[] ) => void;
				} ) => void;
			}
		 ).mediaUpload;
	}, [] );
	const [ trackBeingEdited, setTrackBeingEdited ] = useState< number | null >(
		null
	);
	const dropdownPopoverRef = useRef< HTMLDivElement >( null );

	const handleTrackSelect = ( selectedTracks: MediaTrackItem[] = [] ) => {
		if ( ! selectedTracks.length ) {
			return;
		}

		// Reuse existing tracks to preserve user-configured metadata.
		const existingTracksMap = new Map(
			tracks.map( ( track ) => [ track.id, track ] )
		);
		onChange(
			selectedTracks.map(
				( track ) =>
					existingTracksMap.get( track.id ) ?? createTrack( track )
			)
		);
	};

	function uploadFiles( event: ChangeEvent< HTMLInputElement > ) {
		const files = event.target.files;
		const received = new Set< number >();
		mediaUpload( {
			allowedTypes: ALLOWED_TYPES,
			filesList: files,
			onFileChange: ( selectedTracks ) => {
				if ( ! clientId || ! Array.isArray( selectedTracks ) ) {
					return;
				}

				// The user may have edited tracks or selected another block
				// while the files were uploading.
				const currentTracks = getBlockAttributes( clientId )?.tracks as
					VideoTrack[] | undefined;
				if ( ! currentTracks ) {
					return;
				}

				// Each update can include earlier results. Insert new tracks
				// before the next completed file to preserve the upload order,
				// without restoring tracks the user has since removed.
				const nextTracks = [ ...currentTracks ];
				let position = nextTracks.length;
				for ( const file of [ ...selectedTracks ].reverse() ) {
					if ( ! file?.id ) {
						continue;
					}
					const index = nextTracks.findIndex(
						( track ) => track.id === file.id
					);
					if ( index !== -1 ) {
						position = index;
					} else if ( ! received.has( file.id ) ) {
						nextTracks.splice( position, 0, createTrack( file ) );
					}
					received.add( file.id );
				}
				if ( nextTracks.length !== currentTracks.length ) {
					updateBlockAttributes( clientId, { tracks: nextTracks } );
				}
			},
		} );
	}

	useEffect( () => {
		dropdownPopoverRef.current?.focus();
	}, [ trackBeingEdited ] );

	if ( ! mediaUpload ) {
		return null;
	}
	return (
		<Dropdown
			contentClassName="block-library-video-tracks-editor"
			focusOnMount
			popoverProps={
				{
					ref: dropdownPopoverRef,
				} as Record< string, unknown >
			}
			renderToggle={ ( { isOpen, onToggle } ) => {
				const handleOnToggle = () => {
					if ( ! isOpen ) {
						// When the Popover opens make sure the initial view is
						// always the track list rather than the edit track UI.
						setTrackBeingEdited( null );
					}
					onToggle();
				};

				return (
					<ToolbarGroup>
						<ToolbarButton
							aria-expanded={ isOpen }
							aria-haspopup="true"
							onClick={ handleOnToggle }
						>
							{ __( 'Text tracks' ) }
						</ToolbarButton>
					</ToolbarGroup>
				);
			} }
			renderContent={ () => {
				if ( trackBeingEdited !== null ) {
					return (
						<SingleTrackEditor
							track={ tracks[ trackBeingEdited ] }
							onChange={ ( newTrack ) => {
								const newTracks = [ ...tracks ];
								newTracks[ trackBeingEdited ] = newTrack;
								onChange( newTracks );
							} }
							onClose={ () => setTrackBeingEdited( null ) }
							onRemove={ () => {
								onChange(
									tracks.filter(
										( _track, index ) =>
											index !== trackBeingEdited
									)
								);
								setTrackBeingEdited( null );
							} }
							allowSettingDefault={
								! tracks.some( ( track ) => track.default ) ||
								tracks[ trackBeingEdited ].default
							}
						/>
					);
				}

				return (
					<>
						{ tracks.length === 0 && (
							<div className="block-library-video-tracks-editor__tracks-informative-message">
								<h2 className="block-library-video-tracks-editor__tracks-informative-message-title">
									{ __( 'Text tracks' ) }
								</h2>
								<p className="block-library-video-tracks-editor__tracks-informative-message-description">
									{ __(
										'Tracks can be subtitles, captions, chapters, or descriptions. They help make your content more accessible to a wider range of users.'
									) }
								</p>
							</div>
						) }
						<NavigableMenu>
							<TrackList
								tracks={ tracks }
								onEditPress={ setTrackBeingEdited }
							/>
							<MenuGroup
								className="block-library-video-tracks-editor__add-tracks-container"
								label={ __( 'Add tracks' ) }
							>
								<MediaUploadCheck>
									<MediaUpload
										onSelect={ handleTrackSelect }
										allowedTypes={ ALLOWED_TYPES }
										value={
											tracks.map(
												( { id } ) => id
											) as number[]
										}
										multiple
										render={ ( { open } ) => (
											<MenuItem
												icon={ media }
												onClick={ open }
											>
												{ __( 'Open Media Library' ) }
											</MenuItem>
										) }
									/>
									<FormFileUpload
										onChange={ uploadFiles }
										accept=".vtt,text/vtt"
										multiple
										render={ ( { openFileDialog } ) => {
											return (
												<MenuItem
													icon={ upload }
													onClick={ openFileDialog }
												>
													{ _x( 'Upload', 'verb' ) }
												</MenuItem>
											);
										} }
									/>
								</MediaUploadCheck>
							</MenuGroup>
						</NavigableMenu>
					</>
				);
			} }
		/>
	);
}
