import type { CSSProperties } from 'react';
import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { useDebounce } from '@wordpress/compose';
import type { View } from '@wordpress/dataviews';
import {
	// eslint-disable-next-line @wordpress/use-recommended-components -- Intentional early adoption of the design system's Dialog, at its full size.
	Dialog,
	Tabs,
} from '@wordpress/ui';
import PatternExplorerSidebar from './pattern-explorer-sidebar';
import PatternList from './pattern-list';
import useInsertionPoint from '../hooks/use-insertion-point';
import usePatternsState from '../hooks/use-patterns-state';
import { searchItems } from '../../../utils/search-ranking';
import { getBlocksForCategory } from '../block-patterns-tab/pattern-card';
import {
	allPatternsCategory,
	getCategoriesBySource,
	getCategoriesWithPatterns,
	getPatternSourceOptions,
	isPatternInCategory,
	isPatternInSource,
	isSiteSource,
} from '../block-patterns-tab/utils';
import type { BlockPattern } from '../../../store/types';
import type { InsertPattern, PatternsExplorerProps } from '../types';

// How many patterns a page has. A number that fills the rows of two, three
// or four columns, which are what the sizes of the previews leave on a laptop.
const PATTERNS_PER_PAGE = 24;

// The view the explorer opens with: a grid whose previews take the size
// DataViews gives them by default, which leaves three columns on a laptop,
// on its first page.
const INITIAL_VIEW: View = {
	type: 'grid',
	page: 1,
	perPage: PATTERNS_PER_PAGE,
	search: '',
	filters: [],
	fields: [],
	titleField: 'title',
	mediaField: 'preview',
	descriptionField: 'description',
	showTitle: true,
	showMedia: true,
	showDescription: true,
	layout: {},
};

type Filters = NonNullable< View[ 'filters' ] >;

const NO_FILTERS: Filters = [];

/**
 * The patterns explorer: every pattern that can be inserted, to browse with
 * room. On the left, a select for the source and the categories, which are
 * always in view. On the right, the patterns of the selection as one DataViews
 * view, with its search, its filter, the size of its previews and its pages.
 *
 * Everything listed is what is registered: the patterns and the categories
 * that themes and plugins add reach the explorer with no further work.
 */
function PatternsExplorer( {
	initialCategory,
	patternCategories,
	rootClientId,
	onModalClose,
}: PatternsExplorerProps ) {
	// What was last picked on the left. What is shown is worked out below,
	// since a selection can stop being available. Without a source or a
	// category, the patterns of all of them show, which is how the explorer
	// opens.
	const [ selectedSource, setSelectedSource ] = useState< string >();
	const [ selectedCategory, setSelectedCategory ] = useState<
		string | undefined
	>( initialCategory?.name );
	// What the content area keeps: the search, the filter, the size of the
	// previews and the page.
	const [ selectedView, setSelectedView ] = useState< View >( INITIAL_VIEW );
	const search = selectedView.search ?? '';

	const [ destinationRootClientId, onInsertBlocks ] = useInsertionPoint( {
		rootClientId,
		shouldFocusBlock: true,
	} );
	const onInsertPattern: InsertPattern = useCallback(
		( blocks, patternName, shouldForceFocusBlock, _rootClientId ) => {
			onInsertBlocks(
				blocks,
				{ patternName },
				shouldForceFocusBlock,
				_rootClientId
			);
		},
		[ onInsertBlocks ]
	);
	const [ allPatterns, , onClickPattern ] = usePatternsState(
		onInsertPattern,
		destinationRootClientId
	);

	// The sources with patterns: one without patterns isn't offered.
	const sources = useMemo( () => {
		const bySource = getCategoriesBySource(
			allPatterns,
			patternCategories
		);
		return getPatternSourceOptions().filter( ( { value } ) =>
			bySource.has( value )
		);
	}, [ allPatterns, patternCategories ] );
	const source = sources.some( ( { value } ) => value === selectedSource )
		? selectedSource
		: undefined;

	const patternsInSource: BlockPattern[] = useMemo(
		() =>
			allPatterns.filter( ( pattern: BlockPattern ) =>
				isPatternInSource( pattern, source ?? 'all' )
			),
		[ allPatterns, source ]
	);

	// The categories of the source: one the source has no patterns in isn't
	// offered.
	const categories = useMemo(
		() => getCategoriesWithPatterns( patternsInSource, patternCategories ),
		[ patternsInSource, patternCategories ]
	);
	const category = categories.some(
		( { name } ) => name === selectedCategory
	)
		? selectedCategory
		: undefined;

	// Only the patterns made on the site can be synced, so the filter for
	// synced patterns is offered where they are the source, as in the
	// inserter's Patterns tab.
	const hasTypes = isSiteSource( source );
	const filters = hasTypes ? selectedView.filters : NO_FILTERS;
	const syncStatus = filters?.find(
		( filter ) => filter.field === 'syncStatus'
	)?.value;
	const view: View = useMemo(
		() => ( { ...selectedView, filters } ),
		[ selectedView, filters ]
	);

	// What the search and the filter leave of the source, in the order of the
	// search ranking. The numbers on the left count these, so that they tell
	// where the matches are.
	const foundInSource: BlockPattern[] = useMemo( () => {
		const filtered = syncStatus
			? patternsInSource.filter( ( pattern ) =>
					isPatternInSource( pattern, 'all', syncStatus )
				)
			: patternsInSource;
		return search ? searchItems( filtered, search ) : filtered;
	}, [ patternsInSource, syncStatus, search ] );
	// A pattern is listed under each of its categories, so the same pattern
	// can be reached from more than one of them.
	const patterns = useMemo(
		() =>
			foundInSource.filter( ( pattern ) =>
				isPatternInCategory( pattern, category, patternCategories )
			),
		[ foundInSource, category, patternCategories ]
	);

	// The categories as the tabs of the explorer. The first one stands for
	// all of them.
	const categoryItems = useMemo(
		() => [
			{
				value: allPatternsCategory.name,
				label: __( 'All categories' ),
				count: foundInSource.length,
			},
			...categories.map( ( { name, label } ) => ( {
				value: name,
				label,
				count: foundInSource.filter( ( pattern ) =>
					isPatternInCategory( pattern, name, patternCategories )
				).length,
			} ) ),
		],
		[ categories, foundInSource, patternCategories ]
	);
	const selectedTab = category ?? allPatternsCategory.name;

	// Whatever changes what is listed goes back to the first page. DataViews
	// does so for its own filters.
	const onChangeSource = ( nextSource: string | undefined ) => {
		setSelectedSource( nextSource );
		const patternsInNextSource = allPatterns.filter(
			( pattern: BlockPattern ) =>
				isPatternInSource( pattern, nextSource ?? 'all' )
		);
		// A category the next source has no patterns in is dropped for good,
		// so that it doesn't come back when another source is picked later.
		// The same goes for the filter.
		if (
			! patternsInNextSource.some( ( pattern: BlockPattern ) =>
				isPatternInCategory( pattern, category, patternCategories )
			)
		) {
			setSelectedCategory( undefined );
		}
		setSelectedView( ( current ) => ( {
			...current,
			filters: isSiteSource( nextSource ) ? current.filters : NO_FILTERS,
			page: 1,
		} ) );
	};
	const onChangeCategory = ( nextTab: string ) => {
		setSelectedCategory(
			nextTab === allPatternsCategory.name ? undefined : nextTab
		);
		setSelectedView( ( current ) => ( { ...current, page: 1 } ) );
	};
	// The search field reports what is typed once it settles, and once when
	// it shows, which changes nothing.
	const onChangeSearch = useCallback( ( nextSearch: string ) => {
		setSelectedView( ( current ) =>
			( current.search ?? '' ) === nextSearch
				? current
				: { ...current, search: nextSearch, page: 1 }
		);
	}, [] );

	// Tell screen readers how many patterns a search finds.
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

	return (
		<Tabs.Root
			className="block-editor-block-patterns-explorer"
			orientation="vertical"
			value={ selectedTab }
			onValueChange={ onChangeCategory }
		>
			<PatternExplorerSidebar
				sources={ sources }
				source={ source }
				onChangeSource={ onChangeSource }
				categories={ categoryItems }
			/>
			{ categoryItems.map( ( { value } ) => (
				// The panel opens on a search field, so it doesn't take the
				// focus itself.
				<Tabs.Panel
					key={ value }
					value={ value }
					tabIndex={ -1 }
					className="block-editor-block-patterns-explorer__panel"
				>
					{ value === selectedTab && (
						<PatternList
							patterns={ patterns }
							view={ view }
							onChangeView={ setSelectedView }
							onChangeSearch={ onChangeSearch }
							hasTypes={ hasTypes }
							onClickPattern={ ( pattern ) => {
								// The blocks keep the category they were
								// picked from.
								onClickPattern(
									pattern,
									getBlocksForCategory(
										pattern.blocks,
										category
									)
								);
								onModalClose();
							} }
						/>
					) }
				</Tabs.Panel>
			) ) }
		</Tabs.Root>
	);
}

function PatternsExplorerModal( {
	onModalClose,
	...restProps
}: PatternsExplorerProps ) {
	return (
		<Dialog.Root
			open
			onOpenChange={ ( open ) => {
				if ( ! open ) {
					onModalClose();
				}
			} }
		>
			<Dialog.Popup
				size="full"
				portal={
					<Dialog.Portal
						// The filters of DataViews open in the popovers of
						// `@wordpress/components`, which have to show above
						// the dialog.
						container={ document.body }
						style={
							{
								'--wp-ui-dialog-z-index': 99999,
							} as CSSProperties
						}
					/>
				}
			>
				<Dialog.Header>
					<Dialog.Title>{ __( 'Patterns' ) }</Dialog.Title>
					<Dialog.CloseIconButton />
				</Dialog.Header>
				<Dialog.Content className="block-editor-block-patterns-explorer__dialog-content">
					<PatternsExplorer
						onModalClose={ onModalClose }
						{ ...restProps }
					/>
				</Dialog.Content>
			</Dialog.Popup>
		</Dialog.Root>
	);
}

export default PatternsExplorerModal;
