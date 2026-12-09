import { useCallback, useMemo, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import type { Block } from '@wordpress/blocks';
import { useMediaCategories } from './hooks';
import { getMediaSelection, getMediaSources, LIBRARY_SOURCE } from './sources';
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

const DEFAULT_MEDIA_TYPE: MediaType = 'image';

/**
 * The inserter's Media tab: one search, and below it a filter for the media
 * type and a filter for the source. The two combine into a single registered
 * category, which the panel below fetches and renders.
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

	const sources = useMemo(
		() => getMediaSources( categories ),
		[ categories ]
	);

	// What the filters last asked for. What is browsed is worked out below,
	// since a selection can stop being available: the sources are derived
	// from what the editor can insert and what has items, and a source is
	// only available for the media types it has.
	const [ sourceName, setSourceName ] = useState( LIBRARY_SOURCE );
	const [ mediaType, setMediaType ] =
		useState< MediaType >( DEFAULT_MEDIA_TYPE );
	// Kept here rather than in the panel so a term survives switching media
	// type or source: the tab has one search box, so it should hold one term.
	const [ search, setSearch ] = useState( '' );

	const { mediaTypes, sourceOptions, source, category } = useMemo(
		() => getMediaSelection( sources, mediaType, sourceName ),
		[ sources, mediaType, sourceName ]
	);

	if ( ! category || ! source ) {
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
			sources={ sourceOptions }
			source={ source.name }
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
