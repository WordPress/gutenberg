import { createSelector, createRegistrySelector } from '@wordpress/data';
import {
	getBlockType,
	getDefaultBlockName,
	hasBlockSupport,
	privateApis as blocksPrivateApis,
} from '@wordpress/blocks';
import { privateApis as globalStylesEnginePrivateApis } from '@wordpress/global-styles-engine';
import {
	getBlockOrder,
	getBlockParents,
	getBlockEditingMode,
	getBlockMode,
	getBlockListSettings,
	getSettings,
	canInsertBlockType,
	getBlockName,
	getTemplateLock,
	getClientIdsWithDescendants,
	getBlockRootClientId,
	getBlockAttributes,
	getBlock,
	canEditBlock,
	getSelectedBlockClientIds,
	canMoveBlocks,
	canRemoveBlock,
	areInnerBlocksControlled,
} from './selectors';
import {
	checkAllowListRecursive,
	getAllPatternsDependants,
	getGrammar,
	mapUserPattern,
	getFallbackInsertionRoots,
	filterOutChildClientIds,
} from './utils';
import { STORE_NAME } from './constants';
import { unlock } from '../lock-unlock';
import {
	selectBlockPatternsKey,
	reusableBlocksSelectKey,
	currentUserIdSelectKey,
	userPatternCategoriesSelectKey,
	sectionRootClientIdKey,
	isIsolatedEditorKey,
} from './private-keys';
import { BLOCK_VISIBILITY_VIEWPORTS } from '../components/block-visibility/constants';
import type { BlockVisibility } from '../components/block-visibility/use-block-visibility';
import type { BlockVisibilityViewport } from '../components/block-visibility/constants';
import type {
	BlockPattern,
	ClientIdsTreeNode,
	State,
	UserPattern,
} from './types';

const { isContentBlock, editableRootKey } = unlock( blocksPrivateApis );
const { getViewportBreakpoints } = unlock( globalStylesEnginePrivateApis );

export { getBlockSettings } from './get-block-settings';

/**
 * Checks insertion beside a block using its parent's configured default block.
 *
 * @param state    Editor state.
 * @param clientId Block beside which the default block would be inserted.
 * @return Whether that destination accepts its default block.
 */
export function canInsertDefaultBlockAt( state: State, clientId: string ) {
	if ( ! getBlock( state, clientId ) ) {
		return false;
	}
	const parent = getBlockRootClientId( state, clientId );
	const defaultBlock = parent
		? getBlockListSettings( state, parent )?.defaultBlock
		: undefined;
	const name = defaultBlock?.name ?? getDefaultBlockName();
	return !! name && canInsertBlockType( state, name, parent );
}

/**
 * Checks whether the specified blocks are contiguous siblings, in any input order.
 *
 * For siblings [A, B, C, D], [B, C] and [C, B] are contiguous; [A, C] is not.
 *
 * @param state     Editor state.
 * @param clientIds Target block IDs.
 * @return Whether the blocks are contiguous siblings.
 */
export function areBlocksContiguous( state: State, clientIds: string[] ) {
	if ( clientIds.length < 2 ) {
		return true;
	}
	// Look up each block in the first block's sibling order. indexOf returns -1
	// if a block is missing or belongs to a different parent.
	const parent = state.blocks.parents.get( clientIds[ 0 ] );
	const order = state.blocks.order.get( parent ?? '' ) ?? [];
	const indices = clientIds.map( ( id ) => order.indexOf( id ) );
	return (
		// Reject repeated client IDs.
		new Set( clientIds ).size === clientIds.length &&
		// Every block must appear in this sibling list.
		indices.every( ( index ) => index !== -1 ) &&
		// Adjacent siblings occupy every index between the lowest and highest:
		// [3, 1, 2] includes indices 1 through 3; [1, 3] skips index 2.
		Math.max( ...indices ) - Math.min( ...indices ) + 1 === clientIds.length
	);
}

/**
 * Checks whether the selection is a contiguous sibling range.
 *
 * @param state Editor state.
 * @return Whether the selection is contiguous.
 */
export function isSelectionContiguous( state: State ) {
	return areBlocksContiguous( state, getSelectedBlockClientIds( state ) );
}

/**
 * Checks duplication against each block's own insertion destination.
 *
 * @param state     Editor state.
 * @param clientIds Target block IDs.
 * @return Whether every target can be duplicated.
 */
export function canDuplicateBlocks( state: State, clientIds: string[] ) {
	return (
		!! clientIds?.length &&
		clientIds.every( ( id ) => {
			const block = getBlock( state, id );
			return (
				!! block &&
				hasBlockSupport( block.name, 'multiple', true ) &&
				canInsertBlockType(
					state,
					block.name,
					getBlockRootClientId( state, id )
				)
			);
		} )
	);
}

/**
 * Checks whether blocks can move to a destination, regardless of selection.
 * Accepts a single block, contiguous siblings, or blocks across parents.
 *
 * @param state        Editor state.
 * @param clientIds    Block IDs to move.
 * @param rootClientId Destination parent, or the document root.
 * @return Whether all blocks can move to the destination.
 */
export function canMoveBlocksToPosition(
	state: State,
	clientIds: string[],
	rootClientId = ''
) {
	// Reject an invalid source list or a destination that no longer exists.
	if (
		! canMoveBlocks( state, clientIds ) ||
		( rootClientId && ! getBlock( state, rootClientId ) )
	) {
		return false;
	}
	// Exclude supplied descendants because they move inside their ancestor,
	// not independently with their own removal, insertion, or entity checks.
	const moveClientIds = filterOutChildClientIds( clientIds, ( id ) =>
		getBlockParents( state, id )
	);
	// Check the destination and its ancestors against the moved IDs to prevent
	// placing a block inside itself or its descendants, which would create a cycle.
	const destinationParents = rootClientId
		? [ rootClientId, ...getBlockParents( state, rootClientId, true ) ]
		: [];
	if ( destinationParents.some( ( id ) => moveClientIds.includes( id ) ) ) {
		return false;
	}
	// The nearest controlled parent owns the contents as a separate entity.
	// No controlled parent means the blocks belong to the main editor entity.
	const controlledDestinationParent =
		destinationParents.find( ( id ) =>
			areInnerBlocksControlled( state, id )
		) ?? '';
	return moveClientIds.every( ( id ) => {
		const controlledSourceParent =
			getBlockParents( state, id, true ).find( ( parent ) =>
				areInnerBlocksControlled( state, parent )
			) ?? '';
		return (
			// Moving between saved entities needs coordinated updates to both;
			// this action only changes the block tree owned by one entity.
			controlledSourceParent === controlledDestinationParent &&
			// Reordering needs no insertion/removal permission. Changing parents does.
			( getBlockRootClientId( state, id ) === rootClientId ||
				( canRemoveBlock( state, id ) &&
					canInsertBlockType(
						state,
						getBlockName( state, id ),
						rootClientId
					) ) )
		);
	} );
}

/**
 * Returns the selected block client IDs for a selection made with multiSelectSet,
 * including when the selected blocks are adjacent.
 *
 * Returns undefined for no selection, a single selected block, a text selection,
 * or a selection made with multiSelect. Use getSelectedBlockClientIds to get
 * selected block client IDs regardless of how the selection was made.
 *
 * @param state Editor state.
 * @return Selected block client IDs, or undefined when no selection made with multiSelectSet is stored.
 */
export function getSetSelectionClientIds( state: State ) {
	return state.selection.setSelectionClientIds;
}

/**
 * Checks that every block permits visibility edits.
 *
 * @param state     Editor state.
 * @param clientIds Blocks whose visibility would change.
 * @return Whether all blocks support visibility and permit default-mode edits.
 */
export function canEditBlocksVisibility( state: State, clientIds: string[] ) {
	return (
		clientIds.length > 0 &&
		clientIds.every( ( id ) => {
			const block = getBlock( state, id );
			return (
				!! block &&
				getBlockEditingMode( state, id ) === 'default' &&
				canEditBlock( state, id ) &&
				hasBlockSupport( block.name, 'visibility', true )
			);
		} )
	);
}

function isViewportAvailable( state: State, viewport: string ) {
	if ( viewport === BLOCK_VISIBILITY_VIEWPORTS.desktop.key ) {
		return true;
	}

	return (
		getViewportBreakpoints(
			getSettings( state )?.__experimentalFeatures?.viewport
		)[ viewport ] !== undefined
	);
}

/**
 * Returns true if the block interface is hidden, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether the block toolbar is hidden.
 */
export function isBlockInterfaceHidden( state: State ) {
	return state.isBlockInterfaceHidden;
}

/**
 * Gets the client ids of the last inserted blocks.
 *
 * @param state Global application state.
 * @return Client Ids of the last inserted block(s).
 */
export function getLastInsertedBlocksClientIds( state: State ) {
	return state?.lastBlockInserted?.clientIds;
}

export function getBlockWithoutAttributes( state: State, clientId: string ) {
	return state.blocks.byClientId.get( clientId );
}

/**
 * Returns true if all of the descendants of a block with the given client ID
 * have an editing mode of 'disabled', or false otherwise.
 *
 * @param state    Global application state.
 * @param clientId The block client ID.
 *
 * @return Whether the block descendants are disabled.
 */
export const isBlockSubtreeDisabled = ( state: State, clientId: string ) => {
	const isChildSubtreeDisabled = ( childClientId: string ): boolean => {
		return (
			getBlockEditingMode( state, childClientId ) === 'disabled' &&
			getBlockOrder( state, childClientId ).every(
				isChildSubtreeDisabled
			)
		);
	};
	return getBlockOrder( state, clientId ).every( isChildSubtreeDisabled );
};

/**
 * Determines if a container (clientId) allows insertion of blocks, considering contentOnly mode restrictions.
 *
 * @param state        Editor state.
 * @param blockName    The block name to insert.
 * @param rootClientId The client ID of the root container block.
 * @return Whether the container allows insertion.
 */
export function isContainerInsertableToInContentOnlyMode(
	state: State,
	blockName: string,
	rootClientId: string
): boolean {
	const isBlockContentBlock = isContentBlock( blockName );
	const rootBlockName = getBlockName( state, rootClientId );
	const isContainerContentBlock = isContentBlock( rootBlockName );
	const isRootBlockMain = getSectionRootClientId( state ) === rootClientId;

	// In contentOnly mode, containers shouldn't be inserted into unless:
	// 1. they are a section root;
	// 2. they are a content block and the block to be inserted is also content.
	return (
		isRootBlockMain || ( isContainerContentBlock && isBlockContentBlock )
	);
}

function getClientIdWithClientIdsTreeUnmemoized(
	state: State,
	clientId: string
): ClientIdsTreeNode {
	return {
		clientId,
		innerBlocks: getClientIdsTreeUnmemoized( state, clientId ),
	};
}

function getClientIdsTreeUnmemoized(
	state: State,
	rootClientId: string | null = ''
): ClientIdsTreeNode[] {
	return getBlockOrder( state, rootClientId ).map( ( clientId ) =>
		getClientIdWithClientIdsTreeUnmemoized( state, clientId )
	);
}

/**
 * Returns a stripped down block object containing only its client ID,
 * and its inner blocks' client IDs.
 *
 * @param state    Editor state.
 * @param clientId Client ID of the block to get.
 *
 * @return Client IDs of the post blocks.
 */
export const getClientIdWithClientIdsTree = createSelector(
	getClientIdWithClientIdsTreeUnmemoized,
	( state: State ) => [ state.blocks.order ]
);

/**
 * Returns the block tree represented in the block-editor store from the
 * given root, consisting of stripped down block objects containing only
 * their client IDs, and their inner blocks' client IDs.
 *
 * @param state        Editor state.
 * @param rootClientId Optional root client ID of block list.
 *
 * @return Client IDs of the post blocks.
 */
export const getClientIdsTree = createSelector(
	getClientIdsTreeUnmemoized,
	( state: State ) => [ state.blocks.order ]
);

/**
 * Returns a tree of block objects filtered by a block inclusion callback.
 * Excluded blocks are replaced by any included descendants.
 *
 * @param state         Global application state.
 * @param rootClientId  Optional root client ID of block list.
 * @param includesBlock Callback that returns whether to include a block.
 *
 * @return Tree of block objects with only clientID and innerBlocks set.
 */
function getFilteredClientIdsTreeUnmemoized(
	state: State,
	rootClientId: string | null | undefined,
	includesBlock: ( state: State, clientId: string ) => boolean
): ClientIdsTreeNode[] {
	const blockOrder = getBlockOrder( state, rootClientId );
	const result: ClientIdsTreeNode[] = [];

	for ( const clientId of blockOrder ) {
		const innerBlocks = getFilteredClientIdsTreeUnmemoized(
			state,
			clientId,
			includesBlock
		);
		if ( includesBlock( state, clientId ) ) {
			result.push( { clientId, innerBlocks } );
		} else {
			result.push( ...innerBlocks );
		}
	}

	return result;
}

function getEnabledClientIdsTreeUnmemoized(
	state: State,
	rootClientId?: string | null
) {
	return getFilteredClientIdsTreeUnmemoized(
		state,
		rootClientId,
		( _state, clientId ) =>
			getBlockEditingMode( _state, clientId ) !== 'disabled'
	);
}

/**
 * Returns whether the nearest explicit block editing mode in the block's
 * ancestry is disabled.
 *
 * @param state    Global application state.
 * @param clientId The block client ID.
 *
 * @return Whether an explicit parent block editing mode disables this
 *                   block.
 */
function hasExplicitDisabledParent( state: State, clientId: string ) {
	let parent = state.blocks.parents.get( clientId );

	while ( parent !== undefined ) {
		const parentBlockEditingMode =
			state.blocks.blockEditingModes.get( parent );

		if ( parentBlockEditingMode ) {
			return parentBlockEditingMode === 'disabled';
		}

		parent = state.blocks.parents.get( parent );
	}

	return false;
}

/**
 * Returns true when the writing flow wrapper can host editing for the given
 * block: it supports `editableRoot`, is edited visually in the default
 * editing mode, and has sibling blocks for a native selection to extend
 * into, all of them editable. Never in preview mode, where the content is
 * read-only and the wrapper taking focus would stop preview mode navigation.
 *
 * @param state    Global application state.
 * @param clientId Block client ID.
 *
 * @return Whether an editing host can host the block.
 */
export const canHostEditableRoot = createSelector(
	( state: State, clientId: string ) => {
		if (
			! clientId ||
			state.settings.isPreviewMode ||
			getBlockEditingMode( state, clientId ) !== 'default' ||
			// Not when the block is edited as HTML: there is no rich text to
			// host then, only a textarea, which the editing host would
			// interfere with.
			getBlockMode( state, clientId ) !== 'visual' ||
			! (
				getBlockType( getBlockName( state, clientId )! ) as
					Record< symbol, unknown > | undefined
			 )?.[ editableRootKey ]
		) {
			return false;
		}

		// Only host when the block has sibling blocks for a native selection to
		// extend into, all of them editable. A lone block (e.g. a single
		// paragraph nested in an HTML block) is edited on its own element, and
		// read-only siblings (e.g. pattern content without overrides enabled)
		// must not become editable by inheriting from the host.
		const siblings = getBlockOrder(
			state,
			getBlockRootClientId( state, clientId )
		);
		return (
			siblings.length > 1 &&
			siblings.every(
				( siblingClientId ) =>
					getBlockEditingMode( state, siblingClientId ) === 'default'
			)
		);
	},
	( state: State ) => [
		state.blocks.order,
		state.blocks.parents,
		state.blocks.byClientId,
		state.blocks.blockEditingModes,
		state.derivedBlockEditingModes,
		state.blocksMode,
		state.settings.isPreviewMode,
	]
);

/**
 * Returns the block tree displayed by List View.
 *
 * @param state        Global application state.
 * @param rootClientId Optional root client ID of block list.
 *
 * @return Tree of block objects with only clientID and innerBlocks set.
 */
function getListViewClientIdsTreeUnmemoized(
	state: State,
	rootClientId?: string | null
) {
	return getFilteredClientIdsTreeUnmemoized(
		state,
		rootClientId,
		( _state, clientId ) => {
			// Non-disabled blocks are always shown in List view.
			if ( getBlockEditingMode( _state, clientId ) !== 'disabled' ) {
				return true;
			}

			const explicitBlockEditingMode =
				_state.blocks.blockEditingModes.get( clientId );
			if ( explicitBlockEditingMode ) {
				return explicitBlockEditingMode !== 'disabled';
			}

			if ( hasExplicitDisabledParent( _state, clientId ) ) {
				return false;
			}

			// When a contentOnly section is being edited, there's some special handling.
			if ( _state.editedContentOnlySection ) {
				// Blocks within the edited content only section generally have their block
				// editing mode flipped from disabled to default for editing, any disabled
				// blocks can still be excluded.
				if ( isWithinEditedContentOnlySection( _state, clientId ) ) {
					return false;
				}

				// Blocks that are not in another section but are disabled are shown.
				// These are blocks that would usually be visible.
				const parentSectionBlock = getParentSectionBlock(
					_state,
					clientId
				);
				if ( ! parentSectionBlock ) {
					return true;
				}

				// If a block is in another section, then it is only visible if its a content block.
				if ( isContentBlock( getBlockName( _state, clientId ) ) ) {
					return true;
				}
			}

			return false;
		}
	);
}

/**
 * Returns a tree of block objects with only clientID and innerBlocks set.
 * Blocks with a 'disabled' editing mode are not included.
 *
 * @param state        Global application state.
 * @param rootClientId Optional root client ID of block list.
 *
 * @return Tree of block objects with only clientID and innerBlocks set.
 */
export const getEnabledClientIdsTree = createSelector(
	getEnabledClientIdsTreeUnmemoized,
	( state: State ) => [
		state.blocks.order,
		state.derivedBlockEditingModes,
		state.blocks.blockEditingModes,
	]
);

/**
 * Returns the block tree displayed by List View.
 *
 * Blocks with a 'disabled' editing mode are usually not included. When a
 * content-only section is being edited, List View keeps visible outside-section
 * context blocks in the tree so they can be faded. Blocks that were already
 * hidden because they are non-content blocks inside another content-only section
 * remain hidden.
 *
 * @param state        Global application state.
 * @param rootClientId Optional root client ID of block list.
 *
 * @return Tree of block objects with only clientID and innerBlocks set.
 */
export const getListViewClientIdsTree = createSelector(
	getListViewClientIdsTreeUnmemoized,
	( state: State ) => [
		state.blocks.order,
		state.derivedBlockEditingModes,
		state.blocks.blockEditingModes,
		state.blocks.parents,
		state.editedContentOnlySection,
		// The state below is only read to resolve a block's parent section,
		// which the tree does only while a content-only section is being
		// edited. Depending on it otherwise rebuilds the tree on every
		// attribute change, i.e. on every keystroke.
		...( state.editedContentOnlySection
			? [
					state.blocks.byClientId,
					state.blocks.attributes,
					state.blockListSettings,
					state.settings,
				]
			: [] ),
	]
);

/**
 * Returns a list of a given block's ancestors, from top to bottom. Blocks with
 * a 'disabled' editing mode are excluded.
 *
 * @see getBlockParents
 *
 * @param state     Global application state.
 * @param clientId  The block client ID.
 * @param ascending Order results from bottom to top (true) or top
 *                  to bottom (false).
 */
export const getEnabledBlockParents = createSelector(
	( state: State, clientId: string, ascending: boolean = false ) => {
		return getBlockParents( state, clientId, ascending ).filter(
			( parent ) => getBlockEditingMode( state, parent ) !== 'disabled'
		);
	},
	( state: State ) => [
		state.blocks.parents,
		state.blocks.blockEditingModes,
		state.settings.templateLock,
		state.blockListSettings,
	]
);

/**
 * Selector that returns the data needed to display a prompt when certain
 * blocks are removed, or `false` if no such prompt is requested.
 *
 * @param state Global application state.
 *
 * @return Data for removal prompt display, if any.
 */
export function getRemovalPromptData( state: State ) {
	return state.removalPromptData;
}

/**
 * Returns true if removal prompt exists, or false otherwise.
 *
 * @param state Global application state.
 *
 * @return Whether removal prompt exists.
 */
export function getBlockRemovalRules( state: State ) {
	return state.blockRemovalRules;
}

/**
 * Returns all style overrides, intended to be merged with global editor styles.
 *
 * Overrides are sorted to match the order of the blocks they relate to. This
 * is useful to maintain correct CSS cascade order.
 *
 * @param state Global application state.
 *
 * @return An array of style ID to style override pairs.
 */
export const getStyleOverrides = createSelector(
	( state: State ) => {
		const clientIds = getClientIdsWithDescendants( state );
		const clientIdMap = clientIds.reduce< Record< string, number > >(
			( acc, clientId, index ) => {
				acc[ clientId ] = index;
				return acc;
			},
			{}
		);

		return [ ...state.styleOverrides ].sort( ( overrideA, overrideB ) => {
			// Once the overrides Map is spread to an array, the first element
			// is the key, while the second is the override itself including
			// the clientId to sort by.
			const [ , { clientId: clientIdA } ] = overrideA;
			const [ , { clientId: clientIdB } ] = overrideB;

			const aIndex = clientIdMap[ clientIdA! ] ?? -1;
			const bIndex = clientIdMap[ clientIdB! ] ?? -1;

			return aIndex - bIndex;
		} );
	},
	( state: State ) => [ state.blocks.order, state.styleOverrides ]
);

/**
 * Returns the registered inserter media categories through the public API.
 *
 * @param state Editor state.
 *
 * @return Inserter media categories.
 */
export function getRegisteredInserterMediaCategories( state: State ) {
	return state.registeredInserterMediaCategories;
}

/**
 * Returns an array containing the allowed inserter media categories.
 * It merges the registered media categories from extenders with the
 * core ones. It also takes into account the allowed `mime_types`, which
 * can be altered by `upload_mimes` filter and restrict some of them.
 *
 * @param state Global application state.
 *
 * @return Client IDs of descendants.
 */
export const getInserterMediaCategories = createSelector(
	( state: State ) => {
		const {
			settings: {
				inserterMediaCategories,
				allowedMimeTypes,
				enableOpenverseMediaCategory,
			},
			registeredInserterMediaCategories,
		} = state;
		// The allowed `mime_types` can be altered by `upload_mimes` filter and restrict
		// some of them. In this case we shouldn't add the category to the available media
		// categories list in the inserter.
		if (
			( ! inserterMediaCategories &&
				! registeredInserterMediaCategories.length ) ||
			! allowedMimeTypes
		) {
			return;
		}
		const coreInserterMediaCategoriesNames =
			inserterMediaCategories?.map( ( { name } ) => name ) || [];
		const mergedCategories = [
			...( inserterMediaCategories || [] ),
			...( registeredInserterMediaCategories || [] ).filter(
				( { name } ) =>
					! coreInserterMediaCategoriesNames.includes( name )
			),
		];
		return mergedCategories.filter( ( category ) => {
			// Check if Openverse category is enabled.
			if (
				! enableOpenverseMediaCategory &&
				category.name === 'openverse'
			) {
				return false;
			}
			// Files are not a MIME type of their own: they cover documents
			// (`application/*`) and plain text files (`text/*`).
			const mimeTypePrefixes =
				category.mediaType === 'file'
					? [ 'application/', 'text/' ]
					: [ `${ category.mediaType }/` ];
			return Object.values( allowedMimeTypes ).some( ( mimeType ) =>
				mimeTypePrefixes.some( ( prefix ) =>
					mimeType.startsWith( prefix )
				)
			);
		} );
	},
	( state: State ) => [
		state.settings.inserterMediaCategories,
		state.settings.allowedMimeTypes,
		state.settings.enableOpenverseMediaCategory,
		state.registeredInserterMediaCategories,
	]
);

export const getPatternBySlug = createRegistrySelector( ( select ) =>
	createSelector(
		( state: State, patternName: string ) => {
			// Only fetch reusable blocks if we know we need them. To do: maybe
			// use the entity record API to retrieve the block by slug.
			if ( patternName?.startsWith( 'core/block/' ) ) {
				const _id = parseInt(
					patternName.slice( 'core/block/'.length ),
					10
				);
				const block = unlock( select( STORE_NAME ) )
					.getReusableBlocks()
					.find( ( { id }: UserPattern ) => id === _id );

				if ( ! block ) {
					return null;
				}

				return mapUserPattern(
					block,
					state.settings[ userPatternCategoriesSelectKey ]?.(
						select
					) ?? state.settings.__experimentalUserPatternCategories,
					state.settings[ currentUserIdSelectKey ]?.( select )
				);
			}

			return [
				// This setting is left for back compat.
				...( state.settings.__experimentalBlockPatterns ?? [] ),
				...( state.settings[ selectBlockPatternsKey ]?.( select ) ??
					[] ),
			].find( ( { name } ) => name === patternName );
		},
		( state: State, patternName: string ) =>
			patternName?.startsWith( 'core/block/' )
				? [
						unlock( select( STORE_NAME ) ).getReusableBlocks(),
						state.settings.__experimentalReusableBlocks,
						state.settings[ currentUserIdSelectKey ]?.( select ),
					]
				: [
						state.settings.__experimentalBlockPatterns,
						state.settings[ selectBlockPatternsKey ]?.( select ),
					]
	)
);

export const getAllPatterns = createRegistrySelector( ( select ) =>
	createSelector( ( state: State ): BlockPattern[] => {
		return [
			...unlock( select( STORE_NAME ) )
				.getReusableBlocks()
				.map( ( userPattern: UserPattern ) =>
					mapUserPattern(
						userPattern,
						state.settings[ userPatternCategoriesSelectKey ]?.(
							select
						) ?? state.settings.__experimentalUserPatternCategories,
						state.settings[ currentUserIdSelectKey ]?.( select )
					)
				),
			// This setting is left for back compat.
			...( state.settings.__experimentalBlockPatterns ?? [] ),
			...( state.settings[ selectBlockPatternsKey ]?.( select ) ?? [] ),
		].filter(
			( x, index, arr ) =>
				index === arr.findIndex( ( y ) => x.name === y.name )
		);
	}, getAllPatternsDependants( select ) )
);

/**
 * Returns whether the patterns are being resolved.
 * This is used to determine if the patterns are still being fetched
 * from the server or if they are already available in the store.
 *
 * @param state Block editor state.
 *
 * @return Whether the patterns are being resolved.
 */
export const isResolvingPatterns = createRegistrySelector(
	( select ) =>
		( state: State ): boolean => {
			const blockPatternsSelect =
				state.settings[ selectBlockPatternsKey ];
			const reusableBlocksSelect =
				state.settings[ reusableBlocksSelectKey ];
			return (
				( blockPatternsSelect
					? blockPatternsSelect( select ) === undefined
					: false ) ||
				( reusableBlocksSelect
					? reusableBlocksSelect( select ) === undefined
					: false )
			);
		}
);

const EMPTY_ARRAY: never[] = [];

export const getReusableBlocks = createRegistrySelector(
	( select ) => ( state: State ) => {
		const reusableBlocksSelect = state.settings[ reusableBlocksSelectKey ];
		return (
			( reusableBlocksSelect
				? reusableBlocksSelect( select )
				: state.settings.__experimentalReusableBlocks ) ?? EMPTY_ARRAY
		);
	}
);

/**
 * Returns the element of the last element that had focus when focus left the editor canvas.
 *
 * @param state Block editor state.
 *
 * @return Element.
 */
export function getLastFocus( state: State ) {
	return state.lastFocus;
}

/**
 * Returns true if the user is dragging anything, or false otherwise. It is possible for a
 * user to be dragging data from outside of the editor, so this selector is separate from
 * the `isDraggingBlocks` selector which only returns true if the user is dragging blocks.
 *
 * @param state Global application state.
 *
 * @return Whether user is dragging.
 */
export function isDragging( state: State ) {
	return state.isDragging;
}

/**
 * Retrieves the expanded block from the state.
 *
 * @param state Block editor state.
 *
 * @return The client ID of the expanded block, if set.
 */
export function getExpandedBlock( state: State ) {
	return state.expandedBlock;
}

/**
 * Retrieves the client ID of the ancestor block that is content locking the block
 * with the provided client ID.
 *
 * @param state    Global application state.
 * @param clientId Client Id of the block.
 *
 * @return Client ID of the ancestor block that is content locking the block.
 */
export const getContentLockingParent = ( state: State, clientId: string ) => {
	let current: string | undefined = clientId;
	let result;
	while ( ! result && ( current = state.blocks.parents.get( current ) ) ) {
		if ( getTemplateLock( state, current ) === 'contentOnly' ) {
			result = current;
		}
	}
	return result;
};

/**
 * Checks whether a block meets the raw criteria to be a section block,
 * without considering contextual factors like nesting or the edited
 * content-only section. Used internally by `isSectionBlock` and
 * `getParentSectionBlock` to avoid circular calls between them.
 *
 * @param state    Global application state.
 * @param clientId Client Id of the block.
 *
 * @return Whether the block is a candidate section block.
 */
function isSectionBlockCandidate( state: State, clientId: string ) {
	const blockName = getBlockName( state, clientId );
	if ( blockName === 'core/block' ) {
		return true;
	}

	const attributes = getBlockAttributes( state, clientId );
	const isTemplatePart = blockName === 'core/template-part';

	// When in an isolated editing context (e.g., editing a template part or pattern directly),
	// don't treat nested unsynced patterns as section blocks.
	const isIsolatedEditor = state.settings?.[ isIsolatedEditorKey ];

	const disableContentOnlyForUnsyncedPatterns =
		state.settings?.disableContentOnlyForUnsyncedPatterns;

	const disableContentOnlyForTemplateParts =
		state.settings?.disableContentOnlyForTemplateParts;

	if (
		( ( ! disableContentOnlyForUnsyncedPatterns &&
			attributes?.metadata?.patternName ) ||
			( isTemplatePart && ! disableContentOnlyForTemplateParts ) ) &&
		! isIsolatedEditor
	) {
		return true;
	}

	// TemplateLock cascades to all inner parent blocks. Only the top-level
	// block that's contentOnly templateLocked is the true contentLocker,
	// all the others are mere imitators.
	const hasContentOnlyTemplateLock =
		getTemplateLock( state, clientId ) === 'contentOnly';
	const rootClientId = getBlockRootClientId( state, clientId );
	const hasRootContentOnlyTemplateLock =
		getTemplateLock( state, rootClientId ) === 'contentOnly';
	if ( hasContentOnlyTemplateLock && ! hasRootContentOnlyTemplateLock ) {
		return true;
	}

	return false;
}

/**
 * Retrieves the client ID of the parent section block.
 *
 * @param state    Global application state.
 * @param clientId Client Id of the block.
 *
 * @return Client ID of the ancestor block that is a contentOnly section.
 */
export const getParentSectionBlock = ( state: State, clientId: string ) => {
	// If this block is within the edited content-only section,
	// it has no parent section — it's temporarily fully editable.
	if ( isWithinEditedContentOnlySection( state, clientId ) ) {
		return undefined;
	}

	let current: string | undefined = clientId;
	let result;

	// If sections are nested, return the top level section block.
	// Don't return early.
	while ( ( current = state.blocks.parents.get( current ) ) ) {
		if ( isSectionBlockCandidate( state, current ) ) {
			result = current;
		}
	}
	return result;
};

/**
 * Returns whether the block is a contentOnly section.
 *
 * @param state    Global application state.
 * @param clientId Client Id of the block.
 *
 * @return Whether the block is a contentOnly section.
 */
export function isSectionBlock( state: State, clientId: string ) {
	// isWithinEditedContentOnlySection -
	// If the section is being edited or a parent section is being edited,
	// this block is temporarily not considered a section.
	//
	// getParentSectionBlock -
	// Only the top level section is considered the section,
	// a nested section is managed by its parent section.
	if (
		isWithinEditedContentOnlySection( state, clientId ) ||
		getParentSectionBlock( state, clientId )
	) {
		return false;
	}

	return isSectionBlockCandidate( state, clientId );
}

/**
 * Returns whether the block is displayed as a synced block, meaning a synced
 * pattern or a template part. A block that carries pattern metadata is
 * displayed as a pattern instead, so it is not considered synced.
 *
 * @param state    Global application state.
 * @param clientId Client Id of the block.
 *
 * @return Whether the block is displayed as a synced block.
 */
export function isSyncedBlock( state: State, clientId: string ) {
	const blockName = getBlockName( state, clientId );
	// Checked first so that the section lookup below, which walks the block's
	// ancestors, is only reached for the few blocks that can be synced.
	if ( blockName !== 'core/block' && blockName !== 'core/template-part' ) {
		return false;
	}

	const patternName = getBlockAttributes( state, clientId )?.metadata
		?.patternName;
	return ! ( patternName && isSectionBlock( state, clientId ) );
}

/**
 * Retrieves the client ID of the block that is a contentOnly section but is
 * currently being temporarily edited (contentOnly is deactivated).
 *
 * @param state Global application state.
 *
 * @return The client ID of the block being temporarily edited.
 */
export function getEditedContentOnlySection( state: State ) {
	return state.editedContentOnlySection;
}

export function isWithinEditedContentOnlySection(
	state: State,
	clientId: string
) {
	if ( ! state.editedContentOnlySection ) {
		return false;
	}

	if ( state.editedContentOnlySection === clientId ) {
		return true;
	}

	let current: string | undefined = clientId;
	while ( ( current = state.blocks.parents.get( current ) ) ) {
		if ( state.editedContentOnlySection === current ) {
			return true;
		}
	}
	return false;
}

/**
 * Returns the style attributes of multiple blocks.
 *
 * @param state     Global application state.
 * @param clientIds An array of block client IDs.
 *
 * @return An object where keys are client IDs and values are the corresponding block styles or undefined.
 */
export const getBlockStyles = createSelector(
	( state: State, clientIds: string[] ) =>
		clientIds.reduce< Record< string, unknown > >( ( styles, clientId ) => {
			styles[ clientId ] = state.blocks.attributes.get( clientId )?.style;
			return styles;
		}, {} ),
	( state: State, clientIds: string[] ) => [
		...clientIds.map(
			( clientId ) => state.blocks.attributes.get( clientId )?.style
		),
	]
);

/**
 * Retrieves the client ID of the block which contains the blocks
 * acting as "sections" in the editor. This is typically the "main content"
 * of the template/post.
 *
 * @param state Editor state.
 *
 * @return The section root client ID or undefined if not set.
 */
export function getSectionRootClientId( state: State ) {
	return state.settings?.[ sectionRootClientIdKey ];
}

/**
 * Returns whether the editor is considered zoomed out.
 *
 * @param state Global application state.
 * @return Whether the editor is zoomed.
 */
export function isZoomOut( state: State ) {
	return state.zoomLevel === 'auto-scaled' || state.zoomLevel < 100;
}

/**
 * Returns whether the zoom level.
 *
 * @param state Global application state.
 * @return Zoom level.
 */
export function getZoomLevel( state: State ) {
	return state.zoomLevel;
}

/**
 * Finds the closest block where the block is allowed to be inserted.
 *
 * @param state    Editor state.
 * @param name     Block name or names.
 * @param clientId Default insertion point.
 *
 * @return clientID of the closest container when the block name can be inserted.
 */
export function getClosestAllowedInsertionPoint(
	state: State,
	name: string[] | string,
	clientId: string = ''
) {
	const blockNames = Array.isArray( name ) ? name : [ name ];
	const areBlockNamesAllowedInClientId = ( id: string ) =>
		blockNames.every( ( currentName ) =>
			canInsertBlockType( state, currentName, id )
		);

	if ( areBlockNamesAllowedInClientId( clientId ) ) {
		return clientId;
	}

	return (
		getFallbackInsertionRoots( state, clientId ).find(
			areBlockNamesAllowedInClientId
		) ?? null
	);
}

export function getClosestAllowedInsertionPointForPattern(
	state: State,
	pattern: BlockPattern,
	clientId: string
) {
	const { allowedBlockTypes } = getSettings( state );
	const isAllowed = checkAllowListRecursive(
		getGrammar( pattern ),
		allowedBlockTypes
	);
	if ( ! isAllowed ) {
		return null;
	}
	const names = getGrammar( pattern ).map( ( { blockName: name } ) => name );
	// `getGrammar` drops the top level whitespace, the only unnamed blocks.
	return getClosestAllowedInsertionPoint(
		state,
		names as string[],
		clientId
	);
}

/**
 * Where the point where the next block will be inserted into.
 *
 * @param state
 * @return where the insertion point in the block editor is or null if none is set.
 */
export function getInsertionPoint( state: State ) {
	return state.insertionPoint;
}

/**
 * Returns true if the block is hidden anywhere, or false otherwise.
 *
 * This selector checks whether a block has visibility metadata set that would
 * hide it at any available viewport or everywhere. It's useful for flagging
 * blocks that have active visibility restrictions.
 *
 * A block is considered hidden anywhere if:
 * - blockVisibility is false (hidden everywhere)
 * - blockVisibility.viewport has any available viewport set to false (hidden at specific screen sizes)
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 *
 * @return Whether the block is hidden anywhere.
 */
export const isBlockHiddenAnywhere = ( state: State, clientId: string ) => {
	const blockName = getBlockName( state, clientId );
	if ( ! hasBlockSupport( blockName!, 'visibility', true ) ) {
		return false;
	}
	const attributes = state.blocks.attributes.get( clientId );
	// A viewport object or `false` hides a block; `true` carries no viewports.
	const blockVisibility = attributes?.metadata?.blockVisibility as
		Exclude< BlockVisibility, true > | undefined;

	if ( blockVisibility === false ) {
		return true;
	}

	if (
		typeof blockVisibility?.viewport === 'object' &&
		blockVisibility?.viewport !== null
	) {
		// Check if the block is hidden at any viewport.
		return Object.values( BLOCK_VISIBILITY_VIEWPORTS ).some(
			( viewport ) =>
				isViewportAvailable( state, viewport.key ) &&
				blockVisibility?.viewport?.[ viewport.key ] === false
		);
	}
	return false;
};

/**
 * Returns true if the block is hidden everywhere (blockVisibility is false).
 *
 * A block is considered hidden everywhere when blockVisibility is explicitly
 * set to false, which means it's hidden on all viewports.
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 *
 * @return Whether the block is hidden everywhere.
 */
export const isBlockHiddenEverywhere = ( state: State, clientId: string ) => {
	const blockName = getBlockName( state, clientId );
	if ( ! hasBlockSupport( blockName!, 'visibility', true ) ) {
		return false;
	}
	const attributes = state.blocks.attributes.get( clientId );
	const blockVisibility = attributes?.metadata?.blockVisibility;

	if ( blockVisibility === false ) {
		return true;
	}
	return false;
};

/**
 * Returns true if any parent block (immediate or further up the chain) is hidden everywhere.
 *
 * Checks all parent blocks in the hierarchy and returns true if any of them
 * is hidden everywhere.
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 *
 * @return Whether any parent block is hidden everywhere.
 */
export const isBlockParentHiddenEverywhere = (
	state: State,
	clientId: string
) => {
	const parents = getBlockParents( state, clientId );
	return parents.some( ( parentId ) =>
		isBlockHiddenEverywhere( state, parentId )
	);
};

/**
 * Returns true if the block is hidden at the given viewport.
 *
 * A block is considered hidden at a viewport if:
 * - blockVisibility is false (hidden everywhere)
 * - blockVisibility is an object with an available specified viewport set to false
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 * @param viewport Viewport to check ('desktop', 'tablet', 'mobile').
 *
 * @return Whether the block is hidden at the viewport.
 */
export const isBlockHiddenAtViewport = (
	state: State,
	clientId: string,
	viewport: string
) => {
	if ( isBlockHiddenEverywhere( state, clientId ) ) {
		return true;
	}

	const attributes = state.blocks.attributes.get( clientId );
	const blockVisibilityViewport = (
		attributes?.metadata?.blockVisibility as
			Exclude< BlockVisibility, boolean > | undefined
	 )?.viewport;
	if (
		typeof blockVisibilityViewport === 'object' &&
		blockVisibilityViewport !== null &&
		typeof viewport === 'string'
	) {
		const viewportKey = viewport.toLowerCase();

		return (
			isViewportAvailable( state, viewportKey ) &&
			blockVisibilityViewport?.[
				viewportKey as BlockVisibilityViewport
			] === false
		);
	}
	return false;
};

/**
 * Returns true if any parent block (immediate or further up the chain) is hidden at the given viewport.
 *
 * Checks all parent blocks in the hierarchy and returns true if any of them
 * is hidden at the specified viewport.
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 * @param viewport Viewport to check ('desktop', 'tablet', 'mobile').
 *
 * @return Whether any parent block is hidden at the viewport.
 */
export const isBlockParentHiddenAtViewport = (
	state: State,
	clientId: string,
	viewport: string
) => {
	const parents = getBlockParents( state, clientId );
	return parents.some( ( parentId ) =>
		isBlockHiddenAtViewport( state, parentId, viewport )
	);
};

/**
 * Returns whether a block is locked to prevent editing.
 *
 * This selector only reasons about block lock, not associated features
 * like `blockEditingMode` that might prevent user modifications to a block.
 * Currently there's also no way to prevent editing via `templateLock`.
 *
 * This distinction is important as this selector specifically drives the block lock UI
 * that a user interacts with. `blockEditingModes` aren't included as a user can't change
 * them.
 *
 * @param state    Global application state.
 * @param clientId ClientId of the block.
 *
 * @return Whether the block is currently locked.
 */
export function isEditLockedBlock( state: State, clientId: string ) {
	const attributes = getBlockAttributes( state, clientId );
	return !! attributes?.lock?.edit;
}

/**
 * Returns whether a block is locked to prevent moving.
 *
 * This selector only reasons about templateLock and block lock, not associated features
 * like `blockEditingMode` that might prevent user modifications to a block.
 *
 * This distinction is important as this selector specifically drives the block lock UI
 * that a user interacts with. `blockEditingModes` are excluded as a user can't change
 * them.
 *
 * @param state    Global application state.
 * @param clientId ClientId of the block.
 *
 * @return Whether the block is currently locked.
 */
export function isMoveLockedBlock( state: State, clientId: string ) {
	const attributes = getBlockAttributes( state, clientId );
	// If a block explicitly has `move` set to `false`, it turns off
	// any locking that might be inherited from a parent.
	if ( attributes?.lock?.move !== undefined ) {
		return !! attributes?.lock?.move;
	}

	const rootClientId = getBlockRootClientId( state, clientId );
	const templateLock = getTemplateLock( state, rootClientId );

	// While `contentOnly` templateLock does sometimes prevent moving, a user can't modify
	// this, so don't include it in this function. See the `canMoveBlock` selector
	// as an alternative.
	return templateLock === 'all';
}

/**
 * Returns whether a block is locked to prevent removal.
 *
 * This selector only reasons about templateLock and block lock, not associated features
 * like `blockEditingMode` that might prevent user modifications to a block.
 *
 * This distinction is important as this selector specifically drives the block lock UI
 * that a user interacts with. `blockEditingModes` are excluded as a user can't change
 * them.
 *
 * @param state    Global application state.
 * @param clientId ClientId of the block.
 *
 * @return Whether the block is currently locked.
 */
export function isRemoveLockedBlock( state: State, clientId: string ) {
	const attributes = getBlockAttributes( state, clientId );
	if ( attributes?.lock?.remove !== undefined ) {
		return !! attributes?.lock?.remove;
	}

	const rootClientId = getBlockRootClientId( state, clientId );
	const templateLock = getTemplateLock( state, rootClientId );

	// While `contentOnly` templateLock does sometimes prevent removal, a user can't modify
	// this, so don't include it in this function. See the `canRemoveBlock` selector
	// as an alternative.
	return templateLock === 'all' || templateLock === 'insert';
}

/**
 * Returns whether a block is locked.
 *
 * This selector only reasons about templateLock and block lock, not associated features
 * like `blockEditingMode` that might prevent user modifications to a block.
 *
 * This distinction is important as this selector specifically drives the block lock UI
 * that a user interacts with. `blockEditingModes` are excluded as a user can't change
 * them.
 *
 * @param state    Global application state.
 * @param clientId ClientId of the block.
 *
 * @return Whether the block is currently locked.
 */
export function isLockedBlock( state: State, clientId: string ) {
	return (
		isEditLockedBlock( state, clientId ) ||
		isMoveLockedBlock( state, clientId ) ||
		isRemoveLockedBlock( state, clientId )
	);
}

/**
 * Returns whether the list view content panel popover is open.
 *
 * @param state Global application state.
 *
 * @return Whether the popover is open.
 */
export function isListViewContentPanelOpen( state: State ) {
	return state.listViewContentPanelOpen;
}

/**
 * Returns whether a List View panel is opened.
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 *
 * @return Whether the panel is opened.
 */
export function isListViewPanelOpened( state: State, clientId: string ) {
	// If allOpen flag is set, all panels are open
	if ( state.openedListViewPanels?.allOpen ) {
		return true;
	}
	return state.openedListViewPanels?.panels?.[ clientId ] === true;
}

/**
 * Returns the List View expand revision number.
 *
 * This counter is used in the ListView component's key prop to force remounting.
 *
 * @param state Global application state.
 *
 * @return The expand revision number.
 */
export function getListViewExpandRevision( state: State ) {
	return state.listViewExpandRevision || 0;
}

/**
 * Returns whether a block instance participates in List View-specific UI for
 * its inner blocks.
 *
 * Intentionally private: this is the derived participation logic (block type
 * `listView` support and the `core/navigation` special case) shared by the List
 * View consumers. A `listView`-supporting block drops out when it has no inner
 * blocks and its `allowedBlocks` (`[]` or `false`) permits no block: the nested
 * List View panel would render no rows and no appender, so it is hidden rather
 * than shown empty. This is a signal, not a guarantee — a child naming this
 * block as its `parent` stays insertable regardless (see `canInsertBlockType`);
 * that edge case is accepted to keep the check cheap. Keeping the read internal
 * lets this computation evolve without a back-compat commitment.
 *
 * @param state    Global application state.
 * @param clientId Client ID of the block.
 *
 * @return Whether the block participates in List View-specific UI.
 */
export function shouldRenderBlockListView( state: State, clientId: string ) {
	const blockName = getBlockName( state, clientId );

	// The navigation block always participates; its List View is core to how it
	// is edited, regardless of how its menu is locked or populated.
	if ( blockName === 'core/navigation' ) {
		return true;
	}

	if ( ! hasBlockSupport( blockName!, 'listView' ) ) {
		return false;
	}

	// `allowedBlocks` permits no block when it is `[]` or `false`; an unset value
	// is unrestricted and is intentionally not matched.
	const allowedBlocks = getBlockListSettings(
		state,
		clientId
	)?.allowedBlocks;
	const isEmptyAndNoAllowedBlocks =
		getBlockOrder( state, clientId ).length === 0 &&
		( allowedBlocks === false ||
			( Array.isArray( allowedBlocks ) && allowedBlocks.length === 0 ) );

	return ! isEmptyAndNoAllowedBlocks;
}

/**
 * Returns the client IDs for the viewport modal, or null if
 * the modal is not open.
 *
 * @param state Global application state.
 *
 * @return Client IDs for the visibility modal, or null.
 */
export function getViewportModalClientIds( state: State ) {
	return state.viewportModalClientIds;
}

/**
 * Returns the requested inspector tab state, if any.
 *
 * @param state Global application state.
 *
 * @return The requested tab state with tabName and options, or null if no request is pending.
 */
export function getRequestedInspectorTab( state: State ) {
	return state.requestedInspectorTab;
}

export const DEFAULT_BLOCK_STYLE_STATE = {
	viewport: 'default',
	pseudo: 'default',
};

/**
 * Returns the globally selected viewport style state. When set to a value other
 * than 'default', block style edits in the inspector apply to that viewport.
 *
 * @param state Global application state.
 *
 * @return The selected viewport style state.
 */
export function getStyleStateViewport( state: State ) {
	return state.styleStateViewport ?? DEFAULT_BLOCK_STYLE_STATE.viewport;
}

/**
 * Returns whether Responsive editing is enabled. When enabled, the device
 * preview also drives which viewport block style edits are applied to.
 *
 * @param state Global application state.
 *
 * @return Whether Responsive editing is enabled.
 */
export function isResponsiveEditing( state: State ) {
	return state.isResponsiveEditing;
}

/**
 * Returns whether the selected style state is shown on the canvas.
 *
 * @param state    Global application state.
 * @param clientId The block client ID.
 *
 * @return Whether the selected style state is shown on the canvas.
 */
export function isSelectedBlockStyleStateShownOnCanvas(
	state: State,
	clientId: string
) {
	if ( state.selectedBlockStyleState?.clientId !== clientId ) {
		return true;
	}

	return state.selectedBlockStyleState.showStateOnCanvas ?? true;
}
