import { createContext } from '@wordpress/element';
import type { EditHistory, SelectionContextValue } from './types';

const noop = () => {};

/**
 * Context for coordinating selection state between the editor and block sync.
 *
 * - `getSelection`: Stable getter that reads selection from entity edits imperatively.
 *                   Using a getter instead of a value avoids re-rendering the entire
 *                   block editor tree on every keystroke.
 * - `onChangeSelection`: Callback to report selection changes with external IDs back to the entity.
 * - `editHistory`: Where the selection was before and after each edit an inner block controller
 *                  sent out, keyed by the blocks value, so that an undo or a redo can bring the
 *                  selection back to the copy that was edited.
 */
export const SelectionContext = createContext< SelectionContextValue >( {
	getSelection: () => undefined,
	onChangeSelection: noop,
	editHistory: new WeakMap() as EditHistory,
} );
