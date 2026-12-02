import type { BlockSelection } from '../../store/types';
import type { BlockSelectionState, ClientIdMapping } from './types';

/**
 * The answer of `pickSelectionTarget` that names the root block list, the
 * controller with no client ID whose blocks sit directly in the store.
 */
export const ROOT_SELECTION_TARGET: unique symbol = Symbol( 'root block list' );

/**
 * An inner block controller on the canvas: the client ID of the block that
 * holds its clones, and the mapping between the external IDs and the IDs of
 * its clones.
 */
export interface SelectionTargetController {
	clientId: string;
	mapping: ClientIdMapping;
}

export type SelectionTarget = string | typeof ROOT_SELECTION_TARGET | null;

interface PickSelectionTargetOptions {
	/**
	 * The selection recorded with the entity's edits, in external IDs.
	 */
	recorded?: BlockSelectionState;
	/**
	 * The selection in the block-editor store, in the IDs of the store.
	 */
	current: BlockSelectionState;
	/**
	 * Every inner block controller on the canvas, in canvas order.
	 */
	controllers: SelectionTargetController[];
	/**
	 * Whether a client ID is that of a block in the store itself, which the
	 * root block list can select without translating it. A selected block
	 * that is not in the store is one its controller has replaced.
	 */
	isRootBlock: ( clientId: string ) => boolean;
}

function haveSameCaret(
	recorded: BlockSelection | undefined,
	current: BlockSelection | undefined
) {
	return (
		recorded?.attributeKey === current?.attributeKey &&
		recorded?.offset === current?.offset
	);
}

/**
 * Picks the one controller that should apply the recorded selection to the
 * canvas, so that every controller showing the same blocks gets the same
 * answer and at most one of them moves the caret.
 *
 * The recorded selection says what the selection should be; the canvas limits
 * what it can be. A block saved once can be shown by several controllers,
 * such as two Navigation blocks on one menu, each with clones of its own. The
 * copy that already holds the caret keeps it when it can show the recorded
 * block. Otherwise the first copy on the canvas that can show it takes it.
 *
 * @param options             The selections and the canvas.
 * @param options.recorded    The recorded selection, in external IDs.
 * @param options.current     The selection in the store.
 * @param options.controllers The controllers on the canvas, in canvas order.
 * @param options.isRootBlock Whether a client ID is of a block in the store.
 * @return The client ID of the controller that should restore the selection,
 *         `ROOT_SELECTION_TARGET` for the root block list, or null when no
 *         one should.
 */
export function pickSelectionTarget( {
	recorded,
	current,
	controllers,
	isRootBlock,
}: PickSelectionTargetOptions ): SelectionTarget {
	const recordedStart = recorded?.selectionStart?.clientId;
	if ( ! recordedStart ) {
		return null;
	}

	// 1. The holder is the controller whose clones include the selected
	// block, or the root block list when a block no controller maps is
	// selected.
	const currentStart = current.selectionStart?.clientId;
	let holder: SelectionTarget = null;
	let holderMapping: ClientIdMapping | undefined;
	if ( currentStart ) {
		const holding = controllers.find( ( { mapping } ) =>
			mapping.internalToExternal.has( currentStart )
		);
		holder = holding?.clientId ?? ROOT_SELECTION_TARGET;
		holderMapping = holding?.mapping;
	}

	// 2. The selected blocks in external IDs. The root's are external.
	const toExternal = ( clientId?: string ) =>
		clientId && holderMapping
			? holderMapping.internalToExternal.get( clientId )
			: clientId;

	// 3. The selection is on the recorded block already: nobody acts when
	// the caret is in place too, and only the holder moves it otherwise. A
	// selection on a clone its controller has just replaced is not in place:
	// the holder moves it to the new clone.
	if ( holder && toExternal( currentStart ) === recordedStart ) {
		const isInPlace =
			isRootBlock( currentStart! ) &&
			toExternal( current.selectionEnd?.clientId ) ===
				recorded.selectionEnd?.clientId &&
			haveSameCaret( recorded.selectionStart, current.selectionStart ) &&
			haveSameCaret( recorded.selectionEnd, current.selectionEnd );
		return isInPlace ? null : holder;
	}

	// 4. Everyone able to show the recorded block, the root first since it
	// encloses the rest of the canvas.
	const able: SelectionTarget[] = [];
	if ( isRootBlock( recordedStart ) ) {
		able.push( ROOT_SELECTION_TARGET );
	}
	for ( const { clientId, mapping } of controllers ) {
		if ( mapping.externalToInternal.has( recordedStart ) ) {
			able.push( clientId );
		}
	}

	// 5. The holder keeps the selection if it can, so the caret does not
	// jump to another copy; otherwise the first able one takes it.
	if ( ! able.length ) {
		return null;
	}
	return able.includes( holder ) ? holder : able[ 0 ];
}
