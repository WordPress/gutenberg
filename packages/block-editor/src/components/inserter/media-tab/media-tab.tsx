import { useCallback, useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { Block } from '@wordpress/blocks';
import { useMediaCategories } from './hooks';
import { getBlockAndPreviewFromMedia } from './utils';
import { MediaCategoryPanel } from './media-panel';
import MediaLibraryButton from './media-library-button';
import InserterNoResults from '../no-results';
import type { MediaCategory, MediaType } from './types';

const ALLOWED_MEDIA_TYPES = [
	'image',
	'video',
	'audio',
	'application',
	'text',
];
// The types with a block of their own. Anything else is inserted as a file.
const BLOCK_MEDIA_TYPES = [ 'image', 'video', 'audio' ];

// The categories that together make up the media library: one per media type,
// chosen in the settings menu rather than as separate sources. Everything
// else a category can be — the post's attached images, Openverse, anything a
// plugin registers with `registerInserterMediaCategory` — is a source of its
// own, listed under "Source" in the same menu, in the order it was registered
// and however many there are. So a source is not a category: this
// set collapses into the one "Media library" source.
// TODO: `InserterMediaCategory` has no notion of grouping, so this matches by
// name. A `group` property on the registration API would do this properly.
const LIBRARY_CATEGORIES = [ 'images', 'videos', 'audio', 'files' ];

const LIBRARY_SOURCE = 'media-library';
const DEFAULT_MEDIA_TYPE: MediaType = 'image';

/**
 * The inserter's Media tab: one search and a settings menu beside it, which
 * sets the media type when browsing the library, and the source. The
 * selection resolves to a single registered category, which the panel below
 * fetches and renders.
 */
function MediaTab( {
	rootClientId,
	onInsert,
}: {
	rootClientId?: string | null;
	/**
	 * Called with the block to insert.
	 */
	onInsert: ( block: Block ) => void;
} ) {
	const { categories: mediaCategories, hasResolved } =
		useMediaCategories( rootClientId );

	// `MediaLibraryButton` hands the selection over untyped, since what the
	// modal returns depends on which picker the `editor.MediaUpload` filter
	// installed.
	const onSelectMedia = useCallback(
		( media: unknown ) => {
			const item = media as {
				url?: string;
				mime_type?: string;
				type?: string;
			};
			if ( ! item?.url ) {
				return;
			}
			// When the experimental DataViews media modal is enabled,
			// we need to extract the media type from mime_type (e.g., 'image/jpeg' -> 'image')
			const isDataViewsModal = (
				window as Window & {
					__experimentalDataViewsMediaModal?: boolean;
				}
			 ).__experimentalDataViewsMediaModal;
			const type =
				isDataViewsModal && item.mime_type
					? item.mime_type.split( '/' )[ 0 ]
					: item.type;
			if ( ! type ) {
				return;
			}
			const mediaType = (
				BLOCK_MEDIA_TYPES.includes( type ) ? type : 'file'
			) as MediaType;
			const [ block ] = getBlockAndPreviewFromMedia(
				{ ...item, url: item.url },
				mediaType
			);
			onInsert( block );
		},
		[ onInsert ]
	);

	const categories: MediaCategory[] = useMemo(
		() =>
			mediaCategories.map( ( mediaCategory ) => ( {
				...mediaCategory,
				label: mediaCategory.labels.name,
			} ) ),
		[ mediaCategories ]
	);

	const { libraryCategories, sources } = useMemo( () => {
		const library = categories.filter( ( category ) =>
			LIBRARY_CATEGORIES.includes( category.name )
		);
		return {
			libraryCategories: library,
			sources: [
				...( library.length
					? [ { name: LIBRARY_SOURCE, label: __( 'Media library' ) } ]
					: [] ),
				...categories
					.filter(
						( category ) =>
							! LIBRARY_CATEGORIES.includes( category.name )
					)
					.map( ( { name, label, mediaType } ) => ( {
						name,
						label,
						mediaType,
					} ) ),
			],
		};
	}, [ categories ] );

	const [ sourceName, setSourceName ] = useState( LIBRARY_SOURCE );
	const [ mediaType, setMediaType ] =
		useState< MediaType >( DEFAULT_MEDIA_TYPE );
	// Kept here rather than in the panel so a term survives switching tab or
	// source: the tab has one search box, so it should hold one term.
	const [ search, setSearch ] = useState( '' );

	// The source list is derived from what the editor can insert and what has
	// items, so a selection can stop being available.
	const activeSource =
		sources.find( ( source ) => source.name === sourceName ) ??
		sources[ 0 ];
	const isLibrary = activeSource?.name === LIBRARY_SOURCE;

	// The types stay listed for every source and can only be chosen for the
	// media library, so the menu reads the same whatever the source. Any
	// other source holds a single type, the one of its category.
	const mediaTypes = useMemo(
		() =>
			libraryCategories.map( ( category ) => ( {
				value: category.mediaType,
				label: category.label,
				disabled: ! isLibrary,
			} ) ),
		[ isLibrary, libraryCategories ]
	);

	const category = isLibrary
		? ( libraryCategories.find(
				( candidate ) => candidate.mediaType === mediaType
			) ?? libraryCategories[ 0 ] )
		: categories.find(
				( candidate ) => candidate.name === activeSource?.name
			);

	// While browsing the media library, where the type is a choice, a source
	// that only holds another type stays listed and can't be chosen: with
	// "Audio" selected, a source of images is disabled. Choosing its type
	// brings it back, so a source whose type the library doesn't offer is
	// never disabled, or there would be no way to reach it.
	const selectedMediaType = category?.mediaType;
	const menuSources = useMemo( () => {
		const libraryMediaTypes = libraryCategories.map(
			( candidate ) => candidate.mediaType
		);
		return sources.map( ( source ) => ( {
			...source,
			disabled:
				isLibrary &&
				'mediaType' in source &&
				source.mediaType !== selectedMediaType &&
				libraryMediaTypes.includes( source.mediaType ),
		} ) );
	}, [ sources, libraryCategories, isLibrary, selectedMediaType ] );

	if ( ! category ) {
		// Before the categories resolve there is nothing to show yet, which
		// isn't the same as having nothing to show.
		return hasResolved ? <InserterNoResults /> : null;
	}

	return (
		<MediaCategoryPanel
			category={ category }
			onInsert={ onInsert }
			search={ search }
			onChangeSearch={ setSearch }
			mediaTypes={ mediaTypes }
			mediaType={ category.mediaType }
			onChangeMediaType={ setMediaType }
			sources={ menuSources }
			source={ activeSource.name }
			onChangeSource={ setSourceName }
			footer={
				<MediaLibraryButton
					label={ __( 'Open Media Library' ) }
					onSelect={ onSelectMedia }
					allowedTypes={ ALLOWED_MEDIA_TYPES }
				/>
			}
		/>
	);
}

export default MediaTab;
