import { __, sprintf } from '@wordpress/i18n';
import { speak } from '@wordpress/a11y';
import { createElement, useCallback } from '@wordpress/element';
import { useDispatch, useSelect } from '@wordpress/data';
import {
	createBlock,
	createBlocksFromInnerBlocksTemplate,
} from '@wordpress/blocks';
import {
	BlockIcon,
	store as blockEditorStore,
	privateApis as blockEditorPrivateApis,
} from '@wordpress/block-editor';
import { unlock } from '../../lock-unlock';
import type {
	InserterBlockItem,
	LinkSuggestionItem,
	UseBlockSuggestionsOptions,
} from '../types';

const { searchItems, normalizeString } = unlock( blockEditorPrivateApis );

/**
 * The `type` of a suggestion that inserts a block rather than setting a link.
 */
export const BLOCK_SUGGESTION_TYPE = 'block';

/**
 * Whether a suggestion inserts a block rather than setting a link.
 *
 * The `type` alone is not enough: a site can register a post type called
 * "block", whose results arrive with that type. Only a block suggestion
 * carries the inserter item it was made from.
 *
 * @param suggestion A link suggestion.
 * @return Whether it is a block suggestion.
 */
export function isBlockSuggestion(
	suggestion?: LinkSuggestionItem
): suggestion is LinkSuggestionItem & { blockItemId: string } {
	return (
		suggestion?.type === BLOCK_SUGGESTION_TYPE &&
		typeof suggestion.blockItemId === 'string'
	);
}

/**
 * The link variations are left out: searching already finds the pages, posts
 * and terms they would link to.
 */
const EXCLUDED_BLOCK_NAMES = [ 'core/navigation-link' ];

// Match on what a block is called, not on its description or category, which
// would list blocks for words that only happen to describe them.
const SEARCH_FIELDS = [
	{ get: ( item: InserterBlockItem ) => item.title },
	{ get: ( item: InserterBlockItem ) => item.keywords },
];

/**
 * Adds the blocks that match a search to the link suggestions.
 *
 * A block whose title starts with the search is what was asked for by name,
 * so it goes before the links. Any other matching block goes after them.
 *
 * @param suggestions Link suggestions.
 * @param blockItems  Inserter items the Navigation allows.
 * @param searchTerm  What the user typed.
 * @return The suggestions, with any matching blocks added.
 */
export function addBlockSuggestions(
	suggestions: LinkSuggestionItem[],
	blockItems: InserterBlockItem[],
	searchTerm?: string
): LinkSuggestionItem[] {
	if ( ! searchTerm?.trim() ) {
		return suggestions;
	}

	const matches: InserterBlockItem[] = searchItems( blockItems, searchTerm, {
		fields: SEARCH_FIELDS,
		filter: ( item: InserterBlockItem ) =>
			! item.isDisabled && ! EXCLUDED_BLOCK_NAMES.includes( item.name ),
	} );

	if ( ! matches.length ) {
		return suggestions;
	}

	const search = normalizeString( searchTerm.trim() );
	const before: LinkSuggestionItem[] = [];
	const after: LinkSuggestionItem[] = [];

	for ( const item of matches ) {
		const suggestion: LinkSuggestionItem = {
			id: item.id,
			blockItemId: item.id,
			type: BLOCK_SUGGESTION_TYPE,
			title: item.title,
			icon: createElement( BlockIcon, {
				icon: item.icon as Parameters<
					typeof BlockIcon
				>[ 0 ][ 'icon' ],
			} ),
			typeLabel: __( 'Block' ),
		};

		if ( normalizeString( item.title ).startsWith( search ) ) {
			before.push( suggestion );
		} else {
			after.push( suggestion );
		}
	}

	return [ ...before, ...suggestions, ...after ];
}

/**
 * Lists the blocks a Navigation allows in a link's search results, and
 * inserts the one that is chosen.
 *
 * The allowed blocks are read when a search runs, not subscribed to, so an
 * open link UI does no work as the editor changes.
 *
 * @param options                   Hook options.
 * @param options.clientId          Client ID of the link or submenu.
 * @param options.isEnabled         Whether to list blocks at all.
 * @param options.allowedBlockNames Names of the blocks to list.
 *                                  Every allowed block is listed
 *                                  when left out, and none when
 *                                  empty.
 * @param options.onBlockInsert     Called with the inserted block by a
 *                                  caller that tracks the new link,
 *                                  such as the list view.
 * @param options.onClose           Closes the link UI.
 * @return The `transformSuggestions` to give LinkControl, and the handler for a chosen
 * block suggestion.
 */
export function useBlockSuggestions( {
	clientId,
	isEnabled,
	allowedBlockNames,
	onBlockInsert,
	onClose,
}: UseBlockSuggestionsOptions ) {
	const {
		getBlockIndex,
		getBlockOrder,
		getBlockRootClientId,
		getInserterItems,
	} = useSelect( blockEditorStore );
	const { insertBlock, replaceBlock } = useDispatch( blockEditorStore );

	const transformSuggestions = useCallback(
		(
			suggestions: LinkSuggestionItem[],
			{
				isInitialSuggestions,
				searchTerm,
			}: { isInitialSuggestions?: boolean; searchTerm?: string }
		) => {
			// An empty list asks for no blocks.
			if ( isInitialSuggestions || allowedBlockNames?.length === 0 ) {
				return suggestions;
			}

			const items = getInserterItems(
				getBlockRootClientId( clientId ) ?? undefined
			) as InserterBlockItem[];
			const blockItems = allowedBlockNames
				? items.filter( ( { name } ) =>
						allowedBlockNames.includes( name )
					)
				: items;

			return addBlockSuggestions( suggestions, blockItems, searchTerm );
		},
		[ clientId, getBlockRootClientId, getInserterItems, allowedBlockNames ]
	);

	const insertBlockFromSuggestion = ( itemId: string ) => {
		const rootClientId = getBlockRootClientId( clientId ) ?? undefined;
		const item = (
			getInserterItems( rootClientId ) as InserterBlockItem[]
		 ).find( ( { id } ) => id === itemId );

		if ( ! item ) {
			return;
		}

		const block = createBlock(
			item.name,
			item.initialAttributes,
			createBlocksFromInnerBlocksTemplate(
				item.innerBlocks as Parameters<
					typeof createBlocksFromInnerBlocksTemplate
				>[ 0 ]
			)
		);
		const index = getBlockIndex( clientId );

		if ( onBlockInsert ) {
			// A caller that tracks the new link, such as the list view, removes
			// it itself once told about the block, as with the "Add block" pane.
			insertBlock( block, index, rootClientId, false );
			onBlockInsert( block );
		} else if ( getBlockOrder( clientId ).length ) {
			// A submenu keeps its items, so the block goes before it, where the
			// "Add block" pane puts it.
			insertBlock( block, index, rootClientId );
			onClose?.();
		} else {
			// An empty link is replaced by the block.
			replaceBlock( clientId, block );
		}

		speak(
			sprintf(
				/* translators: %s: The title of the block that was added. */
				__( '%s block added.' ),
				item.title
			)
		);
	};

	return {
		transformSuggestions: isEnabled ? transformSuggestions : undefined,
		insertBlockFromSuggestion,
	};
}
