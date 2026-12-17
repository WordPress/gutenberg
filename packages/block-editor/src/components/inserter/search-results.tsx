import type { ReactNode } from 'react';
import { useCallback, useMemo, useEffect, useState } from '@wordpress/element';
import { __, _n, sprintf } from '@wordpress/i18n';
import { Button as WCButton } from '@wordpress/components';
import { VisuallyHidden } from '@wordpress/ui';
import { useDebounce, useAsyncList } from '@wordpress/compose';
import { speak } from '@wordpress/a11y';
import { useSelect } from '@wordpress/data';
import BlockTypesList from '../block-types-list';
import BlockPatternsList from '../block-patterns-list';
import __unstableInserterMenuExtension from '../inserter-menu-extension';
import InserterPanel from './panel';
import InserterNoResults from './no-results';
import useInsertionPoint from './hooks/use-insertion-point';
import usePatternsState from './hooks/use-patterns-state';
import useBlockTypesState from './hooks/use-block-types-state';
import { searchBlockItems } from './search-items';
import { searchItems } from '../../utils/search-ranking';
import InserterListbox from '../inserter-listbox';
import { orderBy } from '../../utils/sorting';
import { orderInserterBlockItems } from '../../utils/order-inserter-block-items';
import { store as blockEditorStore } from '../../store';
import type { InsertPattern, InserterSearchResultsProps } from './types';

const INITIAL_INSERTER_RESULTS = 9;
/**
 * Shared reference to an empty array for cases where it is important to avoid
 * returning a new array reference on every invocation and rerendering the component.
 */
const EMPTY_ARRAY: string[] = [];

function InserterSearchResults( {
	filterValue,
	onSelect,
	onHover,
	onHoverPattern,
	rootClientId,
	clientId,
	isAppender,
	__experimentalInsertionIndex,
	maxBlockPatterns,
	maxBlockTypes,
	showBlockDirectory = false,
	isDraggable = true,
	shouldFocusBlock = true,
	prioritizePatterns,
	initialBlockPatterns,
	showTitles = false,
	selectBlockOnInsert,
	isQuick,
}: InserterSearchResultsProps ) {
	const debouncedSpeak = useDebounce( speak, 500 );

	const { prioritizedBlocks } = useSelect(
		( select ) => {
			const blockListSettings =
				select( blockEditorStore ).getBlockListSettings( rootClientId );

			return {
				prioritizedBlocks:
					blockListSettings?.prioritizedInserterBlocks || EMPTY_ARRAY,
			};
		},
		[ rootClientId ]
	);

	const [ destinationRootClientId, onInsertBlocks ] = useInsertionPoint( {
		onSelect,
		rootClientId,
		clientId,
		isAppender,
		insertionIndex: __experimentalInsertionIndex,
		shouldFocusBlock,
		selectBlockOnInsert,
	} );
	const [
		blockTypes,
		blockTypeCategories,
		blockTypeCollections,
		onSelectBlockType,
	] = useBlockTypesState( destinationRootClientId, onInsertBlocks, isQuick );
	const onInsertPattern: InsertPattern = useCallback(
		( blocks, patternName, ...args ) =>
			onInsertBlocks( blocks, { patternName }, ...args ),
		[ onInsertBlocks ]
	);
	const [ patterns, , onClickPattern ] = usePatternsState(
		onInsertPattern,
		destinationRootClientId,
		undefined,
		isQuick
	);

	const filteredBlockPatterns = useMemo( () => {
		if ( maxBlockPatterns === 0 ) {
			return [];
		}
		const results = searchItems( patterns, filterValue );
		return maxBlockPatterns !== undefined
			? results.slice( 0, maxBlockPatterns )
			: results;
	}, [ filterValue, patterns, maxBlockPatterns ] );

	// The rest of the patterns show for the search they were asked for in, and
	// not for the next one.
	const [ expandedFilterValue, setExpandedFilterValue ] =
		useState< string >();
	const isShowingAllPatterns = expandedFilterValue === filterValue;
	const hasMorePatterns =
		initialBlockPatterns !== undefined &&
		filteredBlockPatterns.length > initialBlockPatterns;
	const shownBlockPatterns = useMemo(
		() =>
			hasMorePatterns && ! isShowingAllPatterns
				? filteredBlockPatterns.slice( 0, initialBlockPatterns )
				: filteredBlockPatterns,
		[
			filteredBlockPatterns,
			hasMorePatterns,
			isShowingAllPatterns,
			initialBlockPatterns,
		]
	);

	const filteredBlockTypes = useMemo( () => {
		if ( maxBlockTypes === 0 ) {
			return [];
		}
		const nonPatternBlockTypes = blockTypes.filter(
			( blockType ) => blockType.name !== 'core/block'
		);
		let orderedItems = orderBy( nonPatternBlockTypes, 'frecency', 'desc' );

		if ( ! filterValue && prioritizedBlocks.length ) {
			orderedItems = orderInserterBlockItems(
				orderedItems,
				prioritizedBlocks
			);
		}

		const results = searchBlockItems(
			orderedItems,
			blockTypeCategories,
			blockTypeCollections,
			filterValue
		);

		return maxBlockTypes !== undefined
			? results.slice( 0, maxBlockTypes )
			: results;
	}, [
		filterValue,
		blockTypes,
		blockTypeCategories,
		blockTypeCollections,
		maxBlockTypes,
		prioritizedBlocks,
	] );

	// Announce search results on change.
	useEffect( () => {
		if ( ! filterValue ) {
			return;
		}
		const count = filteredBlockTypes.length + filteredBlockPatterns.length;
		const resultsFoundMessage = sprintf(
			/* translators: %d: number of results. */
			_n( '%d result found.', '%d results found.', count ),
			count
		);
		debouncedSpeak( resultsFoundMessage );
	}, [
		filterValue,
		debouncedSpeak,
		filteredBlockTypes,
		filteredBlockPatterns,
	] );

	const currentShownBlockTypes = useAsyncList( filteredBlockTypes, {
		step: INITIAL_INSERTER_RESULTS,
	} );

	const hasItems =
		filteredBlockTypes.length > 0 || filteredBlockPatterns.length > 0;

	const getTitle = ( title: string ) =>
		showTitles ? title : <VisuallyHidden>{ title }</VisuallyHidden>;

	const blocksUI = !! filteredBlockTypes.length && (
		<InserterPanel title={ getTitle( __( 'Blocks' ) ) }>
			<BlockTypesList
				items={ currentShownBlockTypes }
				onSelect={ onSelectBlockType }
				onHover={ onHover }
				label={ __( 'Blocks' ) }
				isDraggable={ isDraggable }
			/>
		</InserterPanel>
	);

	const patternsUI = !! filteredBlockPatterns.length && (
		<InserterPanel title={ getTitle( __( 'Patterns' ) ) }>
			<div className="block-editor-inserter__quick-inserter-patterns">
				<BlockPatternsList
					blockPatterns={ shownBlockPatterns }
					onClickPattern={ onClickPattern }
					onHover={ onHoverPattern }
					isDraggable={ isDraggable }
				/>
			</div>
			{ hasMorePatterns && (
				<WCButton
					className="block-editor-inserter__search-results-toggle"
					__next40pxDefaultSize
					variant="secondary"
					onClick={ () =>
						setExpandedFilterValue(
							isShowingAllPatterns ? undefined : filterValue
						)
					}
				>
					{ isShowingAllPatterns
						? __( 'Show fewer patterns' )
						: sprintf(
								/* translators: %d: number of patterns found. */
								__( 'Show all %d patterns' ),
								filteredBlockPatterns.length
							) }
				</WCButton>
			) }
		</InserterPanel>
	);

	return (
		<InserterListbox>
			{ showTitles && ! hasItems && (
				<div className="block-editor-inserter__panel-header">
					<h2 className="block-editor-inserter__panel-title">
						{ __( 'Blocks and patterns' ) }
					</h2>
				</div>
			) }

			{ ! showBlockDirectory && ! hasItems && <InserterNoResults /> }

			{ prioritizePatterns ? patternsUI : blocksUI }

			{ ! showTitles &&
				!! filteredBlockTypes.length &&
				!! filteredBlockPatterns.length && (
					<div className="block-editor-inserter__quick-inserter-separator" />
				) }

			{ prioritizePatterns ? blocksUI : patternsUI }

			{ showBlockDirectory && (
				<__unstableInserterMenuExtension.Slot
					fillProps={ {
						onSelect: onSelectBlockType,
						onHover,
						filterValue,
						hasItems,
						rootClientId: destinationRootClientId,
					} }
				>
					{ ( fills ) => {
						// The slot passes its fills as an array.
						if ( ( fills as ReactNode[] ).length ) {
							return fills;
						}
						if ( ! hasItems ) {
							return <InserterNoResults />;
						}
						return null;
					} }
				</__unstableInserterMenuExtension.Slot>
			) }
		</InserterListbox>
	);
}

export default InserterSearchResults;
