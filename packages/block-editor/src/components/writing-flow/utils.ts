import { __, sprintf } from '@wordpress/i18n';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import {
	serialize,
	createBlock,
	hasBlockSupport,
	findTransform,
	getBlockTransforms,
	getDefaultBlockName,
	switchToBlockType,
	store as blocksStore,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { DataRegistry } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import type { ClipboardEvent as ReactClipboardEvent } from 'react';
import { store as blockEditorStore } from '../../store';

export const requiresWrapperOnCopy = Symbol( 'requiresWrapperOnCopy' );

/**
 * Sets the clipboard data for the provided blocks, with both HTML and plain
 * text representations.
 *
 * @param event    Clipboard event.
 * @param blocks   Blocks to set as clipboard data.
 * @param registry The registry to select from.
 */
export function setClipboardBlocks(
	event: ClipboardEvent | ReactClipboardEvent,
	blocks: Block[],
	registry: DataRegistry
) {
	let _blocks: Block | Block[] = blocks;

	const [ firstBlock ] = blocks;

	if ( firstBlock ) {
		const firstBlockType = registry
			.select( blocksStore )
			.getBlockType( firstBlock.name );

		// Block types opt in through a private symbol key.
		if (
			( firstBlockType as unknown as Record< symbol, unknown > )[
				requiresWrapperOnCopy
			]
		) {
			const { getBlockRootClientId, getBlockName, getBlockAttributes } =
				registry.select( blockEditorStore );
			const wrapperBlockClientId = getBlockRootClientId(
				firstBlock.clientId
			);
			const wrapperBlockName = getBlockName( wrapperBlockClientId );

			if ( wrapperBlockName ) {
				// A named wrapper block exists, so it has attributes.
				_blocks = createBlock(
					wrapperBlockName,
					getBlockAttributes( wrapperBlockClientId! )!,
					_blocks
				);
			}
		}
	}

	const serialized = serialize( _blocks );

	// Copy and cut events carry clipboard data.
	event.clipboardData!.setData( 'text/plain', toPlainText( serialized ) );
	event.clipboardData!.setData( 'text/html', serialized );
}

/**
 * Returns the blocks the files transform into, one file at a time.
 *
 * @param files Files to transform.
 * @return A list of blocks.
 */
export function getBlocksFromFiles( files: File[] ): Block[] {
	const fileTransforms = getBlockTransforms( 'from' ).filter(
		( transform ) => transform.type === 'files'
	);

	return files.flatMap( ( file ) => {
		const transformation = findTransform( fileTransforms, ( transform ) =>
			// Files transforms define a matcher and a transform.
			transform.isMatch!( [ file ] )
		);
		return transformation ? transformation.transform!( [ file ] ) : [];
	} );
}

/**
 * Returns the blocks in a form that can be inserted into the parent, switching
 * the ones that can't be inserted as they are.
 *
 * @param blocks     Blocks to insert.
 * @param parentName Name of the parent block, or null at the root.
 * @param canInsert  Whether a block can be inserted into the parent.
 *
 * @return The insertable blocks, or null if a block has no insertable form.
 */
export function getInsertableBlocks(
	blocks: Block[],
	parentName: string | null,
	canInsert: ( block: Block ) => boolean
): Block[] | null {
	const defaultBlockName = getDefaultBlockName();
	const insertableBlocks: Block[] = [];

	for ( const block of blocks ) {
		if ( canInsert( block ) ) {
			insertableBlocks.push( block );
			continue;
		}

		// Paragraphs can't be inserted into a list, but the items of a list
		// made from them can.
		const parents =
			parentName &&
			( block.name === parentName
				? [ block ]
				: switchToBlockType( block, parentName ) );
		const innerBlocks = parents
			? parents.flatMap( ( parent ) => parent.innerBlocks )
			: [ block ];

		if ( innerBlocks.every( canInsert ) ) {
			insertableBlocks.push( ...innerBlocks );
			continue;
		}

		const defaultBlocks =
			defaultBlockName && switchToBlockType( block, defaultBlockName );

		if ( ! defaultBlocks || ! defaultBlocks.every( canInsert ) ) {
			return null;
		}

		insertableBlocks.push( ...defaultBlocks );
	}

	return insertableBlocks;
}

/**
 * Given a string of HTML representing serialized blocks, returns the plain
 * text extracted after stripping the HTML of any tags and fixing line breaks.
 *
 * @param html Serialized blocks.
 * @return The plain-text content with any html removed.
 */
function toPlainText( html: string ): string {
	// Manually handle BR tags as line breaks prior to `stripHTML` call
	html = html.replace( /<br>/g, '\n' );

	const plainText = stripHTML( html ).trim();

	// Merge any consecutive line breaks
	return plainText.replace( /\n\n+/g, '\n\n' );
}

/**
 * Makes the wrapper element an editing host, or stops it from being one. The
 * ARIA attributes travel with the editability: while the wrapper is the
 * active editing host it must present as a named multiline textbox, per the
 * WAI-ARIA textbox role, which requires an accessible name.
 *
 * @param node          Wrapper element.
 * @param value         Whether the wrapper should be an
 *                      editing host.
 * @param options
 * @param options.focus Move focus to the wrapper when it
 *                      becomes an editing host (Firefox does
 *                      not automatically move it). Default
 *                      true.
 *
 * @return Whether the wrapper is an editing host now.
 */
export function setContentEditableWrapper(
	node: HTMLElement,
	value: boolean,
	{ focus = true }: { focus?: boolean } = {}
): boolean {
	// Check first: this is called on every selection change, and setting
	// contentEditable triggers a style recalculation.
	if ( node.contentEditable === String( value ) ) {
		return value;
	}

	// The DOM stringifies the boolean.
	node.contentEditable = value as unknown as string;

	if ( ! value ) {
		node.removeAttribute( 'role' );
		node.removeAttribute( 'aria-multiline' );
		node.removeAttribute( 'aria-label' );
		return false;
	}

	// Only act as an editing host if the environment supports it (JSDOM
	// does not implement contentEditable): without editing host semantics
	// the wrapper must not claim focus or textbox semantics.
	if ( ! node.isContentEditable ) {
		node.removeAttribute( 'contenteditable' );
		return false;
	}

	// Expose the host as a named multiline textbox so it has a role and
	// accessible name once it takes focus. The label is generic because the
	// host can span several blocks.
	node.setAttribute( 'role', 'textbox' );
	node.setAttribute( 'aria-multiline', 'true' );
	node.setAttribute( 'aria-label', __( 'Editor canvas' ) );

	if ( focus ) {
		// Without preventScroll, focusing the wrapper scrolls the
		// viewport to the top of the wrapper.
		node.focus( { preventScroll: true } );
	}

	return true;
}

/**
 * Filters out blocks (including nested inner blocks) whose block type disables
 * `multiple` support when an instance already exists in the editor or earlier
 * in the same pasted batch.
 *
 * @param blocks            Parsed blocks to insert or replace with.
 * @param registry          Data registry used to query block state.
 * @param replacedClientIds Client IDs being replaced, whose existing instances
 *                          may be re-inserted by the replacement.
 *
 * @return Filtered blocks and the unique names of any omitted block types.
 */
export function filterSingleUseBlocks(
	blocks: Block[],
	registry: DataRegistry,
	replacedClientIds: string[] = []
): { blocks: Block[]; omittedBlockNames: string[] } {
	const { getBlocksByName, getClientIdsOfDescendants } =
		registry.select( blockEditorStore );

	let excludedClientIds: Set< string > | undefined;
	function getExcludedClientIds() {
		if ( ! excludedClientIds ) {
			excludedClientIds = new Set( [
				...replacedClientIds,
				...getClientIdsOfDescendants( replacedClientIds ),
			] );
		}
		return excludedClientIds;
	}

	const seenSingleUseNames = new Set< string >();
	const omittedBlockNames = new Set< string >();

	function filterBlocks( candidateBlocks: Block[] ): {
		blocks: Block[];
		changed: boolean;
	} {
		let changed = false;
		const filtered: Block[] = [];

		for ( const block of candidateBlocks ) {
			if ( ! hasBlockSupport( block.name, 'multiple', true ) ) {
				const existingClientIds = getBlocksByName( block.name );
				const hasExistingOutsideReplacement = replacedClientIds.length
					? existingClientIds.some(
							( id ) => ! getExcludedClientIds().has( id )
						)
					: existingClientIds.length > 0;

				if (
					seenSingleUseNames.has( block.name ) ||
					hasExistingOutsideReplacement
				) {
					omittedBlockNames.add( block.name );
					changed = true;
					continue;
				}

				seenSingleUseNames.add( block.name );
			}

			if ( block.innerBlocks.length ) {
				const innerResult = filterBlocks( block.innerBlocks );
				if ( innerResult.changed ) {
					changed = true;
					filtered.push( {
						...block,
						innerBlocks: innerResult.blocks,
					} );
					continue;
				}
			}

			filtered.push( block );
		}

		return {
			blocks: changed ? filtered : candidateBlocks,
			changed,
		};
	}

	return {
		blocks: filterBlocks( blocks ).blocks,
		omittedBlockNames: Array.from( omittedBlockNames ),
	};
}

/**
 * Filters duplicate single-use blocks out of pasted content and notifies the
 * user if any were skipped.
 *
 * @param blocks            Parsed blocks from the clipboard.
 * @param registry          Data registry.
 * @param replacedClientIds Client IDs being replaced, if any.
 *
 * @return Allowed blocks, or `null` when all non-empty pasted blocks were
 *         omitted so callers can cancel the paste without deleting selection.
 */
export function preparePasteBlocks(
	blocks: Block[],
	registry: DataRegistry,
	replacedClientIds: string[] = []
): Block[] | null {
	if ( ! blocks.length ) {
		return blocks;
	}

	const { blocks: allowedBlocks, omittedBlockNames } = filterSingleUseBlocks(
		blocks,
		registry,
		replacedClientIds
	);

	if ( omittedBlockNames.length ) {
		const { getBlockType } = registry.select( blocksStore );
		const { createWarningNotice } = registry.dispatch( noticesStore );

		for ( const blockName of omittedBlockNames ) {
			const title = getBlockType( blockName )?.title;
			const message = title
				? sprintf(
						// Translators: %s: Name of the block that can only be used once, e.g. "More".
						__( '"%s" can only be used once.' ),
						title
					)
				: __( 'This block can only be used once.' );

			createWarningNotice( message, {
				type: 'snackbar',
			} );
		}
	}

	return allowedBlocks.length ? allowedBlocks : null;
}
