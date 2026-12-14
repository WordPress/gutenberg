/**
 * The blocks that show a synced pattern or template part, and fill each of its
 * Slot blocks with their own inner blocks.
 */
export const SLOT_OWNERS = [ 'core/block', 'core/template-part' ];

/**
 * Checks whether a block is a Slot block: a named area of a synced pattern or
 * template part that each block showing it fills with its own inner blocks.
 *
 * @param blockName  The block's name.
 * @param attributes The block's attributes.
 *
 * @return Whether the block is a Slot block with a name.
 */
export function isSlotBlock(
	blockName: string | null | undefined,
	attributes: object | null | undefined
): boolean {
	const name = ( attributes as { name?: unknown } | null | undefined )?.name;
	return blockName === 'core/slot' && typeof name === 'string' && name !== '';
}
