import {
	useCallback,
	useMemo,
	useEffect,
	useRef,
	useState,
} from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { useDebounce } from '@wordpress/compose';
import { Text } from '@wordpress/ui';
import { speak } from '@wordpress/a11y';
import BlockPatternsList from '../../block-patterns-list';
import useInsertionPoint from '../hooks/use-insertion-point';
import usePatternsState from '../hooks/use-patterns-state';
import { searchItems } from '../../../utils/search-ranking';
import BlockPatternsPaging from '../../block-patterns-paging';
import usePatternsPaging from '../hooks/use-patterns-paging';
import {
	INSERTER_PATTERN_TYPES,
	allPatternsCategory,
	sitePatternsCategory,
	starterPatternsCategory,
} from '../block-patterns-tab/utils';
import type { BlockPattern } from '../../../store/types';
import type { InsertPattern, PatternListProps } from '../types';

function PatternList( {
	searchValue,
	selectedCategory,
	patternCategories,
	rootClientId,
	insertionIndex,
	onModalClose,
}: PatternListProps ) {
	const container = useRef< HTMLDivElement >( null );
	const debouncedSpeak = useDebounce( speak, 500 );
	const [ destinationRootClientId, onInsertBlocks ] = useInsertionPoint( {
		rootClientId,
		insertionIndex,
		// POC: with an explicit position, insert exactly there. Otherwise an
		// empty paragraph that happens to be selected would be replaced.
		isAppender: insertionIndex !== undefined,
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
	const [ patterns, , onClickPattern ] = usePatternsState(
		onInsertPattern,
		destinationRootClientId,
		selectedCategory
	);

	const registeredPatternCategories = useMemo(
		() =>
			patternCategories.map(
				( patternCategory ) => patternCategory.name
			),
		[ patternCategories ]
	);

	const filteredBlockPatterns = useMemo( () => {
		const filteredPatterns = patterns.filter( ( pattern: BlockPattern ) => {
			if ( selectedCategory === allPatternsCategory.name ) {
				return true;
			}
			if (
				selectedCategory === sitePatternsCategory.name &&
				pattern.type === INSERTER_PATTERN_TYPES.user
			) {
				return true;
			}
			if (
				selectedCategory === starterPatternsCategory.name &&
				pattern.blockTypes?.includes( 'core/post-content' )
			) {
				return true;
			}
			if ( selectedCategory === 'uncategorized' ) {
				const hasKnownCategory =
					pattern.categories?.some( ( category ) =>
						// A category can also be a numeric user category.
						(
							registeredPatternCategories as Array<
								string | number
							>
						 ).includes( category )
					) ?? false;

				return ! pattern.categories?.length || ! hasKnownCategory;
			}

			return pattern.categories?.includes( selectedCategory );
		} );

		if ( ! searchValue ) {
			return filteredPatterns;
		}

		return searchItems( filteredPatterns, searchValue );
	}, [
		searchValue,
		patterns,
		selectedCategory,
		registeredPatternCategories,
	] );

	// Announce search results on change.
	useEffect( () => {
		if ( ! searchValue ) {
			return;
		}
		const count = filteredBlockPatterns.length;
		const resultsFoundMessage = sprintf(
			/* translators: %d: number of results. */
			_n( '%d result found.', '%d results found.', count ),
			count
		);
		debouncedSpeak( resultsFoundMessage );
	}, [ searchValue, debouncedSpeak, filteredBlockPatterns.length ] );

	const pagingProps = usePatternsPaging(
		filteredBlockPatterns,
		selectedCategory,
		container
	);

	// Reset page when search value changes.
	const [ previousSearchValue, setPreviousSearchValue ] =
		useState( searchValue );
	if ( searchValue !== previousSearchValue ) {
		setPreviousSearchValue( searchValue );
		pagingProps.changePage( 1 );
	}

	const hasItems = !! filteredBlockPatterns?.length;
	return (
		<div
			className="block-editor-block-patterns-explorer__list"
			ref={ container }
		>
			{ hasItems ? (
				<>
					<BlockPatternsList
						blockPatterns={ pagingProps.categoryPatterns }
						onClickPattern={ ( pattern, blocks ) => {
							onClickPattern( pattern, blocks );
							onModalClose();
						} }
						isDraggable={ false }
					/>
					<BlockPatternsPaging { ...pagingProps } />
				</>
			) : (
				<Text
					render={ <p /> }
					className="block-editor-block-patterns-explorer__no-results"
				>
					{ __( 'No results found.' ) }
				</Text>
			) }
		</div>
	);
}

export default PatternList;
