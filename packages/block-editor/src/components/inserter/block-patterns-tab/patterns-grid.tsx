import type { ReactNode } from 'react';
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { useDebounce } from '@wordpress/compose';
import { DataViews } from '@wordpress/dataviews';
import { Tabs } from '@wordpress/ui';
import type { Field, View } from '@wordpress/dataviews';
import { searchItems } from '../../../utils/search-ranking';
import usePatternsState from '../hooks/use-patterns-state';
import MediaSearch from '../media-tab/media-search';
import InserterNoResults from '../no-results';
import {
	getBlocksForCategory,
	getPatternCardFields,
	getPatternTypeField,
} from './pattern-card';
import useEndlessList from './use-endless-list';
import {
	getCategoriesBySource,
	getCategoriesWithPatterns,
	getMainCategory,
	getPatternSourceOptions,
	isPatternInCategory,
	isPatternInSource,
	isSiteSource,
	sortByMainCategory,
	allPatternsCategory,
	INSERTER_PATTERN_TYPES,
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

// One column of previews, beside the list of categories. The grid derives its
// column count from the width of the whole view and this size, and the
// inserter is never wide enough for two at this size. The categories take the
// room the second column had.
const GRID_LAYOUT = { previewSize: 400 } as const;
const DEFAULT_LAYOUTS = { grid: { layout: GRID_LAYOUT } };

// Under "All", the patterns are in groups, one per category, whose header stays
// in view while its patterns are scrolled. The categories are always listed
// beside them, so a group needn't collapse to reach the next one. With a
// category selected there are no groups: its header would repeat the tab.
const GROUP_BY = {
	field: 'category',
	direction: 'asc',
	showLabel: false,
} as const;

type Filters = NonNullable< View[ 'filters' ] >;

const getFilterValue = ( filters: Filters | undefined, field: string ) =>
	filters?.find( ( filter ) => filter.field === field )?.value;

/**
 * The Patterns tab body, as one DataViews view: the search, the filters as
 * chips that are always shown, and under them the categories as a vertical
 * tab list beside the patterns of the selected one, in a single column. "All"
 * lists every pattern, in one group per category. The Media tab is the same view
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
	>( INSERTER_PATTERN_TYPES.theme );
	const [ selectedType, setSelectedType ] = useState< string >();
	// Without a category, the patterns of every category show: it is the
	// "All" of the list of categories this filter stands for.
	const [ selectedCategory, setSelectedCategory ] = useState< string >();

	const [ allPatterns, , onClickPattern ] = usePatternsState(
		onInsert,
		rootClientId
	);

	// The sources with patterns: one without patterns isn't offered, so that
	// choosing a source never leads to an empty list.
	const sources = useMemo( () => {
		const bySource = getCategoriesBySource( allPatterns, categories );
		return getPatternSourceOptions().filter( ( { value } ) =>
			bySource.has( value )
		);
	}, [ allPatterns, categories ] );
	const hasSources = sources.length > 1;

	// The default source is "Theme & Plugins". Where themes and plugins
	// bring no patterns it is the first source with patterns.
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

	const sourcePatterns = useMemo(
		() =>
			allPatterns.filter( ( pattern: BlockPattern ) =>
				isPatternInSource(
					pattern,
					source ?? 'all',
					syncStatus ?? 'all'
				)
			),
		[ allPatterns, source, syncStatus ]
	);

	// The categories to choose from are the ones the list of categories had:
	// those with patterns, "Uncategorized" included. Only the ones that the
	// source fills are offered, so that choosing a category never leads to an
	// empty list. The site's own patterns are a source here, so the category
	// that stood for them isn't offered again.
	const availableCategories = useMemo(
		() => getCategoriesWithPatterns( sourcePatterns, categories ),
		[ sourcePatterns, categories ]
	);
	// The tabs: "All" first, as in the list of categories on trunk, then
	// every category the source fills.
	const categoryTabs = useMemo(
		() => [
			{
				value: allPatternsCategory.name,
				label: allPatternsCategory.label,
			},
			...availableCategories.map( ( { name, label } ) => ( {
				value: name,
				label,
			} ) ),
		],
		[ availableCategories ]
	);
	const category = availableCategories.find(
		( { name } ) => name === selectedCategory
	);

	// The category a pattern is listed under, which names its group. With a
	// category selected it is that one for every pattern: a pattern that is
	// in several categories would count as of another one otherwise.
	const getListedCategory = useCallback(
		( pattern: BlockPattern ) =>
			category ?? getMainCategory( pattern, categories ),
		[ category, categories ]
	);

	// The view only shows what it is given: the filtering keeps the rules and
	// the search ranking the inserter already had for patterns. The matches
	// are listed category by category, with no pages, which would split the
	// groups.
	const patterns = useMemo( () => {
		if ( ! category ) {
			return sortByMainCategory(
				search ? searchItems( sourcePatterns, search ) : sourcePatterns,
				categories
			);
		}
		const inCategory = sourcePatterns.filter( ( pattern ) =>
			isPatternInCategory( pattern, category.name, categories )
		);
		return search ? searchItems( inCategory, search ) : inCategory;
	}, [ sourcePatterns, category, categories, search ] );

	// The list is endless: it starts with the first patterns and takes more
	// as its end is scrolled close. It starts again whenever the results
	// change.
	const visiblePatterns = useEndlessList(
		patterns,
		panelRef,
		PATTERNS_PER_BATCH,
		[ source, syncStatus, category?.name, search ].join( '|' )
	);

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
			// The tab has little room, so the name of a pattern is a tooltip
			// of its preview, as in the list this grid replaces. The card
			// still takes its name from the title.
			showTitle: false,
			showMedia: true,
			showDescription: true,
			layout: GRID_LAYOUT,
			groupBy: category ? undefined : GROUP_BY,
		} ),
		[
			visiblePatterns.length,
			search,
			hasSources,
			source,
			category,
			syncStatus,
		]
	);

	const fields: Field< BlockPattern >[] = useMemo(
		() => [
			...getPatternCardFields( {
				getCategory: ( pattern ) => getListedCategory( pattern ).name,
				isDraggable: true,
				showTitleAsTooltip: true,
			} ),
			{
				// What the patterns are grouped by. A group is named after
				// the value of its field, so the value is the label of the
				// category.
				id: 'category',
				label: __( 'Category' ),
				type: 'text',
				getValue: ( { item } ) => getListedCategory( item ).label,
				enableSorting: false,
				enableGlobalSearch: false,
				filterBy: false,
			},
			// The source and the type are primary filters: their chips are
			// always shown, in this order, so no filter toggle is needed. The
			// category is the tab list beside the patterns, not a chip. The
			// filtering itself happens above.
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
			getPatternTypeField( hasTypes ),
		],
		[ getListedCategory, sources, hasSources, hasTypes ]
	);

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
	// control of the tab, the category is the tab list, and there is a single
	// page. Resetting the source from its chip shows the patterns of every
	// source.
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

	// The selected tab. "All" stands for no category, and is also where the
	// tabs go back to when the selected category has no patterns in the
	// source that is chosen next.
	const selectedTab = category?.name ?? allPatternsCategory.name;
	const onChangeTab = useCallback( ( nextTab: string ) => {
		setSelectedCategory(
			nextTab === allPatternsCategory.name ? undefined : nextTab
		);
	}, [] );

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
				onClickItem={ ( pattern ) => {
					onClickPattern(
						pattern,
						getBlocksForCategory(
							pattern.blocks,
							getListedCategory( pattern ).name
						)
					);
				} }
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
				{ /*
				 * The categories are a vertical tab list beside the patterns,
				 * always in view, so moving from one to the next takes a
				 * single click, as in the list of categories on trunk. The
				 * patterns of the selected one are a single column.
				 */ }
				<Tabs.Root
					className="block-editor-inserter__patterns-browser"
					orientation="vertical"
					value={ selectedTab }
					onValueChange={ onChangeTab }
				>
					{ /*
					 * The list is as tall as its tabs, which grow to fill it:
					 * the column scrolls a long list, rather than stretching
					 * the list to its own height.
					 */ }
					<div className="block-editor-inserter__patterns-categories">
						<Tabs.List aria-label={ __( 'Pattern categories' ) }>
							{ categoryTabs.map( ( { value, label } ) => (
								<Tabs.Tab key={ value } value={ value }>
									{ label }
								</Tabs.Tab>
							) ) }
						</Tabs.List>
					</div>
					{ categoryTabs.map( ( { value } ) => (
						// The panel holds the patterns, which take the focus
						// themselves, so it doesn't.
						<Tabs.Panel
							key={ value }
							value={ value }
							tabIndex={ -1 }
							className="block-editor-inserter__patterns-category-panel"
						>
							{ value === selectedTab && (
								<DataViews.Layout className="block-editor-inserter__media-grid" />
							) }
						</Tabs.Panel>
					) ) }
				</Tabs.Root>
				{ !! footer && (
					<div className="block-editor-inserter__media-grid__footer">
						{ footer }
					</div>
				) }
			</DataViews>
		</div>
	);
}
