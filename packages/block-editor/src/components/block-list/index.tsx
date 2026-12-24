import clsx from 'clsx';
import type { DataRegistry } from '@wordpress/data';
import {
	AsyncModeProvider,
	useSelect,
	useDispatch,
	useRegistry,
} from '@wordpress/data';
import { useMergeRefs, useDebounce } from '@wordpress/compose';
import {
	createContext,
	useContext,
	useEffect,
	useMemo,
	useCallback,
	useRef,
} from '@wordpress/element';
import { createBlock, getDefaultBlockName } from '@wordpress/blocks';
import { decodeEntities } from '@wordpress/html-entities';
import BlockListBlock from './block';
import BlockListAppender from '../block-list-appender';
import { useInBetweenInserter } from './use-in-between-inserter';
import { store as blockEditorStore } from '../../store';
import { LayoutProvider, defaultLayout } from './layout';
import { useBlockSelectionClearer } from '../block-selection-clearer';
import { useInnerBlocksProps } from '../inner-blocks';
import {
	BlockEditContextProvider,
	DEFAULT_BLOCK_EDIT_CONTEXT,
} from '../block-edit/context';
import { ZoomOutSeparator } from './zoom-out-separator';
import useSectionIsolation from '../section-isolation';
import { unlock } from '../../lock-unlock';
import { deviceTypeKey } from '../../store/private-keys';
import { CanvasWindowContext } from '../iframe/canvas-window-context';
import { useCurrentViewport } from '../block-visibility/use-block-visibility';
import type { BlockVisibilityViewport } from '../block-visibility/constants';
import type { BlockListItemsProps, BlockListProps } from './types';

// The viewport block visibility rules apply to, matched once per canvas.
export const CurrentViewport =
	createContext< BlockVisibilityViewport >( 'desktop' );
CurrentViewport.displayName = 'CurrentViewportContext';

export const IntersectionObserver = createContext<
	globalThis.IntersectionObserver | undefined
>( undefined );
IntersectionObserver.displayName = 'IntersectionObserverContext';

const pendingBlockVisibilityUpdatesPerRegistry = new WeakMap<
	DataRegistry,
	Array< [ string, boolean ] >
>();
const delayedBlockVisibilityDebounceOptions = {
	trailing: true,
};

function Root( { className, ...settings }: BlockListProps ) {
	const {
		isOutlineMode,
		isFocusMode,
		isPreviewMode,
		editedContentOnlySection,
		deviceType,
		viewportSettings,
	} = useSelect( ( select ) => {
		const {
			getSettings,
			isTyping,
			getEditedContentOnlySection,
			getIsolatedSection,
		} = unlock( select( blockEditorStore ) );
		const editorSettings = getSettings();
		const {
			outlineMode,
			focusMode,
			isPreviewMode: _isPreviewMode,
		} = editorSettings;
		const _editedContentOnlySection = getEditedContentOnlySection();
		const _isolatedSection = getIsolatedSection();
		return {
			isOutlineMode: outlineMode && ! isTyping(),
			/*
			 * Spotlight fades everything but the block being worked on, which
			 * has nothing to offer a canvas that cannot be edited — a preview
			 * would just render most of its content faded out.
			 *
			 * A local section being edited, such as an unsynced pattern, uses
			 * spotlight to dim the rest of the page. A global element has its
			 * own treatment, in SectionIsolation, which needs the surroundings
			 * at full strength to animate them away, so it does not.
			 */
			isFocusMode:
				! _isPreviewMode &&
				( focusMode ||
					( !! _editedContentOnlySection && ! _isolatedSection ) ),
			isPreviewMode: _isPreviewMode,
			editedContentOnlySection: _editedContentOnlySection,
			deviceType:
				editorSettings[ deviceTypeKey ]?.toLowerCase() || 'desktop',
			viewportSettings: editorSettings.__experimentalFeatures?.viewport,
		};
	}, [] );
	const currentViewport = useCurrentViewport( {
		deviceType,
		viewportSettings,
		view: useContext( CanvasWindowContext ),
	} );
	const rootRef = useRef< HTMLElement | null >( null );
	const {
		isSectionIsolationActive,
		isIsolatingSection,
		isSectionIsolationReturning,
	} = useSectionIsolation( rootRef );
	const registry = useRegistry();
	const { setBlockVisibility } = useDispatch( blockEditorStore );

	const delayedBlockVisibilityUpdates = useDebounce(
		useCallback( () => {
			const pending =
				pendingBlockVisibilityUpdatesPerRegistry.get( registry );
			if ( ! pending?.length ) {
				return;
			}
			// Take the queued reports and start a new queue, so each report is
			// applied once instead of being replayed on every later flush.
			pendingBlockVisibilityUpdatesPerRegistry.set( registry, [] );
			const updates: Record< string, boolean > = {};
			pending.forEach( ( [ id, isIntersecting ] ) => {
				updates[ id ] = isIntersecting;
			} );
			setBlockVisibility( updates );
		}, [ registry ] ),
		300,
		delayedBlockVisibilityDebounceOptions
	);
	const intersectionObserver = useMemo( () => {
		const { IntersectionObserver: Observer } = window;

		if ( ! Observer ) {
			return;
		}

		return new Observer( ( entries ) => {
			if ( ! pendingBlockVisibilityUpdatesPerRegistry.get( registry ) ) {
				pendingBlockVisibilityUpdatesPerRegistry.set( registry, [] );
			}
			for ( const entry of entries ) {
				// Only block elements are observed.
				const clientId = entry.target.getAttribute(
					'data-block'
				) as string;
				pendingBlockVisibilityUpdatesPerRegistry
					// The queue is created above.
					.get( registry )!
					.push( [ clientId, entry.isIntersecting ] );
			}
			delayedBlockVisibilityUpdates();
		} );
	}, [] );
	const innerBlocksProps = useInnerBlocksProps(
		{
			ref: useMergeRefs( [
				rootRef,
				useBlockSelectionClearer(),
				useInBetweenInserter(),
			] ),
			className: clsx( 'is-root-container', className, {
				'is-outline-mode': isOutlineMode,
				'is-focus-mode': isFocusMode,
				'is-preview-mode': isPreviewMode,
				'is-section-isolation-active': isSectionIsolationActive,
				'is-isolating-section': isIsolatingSection,
				'is-section-isolation-returning': isSectionIsolationReturning,
			} ),
		},
		settings
	);
	return (
		<CurrentViewport.Provider value={ currentViewport }>
			<IntersectionObserver.Provider value={ intersectionObserver }>
				<div { ...innerBlocksProps } />
				{ !! editedContentOnlySection && (
					<StopEditingContentOnlySectionOnOutsideSelect
						clientId={ editedContentOnlySection }
					/>
				) }
			</IntersectionObserver.Provider>
		</CurrentViewport.Provider>
	);
}

function StopEditingContentOnlySectionOnOutsideSelect( {
	clientId,
}: {
	clientId: string;
} ) {
	const { stopEditingContentOnlySection } = unlock(
		useDispatch( blockEditorStore )
	);
	const isBlockOrDescendantSelected = useSelect(
		( select ) => {
			const {
				isBlockSelected,
				hasSelectedInnerBlock,
				getBlockSelectionStart,
			} = select( blockEditorStore );
			return (
				! getBlockSelectionStart() ||
				isBlockSelected( clientId ) ||
				hasSelectedInnerBlock( clientId, true )
			);
		},
		[ clientId ]
	);

	useEffect( () => {
		if ( ! isBlockOrDescendantSelected ) {
			stopEditingContentOnlySection();
		}
	}, [ isBlockOrDescendantSelected, stopEditingContentOnlySection ] );

	return null;
}

export default function BlockList( settings: BlockListProps ) {
	return (
		<BlockEditContextProvider value={ DEFAULT_BLOCK_EDIT_CONTEXT }>
			<Root { ...settings } />
		</BlockEditContextProvider>
	);
}

const EMPTY_ARRAY: string[] = [];
const EMPTY_SET = new Set< string >();

function Items( {
	placeholder,
	rootClientId,
	renderAppender: CustomAppender,
	__experimentalAppenderTagName,
	layout = defaultLayout,
}: BlockListItemsProps ) {
	// Avoid passing CustomAppender to useSelect because it could be a new
	// function on every render.
	const hasAppender = CustomAppender !== false;
	const hasCustomAppender = !! CustomAppender;
	const {
		order,
		isZoomOut,
		firstSelectedBlock,
		lastSelectedBlock,
		selectionAncestor,
		visibleBlocks,
		ghostBlockName,
		ghostBlockAttributes,
		bodyPlaceholder,
		shouldRenderAppender,
	} = useSelect(
		( select ) => {
			const {
				getSettings,
				getBlockOrder,
				getSelectedBlockClientIds,
				getBlockParents,
				__unstableGetVisibleBlocks,
				getTemplateLock,
				getBlockEditingMode,
				isSectionBlock,
				isContainerInsertableToInContentOnlyMode,
				getBlockName,
				getBlockListSettings,
				isZoomOut: _isZoomOut,
				canInsertBlockType,
			} = unlock( select( blockEditorStore ) );

			const _order = getBlockOrder( rootClientId );

			if ( getSettings().isPreviewMode ) {
				return {
					order: _order,
					firstSelectedBlock: undefined,
					lastSelectedBlock: undefined,
					selectionAncestor: undefined,
					visibleBlocks: EMPTY_SET,
				};
			}

			// A block list without a custom appender renders a ghost of
			// the container's default block while empty: a real block
			// object rendered before it exists in the store, inserted on
			// entry.
			let _ghostBlockName;
			let _ghostBlockAttributes;
			if ( hasAppender && ! hasCustomAppender && ! _order.length ) {
				const defaultBlock = ( rootClientId
					? getBlockListSettings( rootClientId )?.defaultBlock
					: undefined ) ?? { name: getDefaultBlockName() };
				if (
					defaultBlock.name &&
					canInsertBlockType( defaultBlock.name, rootClientId )
				) {
					_ghostBlockName = defaultBlock.name;
					_ghostBlockAttributes = defaultBlock.attributes;
				}
			}

			const selectedBlockClientIds = getSelectedBlockClientIds();
			const selectedBlockClientId = selectedBlockClientIds[ 0 ];
			const showRootAppender =
				! rootClientId &&
				! selectedBlockClientId &&
				( ! _order.length ||
					! canInsertBlockType(
						getDefaultBlockName(),
						rootClientId
					) );
			const hasSelectedRoot = !! (
				rootClientId &&
				selectedBlockClientId &&
				rootClientId === selectedBlockClientId
			);

			const templateLock = getTemplateLock( rootClientId );

			const appenderAllowed =
				( ! isSectionBlock( rootClientId ) ||
					isContainerInsertableToInContentOnlyMode(
						getBlockName( selectedBlockClientId ),
						rootClientId
					) ) &&
				getBlockEditingMode( rootClientId ) !== 'disabled' &&
				( ! templateLock || templateLock === 'contentOnly' ) &&
				hasAppender &&
				! _isZoomOut();

			// The block of this list that holds the selection, if the
			// selection is deeper down in it. A client ID rather than the
			// list of ancestors, which is a new array each time any block
			// is inserted, moved or removed, and would re-render every
			// block list.
			const selectionAncestors: string[] = selectedBlockClientId
				? getBlockParents( selectedBlockClientId )
				: EMPTY_ARRAY;
			// The ancestors run from the top level down, so this list's
			// block is the one right after the list's own root block.
			const rootIndex = rootClientId
				? selectionAncestors.indexOf( rootClientId )
				: -1;
			const _selectionAncestor: string | undefined =
				! rootClientId || rootIndex !== -1
					? selectionAncestors[ rootIndex + 1 ]
					: undefined;

			return {
				order: _order,
				firstSelectedBlock: selectedBlockClientId,
				lastSelectedBlock: selectedBlockClientIds.at( -1 ),
				selectionAncestor: _selectionAncestor,
				visibleBlocks: __unstableGetVisibleBlocks(),
				isZoomOut: _isZoomOut(),
				// The ghost is the block list's empty state: it renders
				// whether or not the block is selected.
				ghostBlockName: appenderAllowed ? _ghostBlockName : undefined,
				ghostBlockAttributes: _ghostBlockAttributes,
				bodyPlaceholder: getSettings().bodyPlaceholder,
				shouldRenderAppender:
					appenderAllowed &&
					( hasCustomAppender ||
						hasSelectedRoot ||
						showRootAppender ),
			};
		},
		[ rootClientId, hasAppender, hasCustomAppender ]
	);

	// One ghost per empty period: regenerated when the list empties again
	// or the default block changes, stable in between so the client ID,
	// and with it the DOM, survives materialization.
	// The empty post placeholder shows only while the ghost does: the
	// inserted block keeps its own attributes, so the text is never saved.
	const { ghostBlock, ghostAttributes } = useMemo( () => {
		const block = ghostBlockName
			? createBlock( ghostBlockName, ghostBlockAttributes )
			: undefined;
		return {
			ghostBlock: block,
			ghostAttributes: block && {
				placeholder:
					bodyPlaceholder && decodeEntities( bodyPlaceholder ),
				...block.attributes,
			},
		};
	}, [ ghostBlockName, ghostBlockAttributes, bodyPlaceholder ] );
	const showGhost = !! ghostBlock;

	const items = showGhost ? [ ...order, ghostBlock.clientId ] : order;

	return (
		<LayoutProvider value={ layout }>
			{ items.map( ( clientId: string ) => (
				<AsyncModeProvider
					key={ clientId }
					value={
						// Defer updates of blocks out of view, except for:
						// - The ends of the selection, which own its toolbar and
						//   text boundaries. The rest can be the whole post.
						// - The block holding the selection. If it syncs inner
						//   blocks with an entity, a late render misses an undo.
						clientId !== ghostBlock?.clientId &&
						! visibleBlocks.has( clientId ) &&
						clientId !== firstSelectedBlock &&
						clientId !== lastSelectedBlock &&
						clientId !== selectionAncestor
					}
				>
					{ isZoomOut && (
						<ZoomOutSeparator
							clientId={ clientId }
							rootClientId={ rootClientId }
							position="top"
						/>
					) }
					<BlockListBlock
						rootClientId={ rootClientId }
						clientId={ clientId }
						ghostBlock={
							clientId === ghostBlock?.clientId
								? ghostBlock
								: undefined
						}
						ghostAttributes={
							clientId === ghostBlock?.clientId
								? ghostAttributes
								: undefined
						}
					/>
					{ isZoomOut && (
						<ZoomOutSeparator
							clientId={ clientId }
							rootClientId={ rootClientId }
							position="bottom"
						/>
					) }
				</AsyncModeProvider>
			) ) }
			{ order.length < 1 && placeholder }
			{ shouldRenderAppender && ! showGhost && (
				<BlockListAppender
					tagName={ __experimentalAppenderTagName }
					rootClientId={ rootClientId }
					CustomAppender={ CustomAppender }
				/>
			) }
		</LayoutProvider>
	);
}

export function BlockListItems( props: BlockListItemsProps ) {
	// This component needs to always be synchronous as it's the one changing
	// the async mode depending on the block selection.
	return (
		<AsyncModeProvider value={ false }>
			<Items { ...props } />
		</AsyncModeProvider>
	);
}
