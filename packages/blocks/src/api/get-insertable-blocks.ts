import { switchToBlockType } from './factory';
import { getDefaultBlockName } from './registration';
import type { Block } from '../types';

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

		// A parent form with no inner blocks would drop the content.
		if ( innerBlocks.length && innerBlocks.every( canInsert ) ) {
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
