import clsx from 'clsx';
import type { ForwardedRef } from 'react';
import type { Block } from '@wordpress/blocks';
import {
	forwardRef,
	useState,
	useCallback,
	useMemo,
	useRef,
	useLayoutEffect,
} from '@wordpress/element';
import {
	Button,
	SearchControl,
	Popover as WCPopover,
} from '@wordpress/components';
import { VisuallyHidden } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { closeSmall } from '@wordpress/icons';
import { useDebouncedInput, useViewportMatch } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import Tips from './tips';
import InserterPreviewPanel from './preview-panel';
import BlockTypesTab from './block-types-tab';
import BlockPatternsTab from './block-patterns-tab';
import { PatternCategoryPreviews } from './block-patterns-tab/pattern-category-previews';
import { MediaTab } from './media-tab';
import type { MediaSelection } from './media-tab';
import InserterSearchResults from './search-results';
import useInsertionPoint from './hooks/use-insertion-point';
import { store as blockEditorStore } from '../../store';
import {
	reusableBlocksSelectKey,
	selectBlockPatternsKey,
} from '../../store/private-keys';
import TabbedSidebar from '../tabbed-sidebar';
import { useZoomOut } from '../../hooks/use-zoom-out';
import { unlock } from '../../lock-unlock';
import type { InserterItem } from '../../store/types';
import type { InserterMenuProps, PatternCategory } from './types';

const NOOP = () => {};

// Few enough for the other kinds of content a search finds to be within reach.
const INITIAL_PATTERN_RESULTS = 6;

function InserterMenu(
	{
		rootClientId,
		clientId,
		isAppender,
		__experimentalInsertionIndex,
		onSelect,
		showInserterHelpPanel,
		showMostUsedBlocks,
		__experimentalFilterValue = '',
		shouldFocusBlock = true,
		onPatternCategorySelection,
		onClose,
		__experimentalInitialTab,
		__experimentalInitialCategory,
	}: InserterMenuProps,
	ref: ForwardedRef< HTMLDivElement >
) {
	const {
		isZoomOutMode,
		hasSectionRootClientId,
		hasPatternSource,
		hasMediaCategories,
	} = useSelect( ( select ) => {
		const {
			isZoomOut,
			getSectionRootClientId,
			getSettings,
			getInserterMediaCategories,
		} = unlock( select( blockEditorStore ) );
		const settings = getSettings();

		return {
			isZoomOutMode: isZoomOut(),
			hasSectionRootClientId: !! getSectionRootClientId(),
			// Checks for a source of patterns rather than for loaded patterns,
			// so the tab does not appear late while they are fetched.
			hasPatternSource:
				!! settings[ selectBlockPatternsKey ] ||
				!! settings[ reusableBlocksSelectKey ] ||
				!! settings.__experimentalBlockPatterns?.length ||
				!! settings.__experimentalReusableBlocks?.length,
			hasMediaCategories: !! getInserterMediaCategories()?.length,
		};
	}, [] );

	const [ filterValue, setFilterValue, delayedFilterValue ] =
		useDebouncedInput( __experimentalFilterValue );
	const [ hoveredItem, setHoveredItem ] = useState< InserterItem | null >(
		null
	);
	const [ selectedPatternCategory, setSelectedPatternCategory ] = useState<
		PatternCategory | null | undefined
	>( __experimentalInitialCategory );
	const [ patternFilter, setPatternFilter ] = useState< string | undefined >(
		'all'
	);
	const [ mediaSelection, setMediaSelection ] = useState< MediaSelection >(
		{}
	);
	const isLargeViewport = useViewportMatch( 'large' );
	const isMobileViewport = useViewportMatch( 'medium', '<' );
	const maybeCloseInserter = isMobileViewport ? onClose : NOOP;

	function getInitialTab() {
		if ( __experimentalInitialTab ) {
			return __experimentalInitialTab;
		}

		if ( isZoomOutMode ) {
			return 'patterns';
		}

		return 'blocks';
	}
	const [ selectedTab, setSelectedTab ] = useState( getInitialTab() );

	const shouldUseZoomOut =
		hasSectionRootClientId &&
		( selectedTab === 'patterns' || selectedTab === 'media' );

	useZoomOut( shouldUseZoomOut && isLargeViewport );

	const [ destinationRootClientId, onInsertBlocks, onToggleInsertionPoint ] =
		useInsertionPoint( {
			rootClientId,
			clientId,
			isAppender,
			insertionIndex: __experimentalInsertionIndex,
			shouldFocusBlock,
		} );
	const { hideInsertionPoint } = useDispatch( blockEditorStore );
	const blockTypesTabRef = useRef< HTMLDivElement >( null );

	const onInsert = useCallback(
		(
			blocks: Block | Block[],
			meta?: Record< string, unknown > | null,
			shouldForceFocusBlock?: boolean,
			_rootClientId?: string | null
		) => {
			// The cue points at a position that no longer exists once the
			// blocks are inserted, so clear it regardless of what showed it.
			hideInsertionPoint();
			onInsertBlocks(
				blocks,
				meta,
				shouldForceFocusBlock,
				_rootClientId
			);
			onSelect( blocks );
			// @ts-expect-error Bug: this throws on mobile without `onClose`.
			maybeCloseInserter();

			// Check for focus loss due to filtering blocks by selected block type
			if ( ! shouldFocusBlock ) {
				window.requestAnimationFrame( () => {
					// Null when the inserter closed before this frame.
					const tab = blockTypesTabRef.current;
					// Focus moved elsewhere, e.g. into the canvas, is not lost.
					if (
						tab &&
						tab.ownerDocument.activeElement ===
							tab.ownerDocument.body
					) {
						// There has been a focus loss, so focus the first button in the block types tab
						// @ts-expect-error Bug: the tab has no button when it shows no results.
						tab.querySelector( 'button' ).focus();
					}
				} );
			}
		},
		[
			hideInsertionPoint,
			onInsertBlocks,
			maybeCloseInserter,
			onSelect,
			shouldFocusBlock,
		]
	);

	const onInsertPattern = useCallback(
		(
			blocks: Block | Block[],
			// The patterns state passes the pattern name in place of the meta.
			patternName?: string | Record< string, unknown > | null,
			...args: [
				shouldForceFocusBlock?: boolean,
				rootClientId?: string | null,
			]
		) => {
			hideInsertionPoint();
			onInsertBlocks( blocks, { patternName }, ...args );
			onSelect();
			// @ts-expect-error Bug: this throws on mobile without `onClose`.
			maybeCloseInserter();
		},
		[ hideInsertionPoint, onInsertBlocks, maybeCloseInserter, onSelect ]
	);

	const onHover = useCallback(
		( item: InserterItem | null ) => {
			onToggleInsertionPoint( item );
			setHoveredItem( item );
		},
		[ onToggleInsertionPoint, setHoveredItem ]
	);

	const onClickPatternCategory = useCallback(
		( patternCategory: PatternCategory | undefined, filter?: string ) => {
			setSelectedPatternCategory( patternCategory );
			setPatternFilter( filter );
			onPatternCategorySelection?.();
		},
		[ setSelectedPatternCategory, onPatternCategorySelection ]
	);

	const showPatternPanel =
		selectedTab === 'patterns' &&
		! delayedFilterValue &&
		!! selectedPatternCategory;

	const blocksTab = useMemo( () => {
		return (
			<>
				<div className="block-editor-inserter__block-list">
					<BlockTypesTab
						ref={ blockTypesTabRef }
						rootClientId={ destinationRootClientId }
						onInsert={ onInsert }
						onHover={ onHover }
						showMostUsedBlocks={ showMostUsedBlocks }
					/>
				</div>
				{ showInserterHelpPanel && (
					<div className="block-editor-inserter__tips">
						<VisuallyHidden render={ <h2 /> }>
							{ __( 'A tip for using the block editor' ) }
						</VisuallyHidden>
						<Tips />
					</div>
				) }
			</>
		);
	}, [
		destinationRootClientId,
		onInsert,
		onHover,
		showMostUsedBlocks,
		showInserterHelpPanel,
	] );

	const patternsTab = useMemo( () => {
		return (
			<BlockPatternsTab
				rootClientId={ destinationRootClientId }
				onInsert={ onInsertPattern }
				onSelectCategory={ onClickPatternCategory }
				selectedCategory={ selectedPatternCategory }
			>
				{ showPatternPanel && (
					<PatternCategoryPreviews
						rootClientId={ destinationRootClientId }
						onInsert={ onInsertPattern }
						// The panel shows only with a category selected.
						category={ selectedPatternCategory as PatternCategory }
						// @ts-expect-error The previews ignore `patternFilter`.
						patternFilter={ patternFilter }
						showTitlesAsTooltip
					/>
				) }
			</BlockPatternsTab>
		);
	}, [
		destinationRootClientId,
		onInsertPattern,
		onClickPatternCategory,
		patternFilter,
		selectedPatternCategory,
		showPatternPanel,
	] );

	const mediaTab = useMemo( () => {
		return (
			<MediaTab
				rootClientId={ destinationRootClientId }
				selection={ mediaSelection }
				onChangeSelection={ setMediaSelection }
				onInsert={ onInsert }
			/>
		);
	}, [ destinationRootClientId, mediaSelection, onInsert ] );

	// The inserter has one search for everything it offers. What the open tab
	// holds comes first.
	const searchResults = useMemo( () => {
		if ( ! delayedFilterValue ) {
			return null;
		}
		const mediaResults = hasMediaCategories && (
			<MediaTab
				title={
					<div className="block-editor-inserter__panel-header">
						<h2 className="block-editor-inserter__panel-title">
							{ __( 'Media' ) }
						</h2>
					</div>
				}
				rootClientId={ destinationRootClientId }
				search={ delayedFilterValue }
				selection={ mediaSelection }
				onChangeSelection={ setMediaSelection }
				onInsert={ onInsert }
			/>
		);
		return (
			<div className="block-editor-inserter__search-results">
				{ selectedTab === 'media' && mediaResults }
				<InserterSearchResults
					filterValue={ delayedFilterValue }
					onSelect={ onSelect }
					onHover={ onHover }
					rootClientId={ rootClientId }
					clientId={ clientId }
					isAppender={ isAppender }
					__experimentalInsertionIndex={
						__experimentalInsertionIndex
					}
					showBlockDirectory
					shouldFocusBlock={ shouldFocusBlock }
					prioritizePatterns={ selectedTab === 'patterns' }
					initialBlockPatterns={ INITIAL_PATTERN_RESULTS }
					showTitles
				/>
				{ selectedTab !== 'media' && mediaResults }
			</div>
		);
	}, [
		delayedFilterValue,
		hasMediaCategories,
		destinationRootClientId,
		mediaSelection,
		onInsert,
		selectedTab,
		onSelect,
		onHover,
		rootClientId,
		clientId,
		isAppender,
		__experimentalInsertionIndex,
		shouldFocusBlock,
	] );

	const handleSetSelectedTab = ( value: string ) => {
		// If no longer on patterns tab remove the category setting.
		if ( value !== 'patterns' ) {
			setSelectedPatternCategory( null );
		}
		setSelectedTab( value );
	};

	// With only the Blocks tab, the tab list is hidden.
	const hasSingleTab = ! hasPatternSource && ! hasMediaCategories;

	// Focus the active tab, or the search when there are no tabs to see:
	// Blocks is the only one, or the inserter opens on the results of a search.
	const tabsRef = useRef< HTMLDivElement >( null );
	const searchRef = useRef< HTMLInputElement >( null );
	useLayoutEffect( () => {
		const frame = window.requestAnimationFrame( () => {
			const activeTab = hasSingleTab
				? null
				: tabsRef.current?.querySelector< HTMLElement >(
						'[role="tab"][aria-selected="true"]'
					);
			( activeTab ?? searchRef.current )?.focus();
		} );
		return () => window.cancelAnimationFrame( frame );
	}, [ hasSingleTab ] );

	return (
		<div
			className={ clsx( 'block-editor-inserter__menu', {
				'show-panel': showPatternPanel,
				'is-zoom-out': isZoomOutMode,
				'has-single-tab': hasSingleTab,
			} ) }
			ref={ ref }
		>
			<div className="block-editor-inserter__main-area">
				<div className="block-editor-inserter__search-bar">
					<SearchControl
						ref={ searchRef }
						className="block-editor-inserter__search-control"
						onChange={ ( value ) => {
							if ( hoveredItem ) {
								setHoveredItem( null );
							}
							setFilterValue( value );
						} }
						value={ filterValue }
						label={ __( 'Search' ) }
						placeholder={ __( 'Search' ) }
					/>
					{ onClose && (
						<Button
							className="block-editor-inserter__close-button"
							icon={ closeSmall }
							label={ __( 'Close Block Inserter' ) }
							onClick={ () => onClose() }
							size="compact"
						/>
					) }
				</div>
				{ searchResults ?? (
					<TabbedSidebar
						ref={ tabsRef }
						onSelect={ handleSetSelectedTab }
						selectedTab={ selectedTab }
						tabs={ [
							{
								name: 'blocks',
								title: __( 'Blocks' ),
								panel: selectedTab === 'blocks' && blocksTab,
							},
							// The widget editors, for one, have neither patterns nor
							// media categories, which would leave these tabs empty.
							...( hasPatternSource
								? [
										{
											name: 'patterns',
											title: __( 'Patterns' ),
											panel:
												selectedTab === 'patterns' &&
												patternsTab,
										},
									]
								: [] ),
							...( hasMediaCategories
								? [
										{
											name: 'media',
											title: __( 'Media' ),
											panel: mediaTab,
										},
									]
								: [] ),
						] }
					/>
				) }
			</div>
			{ showInserterHelpPanel && hoveredItem && (
				<WCPopover
					className="block-editor-inserter__preview-container__popover"
					placement="right-start"
					offset={ { mainAxis: 16, crossAxis: 16 } }
					focusOnMount={ false }
					animate={ false }
				>
					<InserterPreviewPanel item={ hoveredItem } />
				</WCPopover>
			) }
		</div>
	);
}

export const PrivateInserterMenu = forwardRef( InserterMenu );

function PublicInserterMenu(
	props: Omit< InserterMenuProps, 'onPatternCategorySelection' >,
	ref: ForwardedRef< HTMLDivElement >
) {
	return (
		<PrivateInserterMenu
			{ ...props }
			onPatternCategorySelection={ NOOP }
			ref={ ref }
		/>
	);
}

export default forwardRef( PublicInserterMenu );
