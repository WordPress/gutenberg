import { useDispatch, useRegistry } from '@wordpress/data';
import { useMemo, useState } from '@wordpress/element';
import { store as blockEditorStore } from '@wordpress/block-editor';
import type { Block } from '@wordpress/blocks';
import {
	applyInnerBlocksOverrides,
	getInnerBlocksOverrides,
	getSerializedOverrideAreas,
	updateInnerBlocksOverrides,
} from './inner-blocks-overrides';

type Overrides = Record< string, Record< string, unknown > >;

interface UseInnerBlocksOverridesOptions {
	/** Client ID of the block that owns the overrides. */
	clientId: string;
	/** The blocks of the pattern or template part, without overrides. */
	blocks: Block[];
	/** The owner block's `content` attribute. */
	content: Overrides | undefined;
	/** Sets the owner block's attributes. */
	setAttributes: ( attributes: { content?: Overrides } ) => void;
	/** Whether the instance's overrides are shown and edited. */
	isEnabled?: boolean;
}

interface UseInnerBlocksOverridesResult {
	/** Whether the blocks contain a Group whose inner blocks can be overridden. */
	hasOverrideAreas: boolean;
	/** Whether the instance overrides the inner blocks of any Group. */
	hasInnerBlocksOverrides: boolean;
	/** The blocks to give the canvas, with the instance's overrides. */
	value: Block[];
	/** Writes changes made in the canvas back to the overrides. */
	onInput: ( blocks: Block[] ) => void;
	/** Writes changes made in the canvas back to the overrides. */
	onChange: ( blocks: Block[] ) => void;
}

/**
 * Lets the inner blocks of a Group in a synced pattern or template part be
 * overridden by the block that shows it. The overrides are stored serialized
 * in the block's `content` attribute, under the Group's name, as
 * `innerBlocks`.
 *
 * @param options               Options.
 * @param options.clientId      Client ID of the block that owns the overrides.
 * @param options.blocks        The blocks of the pattern or template part, without overrides.
 * @param options.content       The owner block's `content` attribute.
 * @param options.setAttributes Sets the owner block's attributes.
 * @param options.isEnabled     Whether the instance's overrides are shown and edited.
 * @return The value and change handlers to give the canvas.
 */
export default function useInnerBlocksOverrides( {
	clientId,
	blocks,
	content,
	setAttributes,
	isEnabled = true,
}: UseInnerBlocksOverridesOptions ): UseInnerBlocksOverridesResult {
	const registry = useRegistry();
	const { __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );

	const originalAreas = useMemo(
		() => ( isEnabled ? getSerializedOverrideAreas( blocks ) : {} ),
		[ blocks, isEnabled ]
	);
	const hasOverrideAreas = Object.keys( originalAreas ).length > 0;
	// A string, so that edits to other overrides, which change `content`,
	// don't parse the inner blocks again and reset the canvas.
	const overridesKey = hasOverrideAreas
		? JSON.stringify( getInnerBlocksOverrides( content ) )
		: '';
	const blocksWithOverrides = useMemo(
		() =>
			overridesKey
				? applyInnerBlocksOverrides(
						blocks,
						JSON.parse( overridesKey )
					)
				: blocks,
		[ blocks, overridesKey ]
	);
	// The blocks last edited in the canvas. They're given back as the value
	// while they match the overrides, so that the canvas isn't reset.
	const [ editedBlocks, setEditedBlocks ] = useState< {
		value: Block[];
		blocks: Block[];
		key: string;
	} | null >( null );
	const value =
		editedBlocks &&
		editedBlocks.blocks === blocks &&
		editedBlocks.key === overridesKey
			? editedBlocks.value
			: blocksWithOverrides;

	const update = ( nextBlocks: Block[], isPersistent: boolean ) => {
		// Read the attribute from the store, as other overrides may have
		// changed it since the last render.
		const currentContent = registry
			.select( blockEditorStore )
			.getBlockAttributes( clientId )?.content as Overrides | undefined;
		const nextContent = updateInnerBlocksOverrides(
			currentContent,
			nextBlocks,
			originalAreas
		) as Overrides | undefined;
		const nextKey = JSON.stringify(
			getInnerBlocksOverrides( nextContent )
		);
		setEditedBlocks( { value: nextBlocks, blocks, key: nextKey } );
		if (
			nextKey !==
			JSON.stringify( getInnerBlocksOverrides( currentContent ) )
		) {
			if ( ! isPersistent ) {
				__unstableMarkNextChangeAsNotPersistent();
			}
			setAttributes( { content: nextContent } );
		}
	};

	return {
		hasOverrideAreas,
		hasInnerBlocksOverrides: !! overridesKey && overridesKey !== '{}',
		value,
		onInput: ( nextBlocks ) => update( nextBlocks, false ),
		onChange: ( nextBlocks ) => update( nextBlocks, true ),
	};
}
