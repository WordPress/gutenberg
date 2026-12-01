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
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import SettingsMenu from '../settings-menu';
import type { SettingsMenuGroup } from '../settings-menu';
import {
	getPatternSources,
	ALL_SOURCES,
	MY_PATTERNS_SOURCE,
	isPatternInSource,
	INSERTER_PATTERN_TYPES,
	INSERTER_SYNC_TYPES,
} from './utils';
import type { BlockPattern } from '../../../store/types';
import type { InsertPattern } from '../types';

type PatternsGridProps = {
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

// Where patterns come from: every source together, which is the default, then
// from the closest to the person editing to the farthest. "My patterns" is
// not a place of its own: it is the part of the site's patterns that the
// current user made. The patterns that themes and plugins register are one
// source, whatever registered them.
const getSourceOptions = () => [
	{
		value: ALL_SOURCES,
		label: _x( 'All sources', 'patterns' ),
	},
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

// The sources that hold patterns made on the site, the only ones that can be
// synced: the site's own, the current user's part of them, and all sources
// together.
const hasSyncedPatterns = ( source: string | undefined ) =>
	source === ALL_SOURCES ||
	source === INSERTER_PATTERN_TYPES.user ||
	source === MY_PATTERNS_SOURCE;

// Synced or not. Only the patterns made on the site can be synced.
const ALL_TYPES = 'all';
const getTypeOptions = () => [
	{ value: ALL_TYPES, label: _x( 'All types', 'patterns' ) },
	{ value: INSERTER_SYNC_TYPES.full, label: _x( 'Synced', 'patterns' ) },
	{
		value: INSERTER_SYNC_TYPES.unsynced,
		label: _x( 'Not synced', 'patterns' ),
	},
];

// A pattern whose blocks haven't been parsed has nothing to drag.
const NO_BLOCKS: Block[] = [];

function PatternPreview( { pattern }: { pattern: BlockPattern } ) {
	// The card's media area is the click-to-insert target (a DataViews click
	// wrapper); the preview inside it is what gets dragged onto the canvas.
	return (
		<InserterDraggableBlocks
			isEnabled
			blocks={ pattern.blocks ?? NO_BLOCKS }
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
 * The Patterns tab body: the search with the settings menu beside it, the
 * patterns in a grid and a pager below. The Media tab is laid out the same
 * way, so the two tabs browse alike: a source is always selected, with one of
 * them as the default.
 *
 * The tab has no categories. The menu sets where the patterns come from and,
 * for the ones made on the site, their type; the search narrows them down,
 * and browsing by category is left to the patterns explorer the footer opens.
 *
 * Everything shown is what is registered: the patterns that themes and
 * plugins add reach the grid with no further work.
 */
export default function PatternsGrid( {
	onInsert,
	rootClientId,
	footer,
}: PatternsGridProps ) {
	const panelRef = useRef< HTMLDivElement >( null );
	const [ search, setSearch ] = useState( '' );
	const [ page, setPage ] = useState( 1 );
	// What the menu last asked for. What is shown is worked out below, since
	// a selection can stop being available.
	const [ selectedSource, setSelectedSource ] =
		useState< string >( ALL_SOURCES );
	const [ selectedType, setSelectedType ] = useState< string >( ALL_TYPES );

	const [ allPatterns, , onClickPattern ] = usePatternsState(
		onInsert,
		rootClientId
	);

	// A source without patterns isn't offered, so no choice leads to an empty
	// list.
	const sources = useMemo( () => {
		const available = getPatternSources( allPatterns );
		return getSourceOptions().filter( ( { value } ) =>
			available.includes( value )
		);
	}, [ allPatterns ] );

	// The default is "All sources", or the only place patterns come from.
	const source: string | undefined = (
		sources.find( ( { value } ) => value === selectedSource ) ??
		sources[ 0 ]
	)?.value;
	// Only the patterns made on this site can be synced.
	const canChooseType = hasSyncedPatterns( source );
	const type = canChooseType ? selectedType : ALL_TYPES;

	// The grid only shows what it is given: the filtering keeps the rules
	// and the search ranking the inserter already had for patterns.
	const patterns = useMemo( () => {
		const inSource = allPatterns.filter( ( pattern: BlockPattern ) =>
			isPatternInSource( pattern, source ?? ALL_SOURCES, type )
		);
		return search ? searchItems( inSource, search ) : inSource;
	}, [ allPatterns, source, type, search ] );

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
				render: ( { item } ) => <PatternPreview pattern={ item } />,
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
		[]
	);

	// Start from the top whenever the results change (another page, setting
	// or search), rather than wherever the previous ones were scrolled to. It
	// runs once the new results are in place, so nothing they do while
	// rendering moves the list again. The patterns scroll inside the panel, in
	// whichever element around the grid does the scrolling. `scrollTo` is
	// guarded because jsdom leaves it undefined.
	useEffect( () => {
		const grid = panelRef.current?.querySelector< HTMLElement >(
			'.block-editor-inserter__media-grid'
		);
		getScrollContainer( grid ?? panelRef.current )?.scrollTo?.( 0, 0 );
	}, [ currentPage, source, type, search ] );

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
	// settings menu are controls of the tab, above the grid.
	const onChangeView = useCallback( ( nextView: View ) => {
		setPage( nextView.page ?? 1 );
	}, [] );

	// The settings of the tab, in the menu beside the search. The types stay
	// listed for every source and can only be chosen where there are patterns
	// made on the site, so the menu reads the same whatever the source.
	// Without any pattern made on the site there is no type to choose.
	const settingsGroups: SettingsMenuGroup[] = useMemo( () => {
		const hasSiteSource = sources.some(
			( { value } ) => value === INSERTER_PATTERN_TYPES.user
		);
		return [
			{
				label: __( 'Source' ),
				options: sources,
				value: source,
				onChange: ( nextSource: string ) => {
					setSelectedSource( nextSource );
					if ( ! hasSyncedPatterns( nextSource ) ) {
						setSelectedType( ALL_TYPES );
					}
					setPage( 1 );
				},
			},
			{
				label: _x( 'Type', 'patterns' ),
				options: hasSiteSource
					? getTypeOptions().map( ( option ) => ( {
							...option,
							disabled: ! canChooseType,
						} ) )
					: [],
				value: type,
				onChange: ( nextType: string ) => {
					setSelectedType( nextType );
					setPage( 1 );
				},
			},
		];
	}, [ sources, source, canChooseType, type ] );

	const onChangeSearch = useCallback( ( value: string ) => {
		setSearch( value );
		setPage( 1 );
	}, [] );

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
					onClickPattern( pattern, pattern.blocks )
				}
				empty={ <InserterNoResults /> }
			>
				<Stack
					direction="row"
					align="center"
					gap="sm"
					className="block-editor-inserter__media-grid__search"
				>
					<MediaSearch
						label={ __( 'Search patterns' ) }
						defaultValue={ search }
						onChange={ onChangeSearch }
					/>
					<SettingsMenu groups={ settingsGroups } />
				</Stack>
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
