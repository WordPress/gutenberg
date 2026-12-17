import type { ReactNode } from 'react';
import { useCallback, useMemo } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { Block } from '@wordpress/blocks';
import { useMediaCategories } from './hooks';
import { getBlockAndPreviewFromMedia } from './utils';
import { MediaCategoryPanel } from './media-panel';
import MediaLibraryButton from './media-library-button';
import SourceMenu from './source-menu';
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
// shown as tabs rather than as separate sources. Everything else a category
// can be — the post's attached images, Openverse, anything registered through
// the public API — is a source of its own. So a source is not a category: this
// set collapses into the one "Media library" source.
// TODO: `InserterMediaCategory` has no notion of grouping, so this matches by
// name. A `group` property on the registration API would do this properly.
const LIBRARY_CATEGORIES = [ 'images', 'videos', 'audio', 'files' ];

const LIBRARY_SOURCE = 'media-library';
const DEFAULT_MEDIA_TYPE: MediaType = 'image';

/**
 * What the Media tab is browsing: a source and, in the media library, a media
 * type. Whatever is missing is the default one.
 */
export interface MediaSelection {
	sourceName?: string;
	mediaType?: MediaType;
}

/**
 * The media the inserter offers: a source menu, and a tab per media type when
 * browsing the library. The selection resolves to a single registered
 * category, which the panel below fetches and renders.
 *
 * It is the Media tab, and the media among the results of the inserter's
 * search. The selection is the caller's, so that it is the same in both.
 */
function MediaTab( {
	rootClientId,
	search = '',
	title,
	selection,
	onChangeSelection,
	onInsert,
}: {
	rootClientId?: string | null;
	/**
	 * The term to search the source for. Without one, all of it is listed.
	 */
	search?: string;
	/**
	 * Rendered above the media, when there are any sources to show.
	 */
	title?: ReactNode;
	selection: MediaSelection;
	onChangeSelection: ( selection: MediaSelection ) => void;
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
					.map( ( { name, label } ) => ( { name, label } ) ),
			],
		};
	}, [ categories ] );

	const { sourceName = LIBRARY_SOURCE, mediaType = DEFAULT_MEDIA_TYPE } =
		selection;

	// The source list is derived from what the editor can insert and what has
	// items, so a selection can stop being available.
	const activeSource =
		sources.find( ( source ) => source.name === sourceName ) ??
		sources[ 0 ];
	const isLibrary = activeSource?.name === LIBRARY_SOURCE;

	const mediaTypes = isLibrary
		? libraryCategories.map( ( category ) => ( {
				value: category.mediaType,
				label: category.label,
			} ) )
		: [];

	const category = isLibrary
		? ( libraryCategories.find(
				( candidate ) => candidate.mediaType === mediaType
			) ?? libraryCategories[ 0 ] )
		: categories.find(
				( candidate ) => candidate.name === activeSource?.name
			);

	if ( ! category ) {
		// Before the categories resolve there is nothing to show yet, which
		// isn't the same as having nothing to show. A search has other results
		// to show instead.
		return hasResolved && ! search ? <InserterNoResults /> : null;
	}

	const panel = (
		<MediaCategoryPanel
			category={ category }
			onInsert={ onInsert }
			search={ search }
			mediaTypes={ mediaTypes }
			mediaType={ category.mediaType }
			onChangeMediaType={ ( nextMediaType ) =>
				onChangeSelection( { ...selection, mediaType: nextMediaType } )
			}
			sourceLabel={ activeSource.label }
			sourceMenu={
				sources.length > 1 ? (
					<SourceMenu
						sources={ sources }
						value={ activeSource.name }
						onChange={ ( nextSourceName ) =>
							onChangeSelection( {
								...selection,
								sourceName: nextSourceName,
							} )
						}
					/>
				) : undefined
			}
			footer={
				! search && (
					<MediaLibraryButton
						label={ __( 'Open Media Library' ) }
						onSelect={ onSelectMedia }
						allowedTypes={ ALLOWED_MEDIA_TYPES }
					/>
				)
			}
		/>
	);

	return (
		<>
			{ title }
			{ panel }
		</>
	);
}

export default MediaTab;
