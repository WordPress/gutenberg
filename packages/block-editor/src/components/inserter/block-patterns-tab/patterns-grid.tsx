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
import { getScrollContainer } from '@wordpress/dom';
import { DataViews } from '@wordpress/dataviews';
import type { Field, View } from '@wordpress/dataviews';
import { symbol } from '@wordpress/icons';
import { Icon, Stack, VisuallyHidden } from '@wordpress/ui';
import BlockPreview from '../../block-preview';
import InserterDraggableBlocks from '../../inserter-draggable-blocks';
import { searchItems } from '../../../utils/search-ranking';
import usePatternsState from '../hooks/use-patterns-state';
import { FilterRow, FilterSelect } from '../filter-row';
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import {
	allPatternsCategory,
	getCategoriesBySource,
	isPatternInCategory,
	isPatternInSource,
	INSERTER_PATTERN_TYPES,
	INSERTER_SYNC_TYPES,
	MY_PATTERNS_SOURCE,
} from './utils';
import type { BlockPattern } from '../../../store/types';
import type { InsertPattern, PatternCategory } from '../types';

type PatternsGridProps = {
	/**
	 * The categories with patterns, "All" included.
	 */
	categories: PatternCategory[];
	/**
	 * The category to start on. The grid owns the selection afterwards and
	 * reports it through `onSelectCategory`.
	 */
	initialCategory?: PatternCategory | null;
	onSelectCategory: ( category: PatternCategory | undefined ) => void;
	onInsert: InsertPattern;
	rootClientId?: string | null;
	/**
	 * Rendered beneath the pager (the "Explore all patterns" button).
	 */
	footer?: ReactNode;
};

// The same page size as the paged list this grid replaces.
const PATTERNS_PER_PAGE = 20;

// Wider than half the sidebar, so the grid has a single column of previews.
const GRID_LAYOUT = { previewSize: 230 } as const;
const DEFAULT_LAYOUTS = { grid: { layout: GRID_LAYOUT } };

// Where patterns come from, from the closest to the person editing to the
// farthest. A source is always selected, so there is no "All" option, and the
// site's own patterns are the default one. The first option is not a place
// of its own: it is the part of the site's patterns that the current user
// made. The patterns that themes and plugins register are one source,
// whatever registered them.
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

// The sources whose patterns are made on the site, the only ones that can be
// synced.
const isSiteSource = ( source: string | undefined ) =>
	source === INSERTER_PATTERN_TYPES.user || source === MY_PATTERNS_SOURCE;

// Synced or not, for the sources whose patterns can be synced.
const ALL_TYPES = 'all';
const getTypeOptions = () => [
	{ value: ALL_TYPES, label: _x( 'All types', 'patterns' ) },
	{ value: INSERTER_SYNC_TYPES.full, label: _x( 'Synced', 'patterns' ) },
	{
		value: INSERTER_SYNC_TYPES.unsynced,
		label: _x( 'Not synced', 'patterns' ),
	},
];

const NO_CATEGORIES: PatternCategory[] = [];

/**
 * With a category selected, the inserted blocks keep only that category in
 * their metadata, as the list this grid replaces did: pattern shuffling reads
 * it to stay within the category the pattern was picked from.
 *
 * @param blocks   The blocks of the pattern.
 * @param category The name of the selected category, or none for "All".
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
 * The Patterns tab body: the search, a row of filters, the patterns in a grid
 * and a pager below. The Media tab is laid out the same way, so the two tabs
 * browse alike: a source is always selected, with one of them as the default,
 * and the categories offered are the ones that source holds.
 *
 * Everything shown is what is registered: the patterns and the categories that
 * themes and plugins add reach the grid and the filters with no further work.
 */
export default function PatternsGrid( {
	categories,
	initialCategory,
	onSelectCategory,
	onInsert,
	rootClientId,
	footer,
}: PatternsGridProps ) {
	const panelRef = useRef< HTMLDivElement >( null );
	const [ search, setSearch ] = useState( '' );
	const [ page, setPage ] = useState( 1 );
	// What the filters last asked for. What is shown is worked out below,
	// since a selection can stop being available.
	const [ selectedSource, setSelectedSource ] = useState< string >(
		INSERTER_PATTERN_TYPES.user
	);
	const [ selectedCategory, setSelectedCategory ] = useState<
		string | undefined
	>( initialCategory?.name );
	const [ selectedType, setSelectedType ] = useState< string >();

	const [ allPatterns, , onClickPattern ] = usePatternsState(
		onInsert,
		rootClientId
	);

	// The sources with patterns, and the categories each of them fills. A
	// source without patterns isn't offered, and a category is offered only
	// under the sources that have patterns in it, so neither of the two
	// leads to an empty list. The type can: a source may have no synced
	// patterns, or none in the selected category.
	const { sources, categoriesBySource } = useMemo( () => {
		const bySource = getCategoriesBySource( allPatterns, categories );
		return {
			sources: getSourceOptions().filter( ( { value } ) =>
				bySource.has( value )
			),
			categoriesBySource: bySource,
		};
	}, [ allPatterns, categories ] );

	// The default source is "Site patterns". On a site without patterns of
	// its own it is the first one with patterns, "Theme & Plugins".
	const source: string | undefined = (
		sources.find( ( { value } ) => value === selectedSource ) ??
		sources[ 0 ]
	)?.value;
	const hasSources = sources.length > 1;
	const sourceCategories =
		( source && categoriesBySource.get( source ) ) || NO_CATEGORIES;
	// Without a category, or with one the source doesn't have, every
	// category shows.
	const category = sourceCategories.some(
		( { name } ) => name === selectedCategory
	)
		? selectedCategory
		: undefined;
	// Only the patterns made on this site can be synced.
	const hasTypes = isSiteSource( source );
	const syncStatus = hasTypes ? selectedType : undefined;

	// The grid only shows what it is given: the filtering keeps the rules
	// and the search ranking the inserter already had for patterns.
	const patterns = useMemo( () => {
		const inCategory = allPatterns.filter(
			( pattern: BlockPattern ) =>
				isPatternInSource(
					pattern,
					source ?? 'all',
					syncStatus ?? 'all'
				) && isPatternInCategory( pattern, category, categories )
		);
		return search ? searchItems( inCategory, search ) : inCategory;
	}, [ allPatterns, source, syncStatus, category, categories, search ] );

	const totalPages = Math.max(
		1,
		Math.ceil( patterns.length / PATTERNS_PER_PAGE )
	);
	const currentPage = Math.min( page, totalPages );
	const pagePatterns = useMemo(
		() =>
			patterns.slice(
				( currentPage - 1 ) * PATTERNS_PER_PAGE,
				currentPage * PATTERNS_PER_PAGE
			),
		[ patterns, currentPage ]
	);
	const paginationInfo = useMemo(
		() => ( { totalItems: patterns.length, totalPages } ),
		[ patterns.length, totalPages ]
	);

	const view: View = useMemo(
		() => ( {
			type: 'grid',
			page: currentPage,
			perPage: PATTERNS_PER_PAGE,
			search,
			fields: [],
			titleField: 'title',
			mediaField: 'preview',
			descriptionField: 'description',
			showTitle: true,
			showMedia: true,
			showDescription: true,
			layout: GRID_LAYOUT,
		} ),
		[ currentPage, search ]
	);

	const fields: Field< BlockPattern >[] = useMemo(
		() => [
			{
				id: 'preview',
				label: __( 'Preview' ),
				type: 'media',
				render: ( { item } ) => (
					<PatternPreview pattern={ item } category={ category } />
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
		],
		[ category ]
	);

	// Start from the top whenever the results change (another page, filter
	// or search), rather than wherever the previous ones were scrolled to.
	// It runs once the new results are in place, so nothing they do while
	// rendering moves the list again. The patterns scroll inside the panel, in
	// whichever element around the grid does the scrolling. `scrollTo` is
	// guarded because jsdom leaves it undefined.
	useEffect( () => {
		const grid = panelRef.current?.querySelector< HTMLElement >(
			'.block-editor-inserter__media-grid'
		);
		getScrollContainer( grid ?? panelRef.current )?.scrollTo?.( 0, 0 );
	}, [ currentPage, category, source, syncStatus, search ] );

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

	// The pager is the only part of the view that changes: the search and the
	// filters are controls of the tab, above the grid.
	const onChangeView = useCallback( ( nextView: View ) => {
		setPage( nextView.page ?? 1 );
	}, [] );

	const changeCategory = useCallback(
		( nextCategory: string | undefined ) => {
			setSelectedCategory( nextCategory );
			setPage( 1 );
			if ( nextCategory !== category ) {
				onSelectCategory(
					categories.find(
						( { name } ) =>
							name ===
							( nextCategory ?? allPatternsCategory.name )
					)
				);
			}
		},
		[ category, categories, onSelectCategory ]
	);

	const onChangeSource = useCallback(
		( nextSource: string ) => {
			setSelectedSource( nextSource );
			// A category the next source doesn't have falls back to all of
			// them.
			const nextCategory = (
				categoriesBySource.get( nextSource ) || NO_CATEGORIES
			).some( ( { name } ) => name === category )
				? category
				: undefined;
			changeCategory( nextCategory );
			if ( ! isSiteSource( nextSource ) ) {
				setSelectedType( undefined );
			}
		},
		[ category, categoriesBySource, changeCategory ]
	);

	const onChangeCategory = useCallback(
		( nextCategory: string ) =>
			changeCategory(
				nextCategory === allPatternsCategory.name
					? undefined
					: nextCategory
			),
		[ changeCategory ]
	);

	const onChangeType = useCallback( ( nextType: string ) => {
		setSelectedType( nextType === ALL_TYPES ? undefined : nextType );
		setPage( 1 );
	}, [] );

	const categoryOptions = useMemo(
		() => [
			{
				value: allPatternsCategory.name,
				label: __( 'All categories' ),
			},
			...sourceCategories.map( ( { name, label } ) => ( {
				value: name,
				label,
			} ) ),
		],
		[ sourceCategories ]
	);

	const onChangeSearch = useCallback( ( value: string ) => {
		setSearch( value );
		setPage( 1 );
	}, [] );

	const hasCategories = sourceCategories.length > 0;
	const hasFilters = hasSources || hasCategories || hasTypes;
	const showPagination = totalPages > 1;
	const hasFooter = showPagination || !! footer;
	const firstItem = ( currentPage - 1 ) * PATTERNS_PER_PAGE + 1;

	return (
		<div
			ref={ panelRef }
			className="block-editor-inserter__media-panel block-editor-inserter__patterns-panel"
		>
			<DataViews
				data={ pagePatterns }
				fields={ fields }
				view={ view }
				onChangeView={ onChangeView }
				paginationInfo={ paginationInfo }
				defaultLayouts={ DEFAULT_LAYOUTS }
				getItemId={ ( pattern ) => pattern.name }
				onClickItem={ ( pattern ) =>
					onClickPattern(
						pattern,
						getBlocksForCategory( pattern.blocks, category )
					)
				}
				empty={ <InserterNoResults /> }
			>
				<div className="block-editor-inserter__media-grid__search">
					<MediaSearch
						label={ __( 'Search patterns' ) }
						defaultValue={ search }
						onChange={ onChangeSearch }
					/>
				</div>
				{ hasFilters && (
					<FilterRow>
						{ hasSources && source && (
							<FilterSelect
								label={ __( 'Source' ) }
								options={ sources }
								value={ source }
								onChange={ onChangeSource }
							/>
						) }
						{ hasCategories && (
							<FilterSelect
								label={ __( 'Category' ) }
								options={ categoryOptions }
								value={ category ?? allPatternsCategory.name }
								onChange={ onChangeCategory }
							/>
						) }
						{ hasTypes && (
							<FilterSelect
								label={ _x( 'Type', 'patterns' ) }
								options={ getTypeOptions() }
								value={ syncStatus ?? ALL_TYPES }
								onChange={ onChangeType }
							/>
						) }
					</FilterRow>
				) }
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
									{ sprintf(
										/* translators: 1: The first item shown on the page. 2: The last item shown on the page. 3: The total number of items. */
										__( '%1$d–%2$d of %3$d' ),
										firstItem,
										Math.min(
											currentPage * PATTERNS_PER_PAGE,
											patterns.length
										),
										patterns.length
									) }
								</span>
								<DataViews.Pagination />
							</Stack>
						) }
						{ footer }
					</Stack>
				) }
			</DataViews>
		</div>
	);
}
