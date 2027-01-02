import { describe, expect, it, vi } from 'vitest';
import { getUndoManager } from '../private-selectors';
import type { State } from '../selectors';

type DeepPartial< T > = T extends ( ...args: Array< never > ) => unknown
	? T
	: T extends object
		? { [ K in keyof T ]?: DeepPartial< T[ K ] > }
		: T;

/**
 * Types a state that holds only the fields the selector under test reads.
 *
 * @param value The partial state.
 */
function partialState( value: DeepPartial< State > ): State {
	return value as State;
}

describe( 'getUndoManager', () => {
	it( 'returns the undo manager held in state', () => {
		const undoManager = {
			addRecord: vi.fn(),
			hasRedo: vi.fn(),
			hasUndo: vi.fn(),
			redo: vi.fn(),
			undo: vi.fn(),
		};

		expect( getUndoManager( partialState( { undoManager } ) ) ).toBe(
			undoManager
		);
	} );
} );
