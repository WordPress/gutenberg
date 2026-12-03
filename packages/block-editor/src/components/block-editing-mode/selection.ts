import type { State } from '../../store/types';
import type { BlockEditingMode } from './types';

/**
 * Selection rules for block editing modes.
 *
 * `disabled` cascades and makes the subtree inert. `unselectable` only stops
 * selection of that one block, so its inner blocks stay editable.
 *
 * @see https://github.com/WordPress/gutenberg/issues/87651
 */

export const UNSELECTABLE_EDITING_MODE = 'unselectable';

/**
 * Whether the block itself must not be selected.
 *
 * @param mode Block editing mode.
 * @return Whether selection of this block must be refused.
 */
export function isUnselectableEditingMode( mode: string | undefined ): boolean {
	return mode === UNSELECTABLE_EDITING_MODE;
}

/**
 * Whether descendants without their own mode inherit this explicit mode.
 *
 * Only `disabled` cascades. `unselectable` must not, or the page's own blocks
 * would become inert.
 *
 * @param mode Explicit editing mode of an ancestor.
 * @return Whether the mode cascades.
 */
export function editingModeInheritsToDescendants(
	mode: string | undefined
): boolean {
	return mode === 'disabled';
}

/**
 * Read derived modes before explicit modes, including during store reduction.
 *
 * @param state    Block editor state.
 * @param clientId Block client ID.
 * @return Effective editing mode.
 */
export function getEffectiveEditingMode(
	state: State,
	clientId: string
): BlockEditingMode {
	return (
		state.derivedBlockEditingModes?.get( clientId ) ??
		state.blocks?.blockEditingModes?.get( clientId ) ??
		'default'
	);
}
