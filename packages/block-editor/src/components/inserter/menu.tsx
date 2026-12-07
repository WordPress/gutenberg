import clsx from 'clsx';
import type { ForwardedRef } from 'react';
import type { Block } from '@wordpress/blocks';
import {
	forwardRef,
	useState,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useLayoutEffect,
} from '@wordpress/element';
import { SearchControl, Popover as WCPopover } from '@wordpress/components';
import { VisuallyHidden } from '@wordpress/ui';
import { __ } from '@wordpress/i18n';
import { useDebouncedInput, useViewportMatch } from '@wordpress/compose';
import { useDispatch, useSelect } from '@wordpress/data';
import Tips from './tips';
import InserterPreviewPanel from './preview-panel';
import BlockTypesTab from './block-types-tab';
import BlockPatternsTab from './block-patterns-tab';
import { PatternCategoryPreviews } from './block-patterns-tab/pattern-category-previews';
import { MediaTab } from './media-tab';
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

	const [ isScrolled, setIsScrolled ] = useState( false );
	const blocksPanelRef = useRef< HTMLDivElement >( null );
	const patternsPanelRef = useRef< HTMLDivElement >( null );
	const mediaPanelRef = useRef< HTMLDivElement >( null );
	useEffect( () => {
		const handleScroll = ( event: Event ) => {
			// The listener is on the panels.
			setIsScrolled(
				( event.currentTarget as HTMLElement ).scrollTop > 0
			);
		};
		const panels = [
			blocksPanelRef.current,
			patternsPanelRef.current,
			mediaPanelRef.current,
			// The filter drops the panels that did not render.
		].filter( Boolean ) as HTMLDivElement[];
		panels.forEach( ( panel ) =>
			panel.addEventListener( 'scroll', handleScroll )
		);

		return () => {
			panels.forEach( ( panel ) =>
				panel.removeEventListener( 'scroll', handleScroll )
			);
		};
	}, [] );

	const inserterSearch = useMemo( () => {
		if ( selectedTab === 'media' ) {
			return null;
		}

		return (
			<>
				<SearchControl
					className={ clsx( 'block-editor-inserter__search', {
						'is-scrolled': isScrolled,
					} ) }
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
				{ !! delayedFilterValue && (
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
					/>
				) }
			</>
		);
	}, [
		selectedTab,
		hoveredItem,
		setHoveredItem,
		setFilterValue,
		filterValue,
		delayedFilterValue,
		onSelect,
		onHover,
		shouldFocusBlock,
		clientId,
		rootClientId,
		__experimentalInsertionIndex,
		isAppender,
		isScrolled,
	] );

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
				onInsert={ onInsert }
			/>
		);
	}, [ destinationRootClientId, onInsert ] );

	const handleSetSelectedTab = ( value: string ) => {
		// If no longer on patterns tab remove the category setting.
		if ( value !== 'patterns' ) {
			setSelectedPatternCategory( null );
		}
		setSelectedTab( value );
	};

	// With only the Blocks tab, the tab list is hidden.
	const hasSingleTab = ! hasPatternSource && ! hasMediaCategories;

	// Focus first active tab, if any, or the search when the tabs are hidden.
	const tabsRef = useRef< HTMLDivElement >( null );
	useLayoutEffect( () => {
		if ( ! tabsRef.current ) {
			return;
		}
		const frame = window.requestAnimationFrame( () => {
			if ( hasSingleTab ) {
				tabsRef.current
					?.closest( '.block-editor-tabbed-sidebar' )
					?.querySelector< HTMLElement >(
						'.block-editor-inserter__search input'
					)
					?.focus();
				return;
			}
			tabsRef.current
				?.querySelector< HTMLElement >(
					'[role="tab"][aria-selected="true"]'
				)
				?.focus();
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
				<TabbedSidebar
					ref={ tabsRef }
					onSelect={ handleSetSelectedTab }
					// @ts-expect-error Bug: the close button throws without `onClose`.
					onClose={ onClose }
					selectedTab={ selectedTab }
					title={ __( 'Block Inserter' ) }
					closeButtonLabel={ __( 'Close Block Inserter' ) }
					tabs={ [
						{
							name: 'blocks',
							title: __( 'Blocks' ),
							panelRef: blocksPanelRef,
							panel: (
								<>
									{ inserterSearch }
									{ selectedTab === 'blocks' &&
										! delayedFilterValue &&
										blocksTab }
								</>
							),
						},
						// The widget editors, for one, have neither patterns nor
						// media categories, which would leave these tabs empty.
						...( hasPatternSource
							? [
									{
										name: 'patterns',
										title: __( 'Patterns' ),
										panelRef: patternsPanelRef,
										panel: (
											<>
												{ inserterSearch }
												{ selectedTab === 'patterns' &&
													! delayedFilterValue &&
													patternsTab }
											</>
										),
									},
								]
							: [] ),
						...( hasMediaCategories
							? [
									{
										name: 'media',
										title: __( 'Media' ),
										panelRef: mediaPanelRef,
										panel: (
											<>
												{ inserterSearch }
												{ mediaTab }
											</>
										),
									},
								]
							: [] ),
					] }
				/>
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
