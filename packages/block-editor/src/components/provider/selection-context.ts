import { createContext } from '@wordpress/element';
import type { SelectionContextValue } from './types';
import { noopSelectionReconciler } from './selection-reconciler';

const noop = () => {};

/**
 * Context for coordinating selection state between the editor and block sync.
 *
 * - `getSelection`: Stable getter that reads selection from entity edits imperatively.
 *                   Using a getter instead of a value avoids re-rendering the entire
 *                   block editor tree on every keystroke.
 * - `onChangeSelection`: Callback to report selection changes with external IDs back to the entity.
 * - `reconciler`: Restores a recorded selection for the whole canvas, once every inner
 *                 block controller has synced. It is kept out of the block-editor store,
 *                 since a change to the blocks state would end a typing run in the history.
 */
export const SelectionContext = createContext< SelectionContextValue >( {
	getSelection: () => undefined,
	onChangeSelection: noop,
	reconciler: noopSelectionReconciler,
} );
