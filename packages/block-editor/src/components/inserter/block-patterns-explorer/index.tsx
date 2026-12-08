import { Modal } from '@wordpress/components';
import { useCallback, useEffect, useMemo, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { useDebounce } from '@wordpress/compose';
import PatternExplorerSidebar from './pattern-explorer-sidebar';
import PatternList from './pattern-list';
import useInsertionPoint from '../hooks/use-insertion-point';
import usePatternsState from '../hooks/use-patterns-state';
import { searchItems } from '../../../utils/search-ranking';
import { getBlocksForCategory } from '../block-patterns-tab/pattern-card';
import {
	getCategoriesBySource,
	getCategoriesWithPatterns,
	getPatternSourceOptions,
	isPatternInCategory,
	isPatternInSource,
} from '../block-patterns-tab/utils';
import type { BlockPattern } from '../../../store/types';
import type { InsertPattern, PatternsExplorerProps } from '../types';

/**
 * The patterns explorer: every pattern that can be inserted, to browse with
 * room. On the left, the sources and the categories, each a group that is
 * always in view. On the right, a search and the patterns of the selection.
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
	const [ search, setSearch ] = useState( '' );
	// What was last picked on the left. What is shown is worked out below,
	// since a selection can stop being available. Without a source or a
	// category, the patterns of all of them show, which is how the explorer
	// opens.
	const [ selectedSource, setSelectedSource ] = useState< string >();
	const [ selectedCategory, setSelectedCategory ] = useState<
		string | undefined
	>( initialCategory?.name );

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

	// What the search finds, in the order of its ranking. The numbers on the
	// left count these, so that they tell where the matches are.
	const foundPatterns: BlockPattern[] = useMemo(
		() => ( search ? searchItems( allPatterns, search ) : allPatterns ),
		[ allPatterns, search ]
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

	// The categories of the source: one the source has no patterns in isn't
	// offered.
	const categories = useMemo(
		() =>
			getCategoriesWithPatterns(
				allPatterns.filter( ( pattern: BlockPattern ) =>
					isPatternInSource( pattern, source ?? 'all' )
				),
				patternCategories
			),
		[ allPatterns, source, patternCategories ]
	);
	const category = categories.some(
		( { name } ) => name === selectedCategory
	)
		? selectedCategory
		: undefined;

	// A category the next source has no patterns in is dropped for good, so
	// that it doesn't come back when another source is picked later.
	const onChangeSource = ( nextSource: string | undefined ) => {
		setSelectedSource( nextSource );
		const isCategoryInNextSource = allPatterns.some(
			( pattern: BlockPattern ) =>
				isPatternInSource( pattern, nextSource ?? 'all' ) &&
				isPatternInCategory( pattern, category, patternCategories )
		);
		if ( ! isCategoryInNextSource ) {
			setSelectedCategory( undefined );
		}
	};

	const foundInSource = useMemo(
		() =>
			foundPatterns.filter( ( pattern ) =>
				isPatternInSource( pattern, source ?? 'all' )
			),
		[ foundPatterns, source ]
	);
	// A pattern is listed under each of its categories, so the same pattern
	// can be reached from more than one of them.
	const patterns = useMemo(
		() =>
			foundInSource.filter( ( pattern ) =>
				isPatternInCategory( pattern, category, patternCategories )
			),
		[ foundInSource, category, patternCategories ]
	);

	const sourceItems = useMemo(
		() => [
			{
				value: undefined,
				label: __( 'All sources' ),
				count: foundPatterns.length,
			},
			...sources.map( ( { value, label } ) => ( {
				value,
				label,
				count: foundPatterns.filter( ( pattern ) =>
					isPatternInSource( pattern, value )
				).length,
			} ) ),
		],
		[ sources, foundPatterns ]
	);
	const categoryItems = useMemo(
		() => [
			{
				value: undefined,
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
		<div className="block-editor-block-patterns-explorer">
			<PatternExplorerSidebar
				sources={ sourceItems }
				source={ source }
				onChangeSource={ onChangeSource }
				categories={ categoryItems }
				category={ category }
				onChangeCategory={ setSelectedCategory }
			/>
			<PatternList
				patterns={ patterns }
				search={ search }
				onChangeSearch={ setSearch }
				resetKey={ [ source, category, search ].join( '|' ) }
				onClickPattern={ ( pattern ) => {
					// The blocks keep the category they were picked from.
					onClickPattern(
						pattern,
						getBlocksForCategory( pattern.blocks, category )
					);
					onModalClose();
				} }
			/>
		</div>
	);
}

function PatternsExplorerModal( {
	onModalClose,
	...restProps
}: PatternsExplorerProps ) {
	return (
		<Modal
			title={ __( 'Patterns' ) }
			onRequestClose={ onModalClose }
			isFullScreen
		>
			<PatternsExplorer onModalClose={ onModalClose } { ...restProps } />
		</Modal>
	);
}

export default PatternsExplorerModal;
