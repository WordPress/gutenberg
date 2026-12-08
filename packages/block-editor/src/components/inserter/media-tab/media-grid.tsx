import type { ReactNode } from 'react';
import { useCallback, useMemo } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { DataViews } from '@wordpress/dataviews';
import type { Action, Field, View } from '@wordpress/dataviews';
import { Spinner as WCSpinner } from '@wordpress/components';
import { Stack } from '@wordpress/ui';
import InserterDraggableBlocks from '../../inserter-draggable-blocks';
import MediaSearch from './media-search';
import { getBlockAndPreviewFromMedia, getItemId } from './utils';
import type { MediaItem, MediaSource, MediaType } from './types';

type MediaGridProps = {
	// Results.
	/**
	 * The items for the current page. Empty until the requested source
	 * resolves, so the previous source's items never show under a new tab.
	 */
	mediaList: MediaItem[];
	isLoading: boolean;
	totalItems?: number;
	totalPages?: number;

	// Search row.
	search: string;
	onChangeSearch: ( search: string ) => void;
	searchLabel: string;

	// Filters, in the row below the search: the media type, then the source.
	/**
	 * Fewer than two offers no choice of media type, since there is nothing
	 * to switch between.
	 */
	mediaTypes?: { value: MediaType; label: string }[];
	mediaType: MediaType;
	onChangeMediaType?: ( mediaType: MediaType ) => void;
	/**
	 * Fewer than two offers no choice of source, since there is nothing to
	 * switch between.
	 */
	sources?: MediaSource[];
	source?: string;
	onChangeSource?: ( source: string ) => void;

	// Grid.
	/**
	 * Called with the item the reader chose to insert.
	 */
	onClickItem: ( item: MediaItem ) => void;
	/**
	 * The item whose insert is in flight, shown with a spinner.
	 */
	insertingId?: string;
	/**
	 * Per-item actions, shown in each card's menu.
	 */
	actions: Action< MediaItem >[];
	/**
	 * Rendered when there are no items to show.
	 */
	empty: ReactNode;

	// Footer.
	page: number;
	/**
	 * Items per page, as requested from the source by the panel.
	 */
	perPage: number;
	onChangePage: ( page: number ) => void;
	/**
	 * Rendered beneath the pager (e.g. the attach button).
	 */
	footer?: ReactNode;
};

// Wider than half the sidebar, so the grid has a single column, as in the
// Patterns tab (the grid derives its column count from the container width
// and this size).
const GRID_LAYOUT = {
	previewSize: 230,
	density: 'compact',
	mediaFit: 'contain',
} as const;
const DEFAULT_LAYOUTS = { grid: { layout: GRID_LAYOUT } };

const getTitle = ( item: MediaItem ) =>
	typeof item.title === 'string'
		? item.title
		: item.title?.rendered || __( 'no title' );

function MediaGridPreview( {
	item,
	mediaType,
	isInserting,
}: {
	item: MediaItem;
	mediaType: MediaType;
	isInserting: boolean;
} ) {
	const [ block, preview ] = useMemo(
		() => getBlockAndPreviewFromMedia( item, mediaType ),
		[ item, mediaType ]
	);
	// The card's media area is the click-to-insert target (a DataViews click
	// wrapper); the preview inside it is what gets dragged onto the canvas. A
	// native drag doesn't emit a click, so the two don't collide.
	return (
		<InserterDraggableBlocks isEnabled blocks={ [ block ] }>
			{ ( { draggable, onDragStart, onDragEnd } ) => (
				<div
					className="block-editor-inserter__media-grid__preview"
					draggable={ draggable }
					onDragStart={ onDragStart }
					onDragEnd={ onDragEnd }
				>
					{ preview }
					{ isInserting && (
						<div className="block-editor-inserter__media-grid__spinner">
							<WCSpinner />
						</div>
					) }
				</div>
			) }
		</InserterDraggableBlocks>
	);
}

/**
 * Which items of the whole set this page holds, so "Page 3 of 42" is never
 * the only wayfinding.
 *
 * Derived from the page rather than from the items in hand, which are cleared
 * while the next page loads. The last page is clamped to the total.
 */
function getItemRange( {
	page,
	perPage,
	totalItems,
}: {
	page: number;
	perPage: number;
	totalItems: number;
} ) {
	if ( ! totalItems ) {
		return undefined;
	}
	const start = ( page - 1 ) * perPage + 1;
	return sprintf(
		/* translators: 1: The first item shown on the page. 2: The last item shown on the page. 3: The total number of items. */
		__( '%1$d–%2$d of %3$d' ),
		start,
		Math.min( page * perPage, totalItems ),
		totalItems
	);
}

/**
 * The media panel body, as one DataViews view: the search, the filters (the
 * media type and the source) as chips that are always shown, the items in a
 * single column and a pager below. It is composed from the DataViews
 * sub-components, so the view config, layout switcher and bulk toolbar are
 * left out. The Patterns tab is the same view with groups, so the two tabs
 * browse alike.
 */
export default function MediaGrid( {
	mediaList,
	isLoading,
	totalItems,
	totalPages,
	search,
	onChangeSearch,
	searchLabel,
	sources,
	source,
	onChangeSource,
	mediaTypes,
	mediaType,
	onChangeMediaType,
	onClickItem,
	insertingId,
	actions,
	empty,
	page,
	perPage,
	onChangePage,
	footer,
}: MediaGridProps ) {
	const hasMediaTypes = !! mediaTypes && mediaTypes.length > 1;
	const hasSources = !! sources && sources.length > 1 && !! source;
	const sourceOptions = useMemo(
		() =>
			( sources ?? [] ).map( ( { name, label } ) => ( {
				value: name,
				label,
			} ) ),
		[ sources ]
	);

	const fields: Field< MediaItem >[] = useMemo(
		() => [
			{
				id: 'preview',
				label: __( 'Preview' ),
				type: 'media',
				render: ( { item } ) => (
					<MediaGridPreview
						item={ item }
						mediaType={ mediaType }
						isInserting={ getItemId( item ) === insertingId }
					/>
				),
			},
			{
				// Hidden from the card but used as its accessible name.
				id: 'title',
				label: __( 'Title' ),
				type: 'text',
				getValue: ( { item } ) => getTitle( item ),
				enableSorting: false,
				enableGlobalSearch: false,
				filterBy: false,
			},
			// The media type and the source decide what the panel fetches,
			// rather than narrowing down what is already on screen. They are
			// primary filters, so their chips are always shown and no filter
			// toggle is needed. With a single option there is nothing to
			// choose, and no chip.
			{
				id: 'mediaType',
				label: __( 'Type' ),
				type: 'text',
				getValue: () => mediaType,
				elements: mediaTypes,
				filterBy: hasMediaTypes
					? { operators: [ 'is' ], isPrimary: true }
					: false,
				enableSorting: false,
				enableGlobalSearch: false,
			},
			{
				id: 'source',
				label: __( 'Source' ),
				type: 'text',
				getValue: () => source,
				elements: sourceOptions,
				filterBy: hasSources
					? { operators: [ 'is' ], isPrimary: true }
					: false,
				enableSorting: false,
				enableGlobalSearch: false,
			},
		],
		[
			mediaType,
			insertingId,
			mediaTypes,
			hasMediaTypes,
			source,
			sourceOptions,
			hasSources,
		]
	);

	const view: View = useMemo(
		() => ( {
			type: 'grid',
			page,
			perPage,
			search,
			fields: [],
			titleField: 'title',
			mediaField: 'preview',
			showTitle: false,
			showMedia: true,
			layout: GRID_LAYOUT,
			filters: [
				...( hasMediaTypes
					? [
							{
								field: 'mediaType',
								operator: 'is' as const,
								value: mediaType,
							},
						]
					: [] ),
				...( hasSources
					? [
							{
								field: 'source',
								operator: 'is' as const,
								value: source,
							},
						]
					: [] ),
			],
		} ),
		[ page, perPage, search, hasMediaTypes, mediaType, hasSources, source ]
	);

	// The tab and the panel own the media type, the source and the page, so
	// changes are forwarded to them rather than stored here. Search comes in
	// through `MediaSearch`, not the view.
	//
	// Both filters always have a value: each source is fetched on its own, so
	// there is no list of every source or of every type. Resetting a filter
	// from its chip puts its first option back: images, and the media
	// library.
	const onChangeView = useCallback(
		( nextView: View ) => {
			const getFilterValue = ( field: string ) =>
				nextView.filters?.find( ( filter ) => filter.field === field )
					?.value;
			if ( hasMediaTypes ) {
				const nextMediaType =
					getFilterValue( 'mediaType' ) ?? mediaTypes[ 0 ].value;
				if ( nextMediaType !== mediaType ) {
					onChangeMediaType?.( nextMediaType );
				}
			}
			if ( hasSources ) {
				const nextSource =
					getFilterValue( 'source' ) ?? sourceOptions[ 0 ].value;
				if ( nextSource !== source ) {
					onChangeSource?.( nextSource );
				}
			}
			const nextPage = nextView.page ?? 1;
			if ( nextPage !== page ) {
				onChangePage( nextPage );
			}
		},
		[
			hasMediaTypes,
			mediaTypes,
			mediaType,
			onChangeMediaType,
			hasSources,
			sourceOptions,
			source,
			onChangeSource,
			page,
			onChangePage,
		]
	);

	const paginationInfo = useMemo(
		() => ( {
			totalItems: totalItems ?? 0,
			totalPages: totalPages ?? 1,
		} ),
		[ totalItems, totalPages ]
	);
	const showPagination = paginationInfo.totalPages > 1;
	const hasFooter = showPagination || !! footer;
	const itemRange = getItemRange( {
		page,
		perPage,
		totalItems: paginationInfo.totalItems,
	} );

	return (
		<DataViews
			data={ mediaList }
			fields={ fields }
			view={ view }
			onChangeView={ onChangeView }
			actions={ actions }
			isLoading={ isLoading }
			paginationInfo={ paginationInfo }
			defaultLayouts={ DEFAULT_LAYOUTS }
			getItemId={ getItemId }
			onClickItem={ onClickItem }
			empty={ empty }
		>
			<div className="block-editor-inserter__media-grid__search">
				<MediaSearch
					label={ searchLabel }
					defaultValue={ search }
					onChange={ onChangeSearch }
				/>
			</div>
			<DataViews.Filters showReset={ false } />
			<DataViews.Layout className="block-editor-inserter__media-grid" />
			{ hasFooter && (
				<Stack
					direction="column"
					gap="lg"
					className="block-editor-inserter__media-grid__footer"
				>
					{ showPagination && (
						<Stack
							direction="row"
							justify="space-between"
							align="center"
							gap="sm"
						>
							<span className="block-editor-inserter__media-grid__range">
								{ itemRange }
							</span>
							<DataViews.Pagination />
						</Stack>
					) }
					{ footer }
				</Stack>
			) }
		</DataViews>
	);
}
