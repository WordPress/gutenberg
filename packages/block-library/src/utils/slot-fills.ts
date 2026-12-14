import { createBlock, parse, serialize } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';

/**
 * The blocks a Pattern or Template Part block fills its Slot blocks with,
 * serialized, keyed by the name of the Slot. They're held in the block's
 * `slots` attribute in the editor, and saved as Override blocks inside it.
 */
export type SlotFills = Record< string, string >;

export const SLOT_BLOCK_NAME = 'core/slot';
export const OVERRIDE_BLOCK_NAME = 'core/override';

/**
 * Returns the name of a Slot block, if the block is one with a name.
 *
 * @param block The block.
 * @return The Slot's name, or undefined.
 */
export function getSlotName( block: Block ): string | undefined {
	const name = ( block.attributes as { name?: unknown } | undefined )?.name;
	return block.name === SLOT_BLOCK_NAME &&
		typeof name === 'string' &&
		name !== ''
		? name
		: undefined;
}

/**
 * Returns the serialized inner blocks of each Slot block in a synced pattern
 * or template part, keyed by the Slot's name. A Slot inside another Slot
 * belongs to that Slot's content, so it isn't included. When two Slots have
 * the same name, the first one is used.
 *
 * @param blocks The blocks to look through.
 * @param result The object to add the Slots to.
 * @return The serialized inner blocks, keyed by Slot name.
 */
export function getSerializedSlots(
	blocks: Block[],
	result: SlotFills = {}
): SlotFills {
	for ( const block of blocks ) {
		const name = getSlotName( block );
		if ( name !== undefined ) {
			if ( ! ( name in result ) ) {
				result[ name ] = serialize( block.innerBlocks );
			}
		} else if ( ! isSlotOwner( block ) ) {
			getSerializedSlots( block.innerBlocks, result );
		}
	}
	return result;
}

/**
 * Returns whether a block fills Slots of its own, so the Slots inside it
 * aren't Slots of the block around it.
 *
 * @param block The block.
 * @return Whether the block is a Pattern or Template Part block.
 */
function isSlotOwner( block: Block ): boolean {
	return block.name === 'core/block' || block.name === 'core/template-part';
}

/**
 * Replaces the inner blocks of each Slot block with its fill. Blocks that
 * don't change are returned as they are.
 *
 * @param blocks The blocks of the synced pattern or template part.
 * @param fills  The serialized fills, keyed by Slot name.
 * @return The blocks with the fills.
 */
export function applySlotFills( blocks: Block[], fills: SlotFills ): Block[] {
	if ( ! Object.keys( fills ).length ) {
		return blocks;
	}
	// Only the first Slot with a name is filled, as on the front end.
	const filled = new Set< string >();
	return mapSlots( blocks, ( block, name ) => {
		if ( typeof fills[ name ] !== 'string' || filled.has( name ) ) {
			return block;
		}
		filled.add( name );
		return { ...block, innerBlocks: parse( fills[ name ] ) };
	} );
}

/**
 * Puts the inner blocks of the source's Slot blocks back into the matching
 * Slots of edited blocks, so that edits outside the Slots can be saved to the
 * source without the fills.
 *
 * @param editedBlocks The edited blocks, with fills.
 * @param sourceBlocks The blocks of the synced pattern or template part.
 * @return The edited blocks with the source's Slot content.
 */
export function restoreSlotContent(
	editedBlocks: Block[],
	sourceBlocks: Block[]
): Block[] {
	const sourceSlots: Record< string, Block[] > = {};
	mapSlots( sourceBlocks, ( block, name ) => {
		if ( ! ( name in sourceSlots ) ) {
			sourceSlots[ name ] = block.innerBlocks;
		}
		return block;
	} );
	// Only the first Slot with a name is filled, so only its content is
	// restored.
	const restored = new Set< string >();
	return mapSlots( editedBlocks, ( block, name ) => {
		if ( ! ( name in sourceSlots ) || restored.has( name ) ) {
			return block;
		}
		restored.add( name );
		return { ...block, innerBlocks: sourceSlots[ name ] };
	} );
}

/**
 * Calls a function on each Slot block of a synced pattern or template part,
 * and returns the blocks with each Slot replaced by what the function returns.
 *
 * @param blocks   The blocks.
 * @param callback Returns the new Slot block.
 * @return The blocks, the same array when nothing changes.
 */
function mapSlots(
	blocks: Block[],
	callback: ( block: Block, name: string ) => Block
): Block[] {
	let hasChanged = false;
	const nextBlocks = blocks.map( ( block ) => {
		const name = getSlotName( block );
		let nextBlock = block;
		if ( name !== undefined ) {
			nextBlock = callback( block, name );
		} else if ( ! isSlotOwner( block ) ) {
			const innerBlocks = mapSlots( block.innerBlocks, callback );
			if ( innerBlocks !== block.innerBlocks ) {
				nextBlock = { ...block, innerBlocks };
			}
		}
		hasChanged ||= nextBlock !== block;
		return nextBlock;
	} );
	return hasChanged ? nextBlocks : blocks;
}

/**
 * Returns the fills updated with the inner blocks of each Slot in the edited
 * blocks. A Slot whose inner blocks match the source's has its fill removed.
 *
 * @param fills        The current fills.
 * @param editedBlocks The edited blocks.
 * @param sourceSlots  The source's serialized Slots, keyed by name.
 * @param canAddFills  Whether a Slot without a fill can be given one. Only
 *                     changes made by the user should add a fill, not
 *                     changes blocks make to themselves when they load.
 * @return The updated fills, or undefined when there are none.
 */
export function updateSlotFills(
	fills: SlotFills | undefined,
	editedBlocks: Block[],
	sourceSlots: SlotFills,
	canAddFills: boolean
): SlotFills | undefined {
	const nextFills: SlotFills = { ...fills };
	for ( const [ name, markup ] of Object.entries(
		getSerializedSlots( editedBlocks )
	) ) {
		if ( ! ( name in sourceSlots ) ) {
			continue;
		}
		if ( markup === sourceSlots[ name ] ) {
			delete nextFills[ name ];
		} else if ( name in nextFills || canAddFills ) {
			nextFills[ name ] = markup;
		}
	}
	return Object.keys( nextFills ).length ? nextFills : undefined;
}

/**
 * Returns the fills saved as Override blocks inside a Pattern or Template
 * Part block.
 *
 * @param innerBlocks The block's parsed inner blocks.
 * @return The fills, or undefined when there are none.
 */
export function getFillsFromOverrideBlocks(
	innerBlocks: Block[]
): SlotFills | undefined {
	const fills: SlotFills = {};
	for ( const block of innerBlocks ) {
		const name = ( block.attributes as { name?: unknown } ).name;
		if (
			block.name === OVERRIDE_BLOCK_NAME &&
			typeof name === 'string' &&
			! ( name in fills )
		) {
			fills[ name ] = serialize( block.innerBlocks );
		}
	}
	return Object.keys( fills ).length ? fills : undefined;
}

/**
 * Returns whether a Pattern or Template Part block's parsed inner blocks hold
 * Override blocks.
 *
 * @param innerBlocks The block's parsed inner blocks.
 * @return Whether there are Override blocks.
 */
export function hasOverrideBlocks( innerBlocks: Block[] ): boolean {
	return innerBlocks.some( ( block ) => block.name === OVERRIDE_BLOCK_NAME );
}

/**
 * Returns an Override block for each fill, to save inside a Pattern or
 * Template Part block.
 *
 * @param fills The fills.
 * @return The Override blocks.
 */
export function createOverrideBlocks( fills: SlotFills | undefined ): Block[] {
	return Object.entries( fills ?? {} )
		.filter( ( [ , markup ] ) => typeof markup === 'string' )
		.map( ( [ name, markup ] ) =>
			createBlock( OVERRIDE_BLOCK_NAME, { name }, parse( markup ) )
		);
}
