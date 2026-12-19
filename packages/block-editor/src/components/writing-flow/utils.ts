import { __ } from '@wordpress/i18n';
import { __unstableStripHTML as stripHTML } from '@wordpress/dom';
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
import { store as blockEditorStore } from '../../store';
import { prepareCopiedBlocksKey } from '../../store/private-keys';

export const requiresWrapperOnCopy = Symbol( 'requiresWrapperOnCopy' );

/**
 * Serialize blocks for the clipboard. Every way of copying whole blocks goes
 * through here, so the private `prepareCopiedBlocksKey` setting is the last
 * chance for the host editor to keep document-scoped data off the clipboard.
 * Anything that identifies a block by an id that is only meaningful inside
 * this post - a note id, a suggestion marker - is meaningless (and actively
 * misleading) once the blocks are pasted somewhere else, and the clipboard
 * is the one path out of the editor that cannot be intercepted at the far
 * end.
 *
 * @param blocks   Blocks being copied.
 * @param settings The block editor settings.
 * @return The serialized blocks.
 */
export function serializeCopiedBlocks(
	blocks: Block[],
	settings?: Record< string | symbol, any >
): string {
	const prepare = settings?.[ prepareCopiedBlocksKey ];
	return serialize(
		typeof prepare === 'function' ? prepare( blocks ) : blocks
	);
}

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
	let _blocks: Block[] = blocks;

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
				_blocks = [
					createBlock(
						wrapperBlockName,
						getBlockAttributes( wrapperBlockClientId! )!,
						_blocks
					),
				];
			}
		}
	}

	const serialized = serializeCopiedBlocks(
		_blocks,
		registry.select( blockEditorStore ).getSettings()
	);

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
