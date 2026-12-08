import type { ReactNode } from 'react';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, _x, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { useDebounce } from '@wordpress/compose';
import { cloneBlock } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { DataViews } from '@wordpress/dataviews';
import type { Field, View } from '@wordpress/dataviews';
import { symbol } from '@wordpress/icons';
import { Icon, Stack, VisuallyHidden } from '@wordpress/ui';
import BlockPreview from '../../block-preview';
import InserterDraggableBlocks from '../../inserter-draggable-blocks';
import { searchItems } from '../../../utils/search-ranking';
import usePatternsState from '../hooks/use-patterns-state';
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import {
	getCategoriesBySource,
	getMainCategory,
	isPatternInSource,
	sortByMainCategory,
	INSERTER_PATTERN_TYPES,
	INSERTER_SYNC_TYPES,
	MY_PATTERNS_SOURCE,
} from './utils';
import type { BlockPattern } from '../../../store/types';
import type { InsertPattern, PatternCategory } from '../types';

type PatternsGridProps = {
	/**
	 * The categories with patterns. They name the groups of the list.
	 */
	categories: PatternCategory[];
	onInsert: InsertPattern;
	rootClientId?: string | null;
	/**
	 * Rendered at the end of the tab (the "Explore all patterns" button).
	 */
	footer?: ReactNode;
};

// How many patterns the list starts with, and how many more it takes each
// time its end comes close: there are no pages, the list goes on as it is
// scrolled.
const PATTERNS_PER_BATCH = 20;
// How close to its end, in pixels, the list has to be scrolled to grow.
const SCROLL_THRESHOLD = 600;

// Wider than half the sidebar, so the grid has a single column of previews.
const GRID_LAYOUT = { previewSize: 230 } as const;
const DEFAULT_LAYOUTS = { grid: { layout: GRID_LAYOUT } };

// The patterns are in groups, one per category, that can be collapsed.
const GROUP_BY = {
	field: 'category',
	direction: 'asc',
	showLabel: false,
	isCollapsible: true,
} as const;

// Where patterns come from, from the closest to the person editing to the
// farthest. The site's own patterns are the default source. The first option
// is not a place of its own: it is the part of the site's patterns that the
// current user made. The patterns that themes and plugins register are one
// source, whatever registered them.
const getSourceOptions = () => [
	{
		value: MY_PATTERNS_SOURCE,
		label: __( 'My patterns' ),
	},
	{
		value: INSERTER_PATTERN_TYPES.user,
		label: __( 'Site patterns' ),
	},
	{
		value: INSERTER_PATTERN_TYPES.theme,
		label: __( 'Theme & Plugins' ),
	},
	{
		value: INSERTER_PATTERN_TYPES.directory,
		label: __( 'Pattern Directory' ),
	},
];

// Synced or not, for the sources whose patterns can be synced.
const getTypeOptions = () => [
	{ value: INSERTER_SYNC_TYPES.full, label: _x( 'Synced', 'patterns' ) },
	{
		value: INSERTER_SYNC_TYPES.unsynced,
		label: _x( 'Not synced', 'patterns' ),
	},
];

// The sources whose patterns are made on the site, the only ones that can be
// synced.
const isSiteSource = ( source: string | undefined ) =>
	source === INSERTER_PATTERN_TYPES.user || source === MY_PATTERNS_SOURCE;

type Filters = NonNullable< View[ 'filters' ] >;

const getFilterValue = ( filters: Filters | undefined, field: string ) =>
	filters?.find( ( filter ) => filter.field === field )?.value;

/**
 * The inserted blocks keep only the category their pattern is listed under in
 * their metadata, as the list of a category did before: pattern shuffling
 * reads it to stay within the category the pattern was picked from.
 *
 * @param blocks   The blocks of the pattern.
 * @param category The name of the category the pattern is listed under.
 * @return The blocks to insert.
 */
function getBlocksForCategory(
	blocks: Block[] | undefined,
	category: string | undefined
) {
	if ( ! category ) {
		return blocks ?? [];
	}
	return ( blocks ?? [] ).map( ( block ) => {
		const clonedBlock = cloneBlock( block );
		const metadata = clonedBlock.attributes.metadata as
			{ categories?: string[] } | undefined;
		if ( metadata?.categories?.includes( category ) ) {
			metadata.categories = [ category ];
		}
		return clonedBlock;
	} );
}

function PatternPreview( {
	pattern,
	category,
}: {
	pattern: BlockPattern;
	category?: string;
} ) {
	const draggedBlocks = useMemo(
		() => getBlocksForCategory( pattern.blocks, category ),
		[ pattern.blocks, category ]
	);

	// The card's media area is the click-to-insert target (a DataViews click
	// wrapper); the preview inside it is what gets dragged onto the canvas.
	return (
		<InserterDraggableBlocks
			isEnabled
			blocks={ draggedBlocks }
			pattern={ pattern }
		>
			{ ( { draggable, onDragStart, onDragEnd } ) => (
				<div
					className="block-editor-inserter__patterns-grid__preview"
					draggable={ draggable }
					onDragStart={ onDragStart }
					onDragEnd={ onDragEnd }
				>
					<BlockPreview.Async
						placeholder={
							<div className="block-editor-inserter__patterns-grid__placeholder" />
						}
					>
						<BlockPreview
							blocks={ pattern.blocks }
							// The pattern registry leaves the width untyped.
							viewportWidth={
								pattern.viewportWidth as number | undefined
							}
						/>
					</BlockPreview.Async>
				</div>
			) }
		</InserterDraggableBlocks>
	);
}

/**
 * The name of a pattern, shown under its preview. A synced pattern of the
 * site has the synced icon before its name, as in the list this grid
 * replaces.
 */
function PatternTitle( { pattern }: { pattern: BlockPattern } ) {
	const isSynced =
		pattern.type === INSERTER_PATTERN_TYPES.user && ! pattern.syncStatus;
	return (
		<Stack
			direction="row"
			align="center"
			gap="sm"
			className="block-editor-inserter__patterns-grid__title"
		>
			{ isSynced && (
				<Icon
					icon={ symbol }
					className="block-editor-inserter__patterns-grid__synced-icon"
				/>
			) }
			<span>{ pattern.title ?? pattern.name }</span>
		</Stack>
	);
}

/**
 * The Patterns tab body, as one DataViews view: the search, the filters as
 * chips that are always shown, and the patterns in a single column, in one
 * group per category that can be collapsed. The Media tab is the same view
 * without groups, so the two tabs browse alike.
 *
 * Everything shown is what is registered: the patterns and the categories that
 * themes and plugins add reach the list with no further work.
 */
export default function PatternsGrid( {
	categories,
	onInsert,
	rootClientId,
	footer,
}: PatternsGridProps ) {
	const panelRef = useRef< HTMLDivElement >( null );
	const [ search, setSearch ] = useState( '' );
	// What the filters last asked for. What is shown is worked out below,
	// since a selection can stop being available. Without a source, the
	// patterns of every source show.
	const [ selectedSource, setSelectedSource ] = useState<
		string | undefined
	>( INSERTER_PATTERN_TYPES.user );
	const [ selectedType, setSelectedType ] = useState< string >();

	const [ allPatterns, , onClickPattern ] = usePatternsState(
		onInsert,
		rootClientId
	);

	// The sources with patterns: one without patterns isn't offered, so that
	// choosing a source never leads to an empty list.
	const sources = useMemo( () => {
		const bySource = getCategoriesBySource( allPatterns, categories );
		return getSourceOptions().filter( ( { value } ) =>
			bySource.has( value )
		);
	}, [ allPatterns, categories ] );
	const hasSources = sources.length > 1;

	// The default source is "Site patterns". On a site without patterns of
	// its own it is the first one with patterns, "Theme & Plugins".
	const source: string | undefined =
		selectedSource === undefined
			? undefined
			: (
					sources.find( ( { value } ) => value === selectedSource ) ??
					sources[ 0 ]
				)?.value;
	// Only the patterns made on this site can be synced.
	const hasTypes = isSiteSource( source );
	const syncStatus = hasTypes ? selectedType : undefined;

	// The view only shows what it is given: the filtering keeps the rules and
	// the search ranking the inserter already had for patterns. The matches
	// are listed category by category, with no pages, which would split the
	// groups.
	const patterns = useMemo( () => {
		const inSource = allPatterns.filter( ( pattern: BlockPattern ) =>
			isPatternInSource( pattern, source ?? 'all', syncStatus ?? 'all' )
		);
		return sortByMainCategory(
			search ? searchItems( inSource, search ) : inSource,
			categories
		);
	}, [ allPatterns, source, syncStatus, categories, search ] );

	// The list is endless: it starts with the first patterns and takes more
	// as its end is scrolled close, so the previews of a long list aren't all
	// drawn at once.
	const [ visibleCount, setVisibleCount ] = useState( PATTERNS_PER_BATCH );
	const visiblePatterns = useMemo(
		() => patterns.slice( 0, visibleCount ),
		[ patterns, visibleCount ]
	);
	const hasMorePatterns = visibleCount < patterns.length;

	const paginationInfo = useMemo(
		() => ( { totalItems: patterns.length, totalPages: 1 } ),
		[ patterns.length ]
	);

	const view: View = useMemo(
		() => ( {
			type: 'grid',
			page: 1,
			perPage: Math.max( 1, visiblePatterns.length ),
			search,
			filters: [
				...( hasSources && source
					? [
							{
								field: 'source',
								operator: 'is' as const,
								value: source,
							},
						]
					: [] ),
				...( syncStatus
					? [
							{
								field: 'syncStatus',
								operator: 'is' as const,
								value: syncStatus,
							},
						]
					: [] ),
			],
			fields: [],
			titleField: 'title',
			mediaField: 'preview',
			descriptionField: 'description',
			showTitle: true,
			showMedia: true,
			showDescription: true,
			layout: GRID_LAYOUT,
			groupBy: GROUP_BY,
		} ),
		[ visiblePatterns.length, search, hasSources, source, syncStatus ]
	);

	const fields: Field< BlockPattern >[] = useMemo(
		() => [
			{
				id: 'preview',
				label: __( 'Preview' ),
				type: 'media',
				render: ( { item } ) => (
					<PatternPreview
						pattern={ item }
						category={ getMainCategory( item, categories ).name }
					/>
				),
				enableSorting: false,
			},
			{
				// Shown under the preview, and the name of the card.
				id: 'title',
				label: __( 'Title' ),
				type: 'text',
				getValue: ( { item } ) => item.title ?? item.name,
				render: ( { item } ) => <PatternTitle pattern={ item } />,
				enableSorting: false,
				enableGlobalSearch: false,
				filterBy: false,
			},
			{
				// Kept for screen readers only, as in the list this grid
				// replaces: it is in the card, but not on screen.
				id: 'description',
				label: __( 'Description' ),
				type: 'text',
				getValue: ( { item } ) => item.description ?? '',
				render: ( { item } ) =>
					item.description ? (
						<VisuallyHidden>{ item.description }</VisuallyHidden>
					) : null,
				enableSorting: false,
				enableGlobalSearch: false,
				filterBy: false,
			},
			{
				// What the patterns are grouped by. A group is named after
				// the value of its field, so the value is the label of the
				// category.
				id: 'category',
				label: __( 'Category' ),
				type: 'text',
				getValue: ( { item } ) =>
					getMainCategory( item, categories ).label,
				enableSorting: false,
				enableGlobalSearch: false,
				filterBy: false,
			},
			// The source and the type are primary filters: their chips are
			// always shown, so no filter toggle is needed. The filtering
			// itself happens above.
			{
				id: 'source',
				label: __( 'Source' ),
				type: 'text',
				getValue: ( { item } ) => item.source ?? '',
				elements: sources,
				filterBy: hasSources
					? { operators: [ 'is' ], isPrimary: true }
					: false,
				enableSorting: false,
				enableGlobalSearch: false,
			},
			{
				id: 'syncStatus',
				label: _x( 'Type', 'patterns' ),
				type: 'text',
				getValue: ( { item } ) => item.syncStatus ?? '',
				elements: getTypeOptions(),
				filterBy: hasTypes
					? { operators: [ 'is' ], isPrimary: true }
					: false,
				enableSorting: false,
				enableGlobalSearch: false,
			},
		],
		[ categories, sources, hasSources, hasTypes ]
	);

	// The patterns scroll inside the panel, in the layout area of DataViews.
	const getScroller = useCallback(
		() =>
			panelRef.current?.querySelector< HTMLElement >(
				'.dataviews-layout__container'
			),
		[]
	);

	// Start again from the first patterns, and from the top, whenever the
	// results change (another filter or search), rather than wherever the
	// previous ones were scrolled to. `scrollTo` is guarded because jsdom
	// leaves it undefined.
	useEffect( () => {
		setVisibleCount( PATTERNS_PER_BATCH );
		getScroller()?.scrollTo?.( 0, 0 );
	}, [ source, syncStatus, search, getScroller ] );

	// Take more patterns when the end of the list is close. It is checked on
	// every scroll, and once more whenever the list changes, since collapsing
	// a group or a short first batch can leave room without any scrolling.
	useEffect( () => {
		const scroller = getScroller();
		if ( ! scroller || ! hasMorePatterns ) {
			return;
		}
		const growIfNearEnd = () => {
			if (
				scroller.scrollTop + scroller.clientHeight >=
				scroller.scrollHeight - SCROLL_THRESHOLD
			) {
				setVisibleCount( ( count ) => count + PATTERNS_PER_BATCH );
			}
		};
		growIfNearEnd();
		scroller.addEventListener( 'scroll', growIfNearEnd, {
			passive: true,
		} );
		// Collapsing or expanding a group changes the height of the list
		// without scrolling it.
		const observer =
			typeof ResizeObserver === 'undefined'
				? undefined
				: new ResizeObserver( growIfNearEnd );
		if ( scroller.firstElementChild ) {
			observer?.observe( scroller.firstElementChild );
		}
		return () => {
			scroller.removeEventListener( 'scroll', growIfNearEnd );
			observer?.disconnect();
		};
	}, [ getScroller, hasMorePatterns, visibleCount ] );

	// Tell screen readers how many patterns a search finds, as the search
	// the inserter's tabs used to share did.
	const debouncedSpeak = useDebounce( speak, 500 );
	const resultCount = patterns.length;
	useEffect( () => {
		if ( ! search ) {
			return;
		}
		debouncedSpeak(
			sprintf(
				/* translators: %d: number of results. */
				_n( '%d result found.', '%d results found.', resultCount ),
				resultCount
			)
		);
	}, [ search, resultCount, debouncedSpeak ] );

	// The filters are the only part of the view that changes: the search is a
	// control of the tab, and there is a single page. Resetting the source
	// from its chip shows the patterns of every source.
	const onChangeView = useCallback(
		( nextView: View ) => {
			if ( hasSources ) {
				setSelectedSource(
					getFilterValue( nextView.filters, 'source' )
				);
			}
			setSelectedType( getFilterValue( nextView.filters, 'syncStatus' ) );
		},
		[ hasSources ]
	);

	return (
		<div
			ref={ panelRef }
			className="block-editor-inserter__media-panel block-editor-inserter__patterns-panel"
		>
			<DataViews
				data={ visiblePatterns }
				fields={ fields }
				view={ view }
				onChangeView={ onChangeView }
				paginationInfo={ paginationInfo }
				defaultLayouts={ DEFAULT_LAYOUTS }
				getItemId={ ( pattern ) => pattern.name }
				onClickItem={ ( pattern ) =>
					onClickPattern(
						pattern,
						getBlocksForCategory(
							pattern.blocks,
							getMainCategory( pattern, categories ).name
						)
					)
				}
				empty={ <InserterNoResults /> }
			>
				<div className="block-editor-inserter__media-grid__search">
					<MediaSearch
						label={ __( 'Search patterns' ) }
						defaultValue={ search }
						onChange={ setSearch }
					/>
				</div>
				<DataViews.Filters showReset={ false } />
				<DataViews.Layout className="block-editor-inserter__media-grid" />
				{ !! footer && (
					<div className="block-editor-inserter__media-grid__footer">
						{ footer }
					</div>
				) }
			</DataViews>
		</div>
	);
}
