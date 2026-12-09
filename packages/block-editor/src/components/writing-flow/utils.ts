import { __ } from '@wordpress/i18n';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
import { create, slice, toHTMLString } from '@wordpress/rich-text';
import {
	serialize,
	createBlock,
	findTransform,
	getBlockTransforms,
	getDefaultBlockName,
	switchToBlockType,
	store as blocksStore,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import type { DataRegistry } from '@wordpress/data';
import type { ClipboardEvent as ReactClipboardEvent } from 'react';
import { addBlockClipboardWrapper } from '../../utils/block-clipboard';
import { store as blockEditorStore } from '../../store';
import { getBoundAttributesForCopy } from '../provider/block-refs-provider';
import type { AttributesForCopy } from '../provider/types';

export const requiresWrapperOnCopy = Symbol( 'requiresWrapperOnCopy' );

export function getBoundPartialBlockForCopy(
	block: Block,
	partialBlock: Block,
	attributesForCopy: AttributesForCopy | undefined,
	{
		attributeKey,
		startOffset = 0,
		endOffset,
	}: { attributeKey?: string; startOffset?: number; endOffset?: number }
) {
	const boundAttributes = getBoundAttributesForCopy(
		block,
		attributesForCopy
	);
	if ( ! boundAttributes ) {
		return partialBlock;
	}
	const attributes = { ...partialBlock.attributes, ...boundAttributes };
	if ( Object.hasOwn( boundAttributes, attributeKey! ) ) {
		const value = create( {
			html: boundAttributes[ attributeKey! ] as string,
		} );
		attributes[ attributeKey! ] = toHTMLString( {
			value: slice( value, startOffset, endOffset ?? value.text.length ),
		} );
	}
	return { ...partialBlock, attributes };
}

export function getClipboardBlocksContent(
	blocks: Block[],
	registry: Pick< DataRegistry, 'select' >,
	attributesForCopy?: AttributesForCopy,
	{ addWrapper = false }: { addWrapper?: boolean } = {}
) {
	let hasBoundAttributes = false;
	function resolveBlockForCopy( block: Block ): Block {
		const boundAttributes = getBoundAttributesForCopy(
			block,
			attributesForCopy
		);
		const innerBlocks = block.innerBlocks.map( resolveBlockForCopy );
		const hasChangedInnerBlocks = innerBlocks.some(
			( innerBlock, index ) => innerBlock !== block.innerBlocks[ index ]
		);

		if ( ! boundAttributes && ! hasChangedInnerBlocks ) {
			return block;
		}

		hasBoundAttributes ||= !! boundAttributes;
		return {
			...block,
			attributes: boundAttributes
				? { ...block.attributes, ...boundAttributes }
				: block.attributes,
			innerBlocks,
		};
	}

	let blocksForCopy: Block | Block[] = blocks.map( resolveBlockForCopy );
	let hasWrapper = false;

	const [ firstBlock ] = blocks;

	if ( firstBlock && addWrapper ) {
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
				blocksForCopy = createBlock(
					wrapperBlockName,
					getBlockAttributes( wrapperBlockClientId! )!,
					blocksForCopy
				);
				hasWrapper = true;
			}
		}
	}

	const serialized = serialize( blocksForCopy );
	const html = hasWrapper
		? addBlockClipboardWrapper( serialized )
		: serialized;

	return { html, plainText: toPlainText( html ), hasBoundAttributes };
}

/**
 * Sets the clipboard data for the provided blocks, with both HTML and plain
 * text representations.
 *
 * @param event             Clipboard event.
 * @param blocks            Blocks to set as clipboard data.
 * @param registry          The registry to select from.
 * @param attributesForCopy Resolved bound attributes by block instance.
 */
export function setClipboardBlocks(
	event: ClipboardEvent | ReactClipboardEvent,
	blocks: Block[],
	registry: Pick< DataRegistry, 'select' >,
	attributesForCopy?: AttributesForCopy
) {
	const { html, plainText } = getClipboardBlocksContent(
		blocks,
		registry,
		attributesForCopy,
		{ addWrapper: true }
	);

	event.clipboardData!.setData( 'text/plain', plainText );
	event.clipboardData!.setData( 'text/html', html );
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
