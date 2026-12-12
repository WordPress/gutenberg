import clsx from 'clsx';
import { __ } from '@wordpress/i18n';
import { Spinner as WCSpinner } from '@wordpress/components';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { usePrevious } from '@wordpress/compose';
import MediaGrid from './media-grid';
import { useMediaResults } from './hooks';
import { useMediaInsert } from './use-media-insert';
import { useAttachmentActions } from './use-attachment-actions';
import MediaLibraryButton from './media-library-button';
import InsertExternalImageModal from './insert-external-image-modal';
import { getBlockAndPreviewFromMedia, getItemId } from './utils';
import InserterNoResults from '../no-results';
import useListEnd from '../hooks/use-list-end';
import type { MediaCategoryPanelProps, MediaItem } from './types';

// How many items the list starts with, and how many more it takes each time
// its end comes close: there are no pages, the list goes on as it is scrolled.
const ITEMS_PER_BATCH = 20;

// The attach flow is image-only, so the picker is constrained to images.
const ATTACH_ALLOWED_TYPES = [ 'image' ];

// The media-type and source props pass through to the grid: they belong to
// the tab, but render inside its `DataViews`.
export function MediaCategoryPanel( {
	onInsert,
	category,
	search,
	onChangeSearch,
	mediaTypes,
	mediaType,
	onChangeMediaType,
	sources,
	source,
	onChangeSource,
	footer,
}: MediaCategoryPanelProps ) {
	const panelRef = useRef< HTMLDivElement >( null );
	// The list is endless: it starts with its first items and takes the
	// next page as its end is scrolled close. This is the last page asked
	// for.
	const [ page, setPage ] = useState( 1 );
	// Start again from the first items whenever the source category or the
	// search term changes. Adjusting state during render (rather than in an
	// effect) keeps the query on page 1 for the very next fetch, avoiding a
	// wasted request for a later page.
	const previousCategory = usePrevious( category.name );
	const previousSearch = usePrevious( search );
	if (
		( previousCategory !== category.name || previousSearch !== search ) &&
		page !== 1
	) {
		setPage( 1 );
	}
	const query = useMemo(
		() => ( {
			per_page: ITEMS_PER_BATCH,
			page,
			search,
		} ),
		[ page, search ]
	);
	const { actions, attach, handleAttach, refreshKey } = useAttachmentActions(
		{ category, query }
	);
	const {
		mediaList,
		isLoading,
		isLoadingMore,
		isSwitchingSource,
		totalItems,
		totalPages,
	} = useMediaResults( category, query, refreshKey );
	// If the list shrinks below the pages asked for (e.g. detaching the
	// images of its last page), step back into range.
	if ( typeof totalPages === 'number' && page > ( totalPages || 1 ) ) {
		setPage( totalPages || 1 );
	}
	// A source that reports no totals has a single batch of items.
	const hasMoreItems = typeof totalPages === 'number' && page < totalPages;
	// The end of the list can be reported again before the next page is asked
	// for, and the list takes one page at a time.
	const isAskingForMoreRef = useRef( false );
	useEffect( () => {
		if ( ! isLoading ) {
			isAskingForMoreRef.current = false;
		}
	}, [ isLoading ] );
	const loadMoreItems = useCallback( () => {
		if ( ! isAskingForMoreRef.current ) {
			isAskingForMoreRef.current = true;
			setPage( ( current ) => current + 1 );
		}
	}, [] );
	useListEnd(
		panelRef,
		hasMoreItems && ! isLoading && ! isSwitchingSource,
		loadMoreItems,
		mediaList.length
	);
	// Inserting lives here alongside attach and detach, so every operation on
	// the panel's media — and every notice one raises — comes from one place.
	const {
		insert,
		insertingId,
		pendingExternalBlock,
		confirmExternalInsert,
		cancelExternalInsert,
	} = useMediaInsert( onInsert );
	const handleClickItem = useCallback(
		( item: MediaItem ) => {
			const [ block ] = getBlockAndPreviewFromMedia(
				item,
				category.mediaType
			);
			insert( block, getItemId( item ) );
		},
		[ insert, category.mediaType ]
	);

	const searchLabel = category.labels.search_items || __( 'Search' );
	const emptyMessage =
		category.emptyMessage && ! search
			? // For a source with a custom empty message (e.g. Attachments)
				// and no active search, an empty result means nothing is
				// attached yet — clearer than the generic "no results found".
				category.emptyMessage
			: __( 'No results found.' );

	return (
		<div ref={ panelRef } className="block-editor-inserter__media-panel">
			<MediaGrid
				// The items match `MediaItem`, as its definition explains.
				mediaList={ mediaList as MediaItem[] }
				// While loading, `DataViews` goes on showing the items it
				// already has, dimmed. After a source change those belong to
				// the previous source, so tell it nothing is loading and let
				// the placeholder below cover the source switch. The next
				// page of the list leaves the items as they are, too.
				isLoading={
					isLoading && ! isSwitchingSource && ! isLoadingMore
				}
				isLoadingMore={ isLoadingMore }
				totalItems={ totalItems }
				search={ search }
				onChangeSearch={ onChangeSearch }
				onClickItem={ handleClickItem }
				insertingId={ insertingId }
				actions={ actions }
				searchLabel={ searchLabel }
				// Shown whenever the grid has no items, so during a fetch the
				// placeholder stands in for the results to come. Only a source
				// change replaces a loaded grid, so only it reserves height.
				empty={
					isLoading || isSwitchingSource ? (
						<div
							className={ clsx(
								'block-editor-inserter__media-grid__loading',
								{ 'is-replacing-results': isSwitchingSource }
							) }
						>
							<WCSpinner />
						</div>
					) : (
						<InserterNoResults>{ emptyMessage }</InserterNoResults>
					)
				}
				sources={ sources }
				source={ source }
				onChangeSource={ onChangeSource }
				mediaTypes={ mediaTypes }
				mediaType={ mediaType }
				onChangeMediaType={ onChangeMediaType }
				// A source that owns the post's attachments offers its own
				// footer action, in place of the shared one.
				footer={
					attach ? (
						<MediaLibraryButton
							label={ __( 'Attach images' ) }
							title={ __( 'Attach images' ) }
							onSelect={ handleAttach }
							// Purely additive: the picker opens with nothing
							// preselected, so it never implies that deselecting
							// would detach. Detaching is a per-item action.
							multiple="add"
							allowedTypes={ ATTACH_ALLOWED_TYPES }
						/>
					) : (
						footer
					)
				}
			/>
			{ pendingExternalBlock && (
				<InsertExternalImageModal
					onClose={ cancelExternalInsert }
					onSubmit={ confirmExternalInsert }
				/>
			) }
		</div>
	);
}
