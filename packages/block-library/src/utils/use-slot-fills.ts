import { useDispatch, useRegistry } from '@wordpress/data';
import { useMemo, useState } from '@wordpress/element';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { serialize } from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import {
	applySlotFills,
	getSerializedSlots,
	restoreSlotContent,
	updateSlotFills,
} from './slot-fills';
import type { SlotFills } from './slot-fills';

/**
 * A change handler, as `useInnerBlocksProps` and `useEntityBlockEditor` use,
 * with the options that come with a change, such as the selection.
 */
type ChangeHandler< Options > = (
	blocks: Block[],
	options: Options
) => unknown;

interface UseSlotFillsOptions< Options > {
	/** Client ID of the Pattern or Template Part block. */
	clientId: string;
	/** The blocks of the synced pattern or template part. */
	blocks: Block[];
	/** The block's `slots` attribute. */
	fills: SlotFills | undefined;
	/** Sets the block's attributes. */
	setAttributes: ( attributes: { slots?: SlotFills } ) => void;
	/** Saves a change made outside the Slots to the source, if it can be edited here. */
	onSourceChange?: ChangeHandler< Options >;
	/** Saves an input made outside the Slots to the source, if it can be edited here. */
	onSourceInput?: ChangeHandler< Options >;
}

interface UseSlotFillsResult< Options > {
	/** Whether the synced pattern or template part has Slot blocks. */
	hasSlots: boolean;
	/** The blocks to give the canvas, with the fills. */
	value: Block[];
	/** Saves an input made in the canvas. */
	onInput: ( blocks: Block[], options: Options ) => void;
	/** Saves a change made in the canvas. */
	onChange: ( blocks: Block[], options: Options ) => void;
	/** The names of fills that no Slot uses any more. */
	unusedFillNames: string[];
}

type EditedBlocks = {
	/** The blocks given back to the canvas. */
	value: Block[];
	/** The source blocks they were edited from. */
	sourceBlocks: Block[];
	/** The source blocks saved from them, when an edit was made outside the Slots. */
	savedSourceBlocks?: Block[];
	/** The fills they were saved to. */
	fillsKey: string;
};

/**
 * Fills the Slot blocks of a synced pattern or template part with the inner
 * blocks a Pattern or Template Part block holds for them, and saves what's
 * edited in a Slot to that block's `slots` attribute. When `onSourceChange`
 * is given, edits outside the Slots are saved to the source.
 *
 * @param options                Options.
 * @param options.clientId       Client ID of the Pattern or Template Part block.
 * @param options.blocks         The blocks of the synced pattern or template part.
 * @param options.fills          The block's `slots` attribute.
 * @param options.setAttributes  Sets the block's attributes.
 * @param options.onSourceChange Saves a change made outside the Slots to the source.
 * @param options.onSourceInput  Saves an input made outside the Slots to the source.
 * @return The value and change handlers to give the canvas.
 */
export default function useSlotFills< Options = unknown >( {
	clientId,
	blocks,
	fills,
	setAttributes,
	onSourceChange,
	onSourceInput,
}: UseSlotFillsOptions< Options > ): UseSlotFillsResult< Options > {
	const registry = useRegistry();
	const { __unstableMarkNextChangeAsNotPersistent } =
		useDispatch( blockEditorStore );

	const sourceSlots = useMemo(
		() => getSerializedSlots( blocks ),
		[ blocks ]
	);
	const hasSlots = Object.keys( sourceSlots ).length > 0;
	const serializedSource = useMemo(
		() => ( hasSlots && onSourceChange ? serialize( blocks ) : '' ),
		[ blocks, hasSlots, onSourceChange ]
	);
	// A string, so that a new object with the same fills doesn't parse the
	// fills again and reset the canvas.
	const fillsKey = hasSlots ? JSON.stringify( fills ?? {} ) : '';
	const blocksWithFills = useMemo(
		() =>
			fillsKey
				? applySlotFills( blocks, JSON.parse( fillsKey ) )
				: blocks,
		[ blocks, fillsKey ]
	);

	// The blocks last edited in the canvas. They're given back as the value
	// while the source and the fills are the ones they were saved to, so the
	// canvas isn't reset after each edit.
	const [ editedBlocks, setEditedBlocks ] = useState< EditedBlocks | null >(
		null
	);
	const value =
		editedBlocks &&
		editedBlocks.fillsKey === fillsKey &&
		( editedBlocks.sourceBlocks === blocks ||
			editedBlocks.savedSourceBlocks === blocks )
			? editedBlocks.value
			: blocksWithFills;

	const update = (
		nextBlocks: Block[],
		options: Options,
		isPersistent: boolean
	) => {
		// Read the attribute from the store, as it may have changed since the
		// last render.
		const currentFills = registry
			.select( blockEditorStore )
			.getBlockAttributes( clientId )?.slots as SlotFills | undefined;
		const nextFills = updateSlotFills(
			currentFills,
			nextBlocks,
			sourceSlots,
			isPersistent
		);
		const nextFillsKey = JSON.stringify( nextFills ?? {} );

		let savedSourceBlocks: Block[] | undefined;
		const saveSource = isPersistent ? onSourceChange : onSourceInput;
		if ( saveSource ) {
			const nextSourceBlocks = restoreSlotContent( nextBlocks, blocks );
			if ( serialize( nextSourceBlocks ) !== serializedSource ) {
				savedSourceBlocks = nextSourceBlocks;
			}
		}

		setEditedBlocks( {
			value: nextBlocks,
			sourceBlocks: blocks,
			savedSourceBlocks,
			fillsKey: nextFillsKey,
		} );
		if ( nextFillsKey !== JSON.stringify( currentFills ?? {} ) ) {
			if ( ! isPersistent ) {
				__unstableMarkNextChangeAsNotPersistent();
			}
			setAttributes( { slots: nextFills } );
		}
		if ( savedSourceBlocks ) {
			saveSource!( savedSourceBlocks, options );
		}
	};

	// Only once the source has loaded, so fills aren't reported as unused
	// before then.
	const unusedFillNames = blocks.length
		? Object.keys( fills ?? {} ).filter(
				( name ) => ! ( name in sourceSlots )
			)
		: [];

	return {
		hasSlots,
		value,
		onInput: ( nextBlocks, options ) =>
			update( nextBlocks, options, false ),
		onChange: ( nextBlocks, options ) =>
			update( nextBlocks, options, true ),
		unusedFillNames,
	};
}
