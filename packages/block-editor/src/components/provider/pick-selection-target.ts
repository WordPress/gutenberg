import type { BlockSelection } from '../../store/types';
import type { BlockSelectionState, ClientIdMapping } from './types';

/**
 * The answer of `pickSelectionTarget` that names the root block list, the
 * controller with no client ID whose blocks sit directly in the store.
 */
export const ROOT_SELECTION_TARGET: unique symbol = Symbol( 'root block list' );

/**
 * The answer of `pickSelectionTarget` when no block on the canvas shows the
 * recorded selection.
 */
export const UNREACHABLE_SELECTION: unique symbol = Symbol( 'unreachable' );

/**
 * A controller that can hold the selection: an inner block controller's
 * client ID, or the root block list.
 */
export type SelectionOwner = string | typeof ROOT_SELECTION_TARGET;

/**
 * An inner block controller on the canvas: the client ID of the block that
 * holds its clones, and the mapping between the external IDs and the IDs of
 * its clones.
 */
export interface SelectionTargetController {
	clientId: string;
	mapping: ClientIdMapping;
}

export type SelectionTarget =
	SelectionOwner | typeof UNREACHABLE_SELECTION | null;

interface PickSelectionTargetOptions {
	/**
	 * The selection recorded with the entity's edits, in external IDs.
	 */
	recorded?: BlockSelectionState;
	/**
	 * The controller that made the recorded selection, when it is known. It
	 * shows the selection again if it still can, wherever the caret is now.
	 */
	recordedBy?: SelectionOwner;
	/**
	 * The selection in the block-editor store, in the IDs of the store.
	 */
	current: BlockSelectionState;
	/**
	 * Every inner block controller on the canvas, in canvas order.
	 */
	controllers: SelectionTargetController[];
	/**
	 * The controller holding a selected block, or undefined if not known.
	 */
	getHolder: ( clientId: string ) => SelectionOwner | undefined;
	/**
	 * Whether a client ID is that of a block in the store itself, which the
	 * root block list can select without translating it.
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
 * canvas.
 *
 * The recorded selection says what the selection should be; the canvas limits
 * what it can be. A block saved once can be shown by several controllers,
 * such as two Navigation blocks on one menu, each with clones of its own. The
 * copy that made the recorded selection shows it again, so an undo returns the
 * caret to the copy that was edited. When that copy is not known, the copy that
 * already holds the caret keeps it when it can show the recorded block.
 * Otherwise the first copy on the canvas that can show it takes it.
 *
 * @param options             The selections and the canvas.
 * @param options.recorded    The recorded selection, in external IDs.
 * @param options.recordedBy  The controller that made the recorded selection.
 * @param options.current     The selection in the store.
 * @param options.controllers The controllers on the canvas, in canvas order.
 * @param options.getHolder   The controller holding a selected block.
 * @param options.isRootBlock Whether a client ID is of a block in the store.
 * @return The client ID of the controller that should restore the selection,
 *         `ROOT_SELECTION_TARGET` for the root block list, null when the
 *         selection is already in place, or `UNREACHABLE_SELECTION` when no
 *         block on the canvas shows it.
 */
export function pickSelectionTarget( {
	recorded,
	recordedBy,
	current,
	controllers,
	getHolder,
	isRootBlock,
}: PickSelectionTargetOptions ): SelectionTarget {
	const recordedStart = recorded?.selectionStart?.clientId;
	if ( ! recordedStart ) {
		return null;
	}

	// 1. The holder is the controller the selected block belongs to.
	const currentStart = current.selectionStart?.clientId;
	const holder = currentStart ? getHolder( currentStart ) : undefined;
	const holderMapping =
		holder === undefined || holder === ROOT_SELECTION_TARGET
			? undefined
			: controllers.find( ( { clientId } ) => clientId === holder )
					?.mapping;

	// 2. The selected blocks in external IDs. A block created in a
	// controller has no clone, so its ID is its external ID.
	const toExternal = ( clientId?: string ) =>
		clientId
			? ( holderMapping?.internalToExternal.get( clientId ) ?? clientId )
			: clientId;

	// 3. Whether the selection is on the recorded block, caret included.
	const isOnRecordedBlock =
		holder !== undefined && toExternal( currentStart ) === recordedStart;
	const isInPlace =
		isOnRecordedBlock &&
		toExternal( current.selectionEnd?.clientId ) ===
			recorded.selectionEnd?.clientId &&
		haveSameCaret( recorded.selectionStart, current.selectionStart ) &&
		haveSameCaret( recorded.selectionEnd, current.selectionEnd );

	// 4. Everyone able to show the recorded block, the root first since it
	// encloses the rest of the canvas.
	const able: SelectionOwner[] = [];
	if ( isRootBlock( recordedStart ) ) {
		able.push( ROOT_SELECTION_TARGET );
	}
	for ( const { clientId, mapping } of controllers ) {
		if ( mapping.externalToInternal.has( recordedStart ) ) {
			able.push( clientId );
		}
	}

	// 5. The copy that made the selection shows it again if it can. Nobody
	// acts when it already does.
	if ( recordedBy !== undefined && able.includes( recordedBy ) ) {
		return isInPlace && holder === recordedBy ? null : recordedBy;
	}

	// 6. Otherwise, a selection already on the recorded block stays in its
	// copy: nobody acts when the caret is in place too, and only the holder
	// moves it otherwise.
	if ( isOnRecordedBlock ) {
		return isInPlace ? null : holder;
	}

	// 7. The holder keeps the selection if it can, so the caret does not
	// jump to another copy; otherwise the first able one takes it.
	if ( ! able.length ) {
		return UNREACHABLE_SELECTION;
	}
	return holder !== undefined && able.includes( holder ) ? holder : able[ 0 ];
}
