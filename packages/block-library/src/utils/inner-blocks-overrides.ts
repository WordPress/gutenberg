import { createBlock, parse, serialize } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';

type Overrides = Record< string, Record< string, unknown > | undefined >;

type AreaMetadata = {
	name?: string;
	bindings?: Record< string, { source?: string } | undefined >;
};

/**
 * Returns the name a block is given in its pattern.
 *
 * @param block The block.
 * @return The block's name, if it has one.
 */
function getAreaName( block: Block ): string | undefined {
	return ( block.attributes?.metadata as AreaMetadata | undefined )?.name;
}

/**
 * Returns whether a block in a synced pattern is a pattern overrides area: a
 * Group block whose inner blocks, rather than its attributes, can be changed
 * in each instance of the pattern.
 *
 * @param block The block to test.
 * @return Whether the block's inner blocks can be overridden.
 */
export function isInnerBlocksOverrideArea( block: Block ): boolean {
	return (
		block.name === 'core/group' &&
		!! getAreaName( block ) &&
		( block.attributes?.metadata as AreaMetadata | undefined )?.bindings
			?.__default?.source === 'core/pattern-overrides'
	);
}

/**
 * Returns the serialized inner blocks of each pattern overrides area in a
 * pattern's blocks, keyed by the area's name.
 *
 * @param blocks The blocks to look through.
 * @param result The object to add the areas to.
 * @return The serialized inner blocks, keyed by area name.
 */
export function getSerializedOverrideAreas(
	blocks: Block[],
	result: Record< string, string > = {}
): Record< string, string > {
	for ( const block of blocks ) {
		if ( isInnerBlocksOverrideArea( block ) ) {
			result[ getAreaName( block )! ] = serialize( block.innerBlocks );
		} else {
			getSerializedOverrideAreas( block.innerBlocks, result );
		}
	}
	return result;
}

/**
 * Returns the inner blocks overrides held in a pattern instance's `content`
 * attribute, keyed by area name.
 *
 * @param content The pattern instance's `content` attribute.
 * @return The serialized inner blocks, keyed by area name.
 */
export function getInnerBlocksOverrides(
	content: Overrides | undefined
): Record< string, string > {
	const result: Record< string, string > = {};
	for ( const [ name, values ] of Object.entries( content ?? {} ) ) {
		if ( typeof values?.innerBlocks === 'string' ) {
			result[ name ] = values.innerBlocks;
		}
	}
	return result;
}

/**
 * Replaces the inner blocks of each pattern overrides area with the instance's
 * overrides. Blocks that don't change are returned as they are.
 *
 * @param blocks    The pattern's blocks.
 * @param overrides The serialized inner blocks, keyed by area name.
 * @return The blocks with the overrides applied.
 */
export function applyInnerBlocksOverrides(
	blocks: Block[],
	overrides: Record< string, string >
): Block[] {
	if ( ! Object.keys( overrides ).length ) {
		return blocks;
	}
	let hasChanged = false;
	const nextBlocks = blocks.map( ( block ) => {
		if ( isInnerBlocksOverrideArea( block ) ) {
			const override = overrides[ getAreaName( block )! ];
			if ( typeof override !== 'string' ) {
				return block;
			}
			hasChanged = true;
			return { ...block, innerBlocks: parse( override ) };
		}
		const innerBlocks = applyInnerBlocksOverrides(
			block.innerBlocks,
			overrides
		);
		if ( innerBlocks === block.innerBlocks ) {
			return block;
		}
		hasChanged = true;
		return { ...block, innerBlocks };
	} );
	return hasChanged ? nextBlocks : blocks;
}

/**
 * Returns the `content` attribute updated with the inner blocks of each
 * pattern overrides area in the edited blocks. An area whose inner blocks
 * match the pattern's has its override removed.
 *
 * @param content       The pattern instance's `content` attribute.
 * @param editedBlocks  The instance's blocks, as edited.
 * @param originalAreas The pattern's own serialized areas, keyed by name.
 * @return The updated `content` attribute, or `undefined` when it's empty.
 */
export function updateInnerBlocksOverrides(
	content: Overrides | undefined,
	editedBlocks: Block[],
	originalAreas: Record< string, string >
): Overrides | undefined {
	const nextContent: Overrides = { ...content };
	const editedAreas = getSerializedOverrideAreas( editedBlocks );
	for ( const [ name, serialized ] of Object.entries( editedAreas ) ) {
		const { innerBlocks, ...values } = nextContent[ name ] ?? {};
		if ( serialized !== originalAreas[ name ] ) {
			nextContent[ name ] = { ...values, innerBlocks: serialized };
		} else if ( Object.keys( values ).length ) {
			nextContent[ name ] = values;
		} else {
			delete nextContent[ name ];
		}
	}
	return Object.keys( nextContent ).length ? nextContent : undefined;
}

const OVERRIDE_BLOCK_NAME = 'core/override';

/**
 * Returns whether a Template Part block's inner blocks hold Override blocks,
 * as they do in a template that overrides a Group of the template part.
 *
 * @param innerBlocks The Template Part block's parsed inner blocks.
 * @return Whether there are Override blocks.
 */
export function hasOverrideBlocks( innerBlocks: Block[] ): boolean {
	return innerBlocks.some( ( block ) => block.name === OVERRIDE_BLOCK_NAME );
}

/**
 * Returns the overrides held by the Override blocks inside a Template Part
 * block, keyed by the name of the Group each one overrides.
 *
 * @param innerBlocks The Template Part block's parsed inner blocks.
 * @return The overrides, as the Template Part block's `content` attribute.
 */
export function getOverridesFromOverrideBlocks(
	innerBlocks: Block[]
): Overrides | undefined {
	const content: Overrides = {};
	for ( const block of innerBlocks ) {
		const name = ( block.attributes as { name?: unknown } ).name;
		if ( block.name === OVERRIDE_BLOCK_NAME && typeof name === 'string' ) {
			content[ name ] = { innerBlocks: serialize( block.innerBlocks ) };
		}
	}
	return Object.keys( content ).length ? content : undefined;
}

/**
 * Returns Override blocks for the overrides in a Template Part block's
 * `content` attribute, so they can be saved as its inner blocks.
 *
 * @param content The Template Part block's `content` attribute.
 * @return One Override block for each Group whose inner blocks are overridden.
 */
export function createOverrideBlocks(
	content: Overrides | undefined
): Block[] {
	return Object.entries( getInnerBlocksOverrides( content ) ).map(
		( [ name, markup ] ) =>
			createBlock( OVERRIDE_BLOCK_NAME, { name }, parse( markup ) )
	);
}
