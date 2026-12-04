import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render } from '@testing-library/react';
import { useSelect, useDispatch } from '@wordpress/data';
import AutosaveMonitor from '../';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
	useDispatch: vi.fn(),
} ) );

interface MockState {
	editsReference: number;
	isDirty: boolean;
	isAutosaveable: boolean;
	isAutosaving: boolean;
	autosaveInterval: number;
}

// The current edited-post state, read live by the mocked selectors so it can be
// changed between timer ticks without re-rendering the component.
let state: MockState;

function setState( overrides: Partial< MockState > = {} ) {
	state = {
		editsReference: 1,
		isDirty: false,
		isAutosaveable: false,
		isAutosaving: false,
		autosaveInterval: 10,
		...overrides,
	};
}

function runAutosaveTimer() {
	const callback = vi
		.mocked( setInterval )
		.mock.calls.at( -1 )![ 0 ] as () => void;
	callback();
}

describe( 'AutosaveMonitor', () => {
	beforeEach( () => {
		vi.useFakeTimers();
		vi.spyOn( global, 'clearInterval' );
		vi.spyOn( global, 'setInterval' );
	} );

	beforeEach( () => {
		setState();
		// `useSelect( store )` (static mode) returns bound selectors; the
		// component destructures the ones it needs from each call. The mapping
		// form `useSelect( mapSelect )` receives a `select` that resolves to the
		// same selectors.
		( useSelect as Mock ).mockImplementation(
			( mapSelectOrStore: unknown ) => {
				const selectors = {
					getReferenceByDistinctEdits: () => state.editsReference,
					isEditedPostDirty: () => state.isDirty,
					isEditedPostAutosaveable: () => state.isAutosaveable,
					isAutosavingPost: () => state.isAutosaving,
					getEditorSettings: () => ( {
						autosaveInterval: state.autosaveInterval,
					} ),
				};
				if ( typeof mapSelectOrStore === 'function' ) {
					return mapSelectOrStore( () => selectors );
				}
				return selectors;
			}
		);
		( useDispatch as Mock ).mockReturnValue( { autosave: vi.fn() } );
		vi.mocked( setInterval ).mockClear();
		vi.mocked( clearInterval ).mockClear();
	} );

	it( 'should render nothing', () => {
		const { container } = render(
			<AutosaveMonitor autosave={ vi.fn() } />
		);

		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'should start the autosave timer after being mounted', () => {
		render( <AutosaveMonitor autosave={ vi.fn() } /> );

		expect( setInterval ).toHaveBeenCalled();
	} );

	it( 'should clear the autosave timer after being unmounted', () => {
		const { rerender } = render( <AutosaveMonitor autosave={ vi.fn() } /> );

		rerender( <div /> );

		expect( clearInterval ).toHaveBeenCalled();
	} );

	it( 'should restart the autosave timer when the interval changes', () => {
		const autosave = vi.fn();
		const { rerender } = render(
			<AutosaveMonitor autosave={ autosave } interval={ 10 } />
		);

		vi.mocked( setInterval ).mockClear();
		vi.mocked( clearInterval ).mockClear();
		rerender( <AutosaveMonitor autosave={ autosave } interval={ 999 } /> );

		expect( clearInterval ).toHaveBeenCalled();
		expect( setInterval ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'should schedule the timer using the interval in seconds', () => {
		render( <AutosaveMonitor autosave={ vi.fn() } interval={ 5 } /> );

		expect( setInterval ).toHaveBeenLastCalledWith(
			expect.any( Function ),
			5000
		);
	} );

	it( 'should fall back to the editor autosaveInterval setting', () => {
		setState( { autosaveInterval: 7 } );
		render( <AutosaveMonitor autosave={ vi.fn() } /> );

		expect( setInterval ).toHaveBeenLastCalledWith(
			expect.any( Function ),
			7000
		);
	} );

	it( 'should autosave a dirty, autosaveable post on the timer tick', () => {
		const autosave = vi.fn();
		setState( { isDirty: true, isAutosaveable: true } );
		render( <AutosaveMonitor autosave={ autosave } interval={ 5 } /> );

		expect( autosave ).not.toHaveBeenCalled();

		runAutosaveTimer();

		expect( autosave ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'should not autosave when the post is not dirty', () => {
		const autosave = vi.fn();
		setState( { isDirty: false, isAutosaveable: true } );
		render( <AutosaveMonitor autosave={ autosave } interval={ 5 } /> );

		runAutosaveTimer();

		expect( autosave ).not.toHaveBeenCalled();
	} );

	it( 'should not autosave while an autosave is already in progress', () => {
		const autosave = vi.fn();
		setState( { isDirty: true, isAutosaveable: true, isAutosaving: true } );
		render( <AutosaveMonitor autosave={ autosave } interval={ 5 } /> );

		runAutosaveTimer();

		expect( autosave ).not.toHaveBeenCalled();
	} );

	it( 'should autosave edits made during an in-progress autosave once it finishes', () => {
		const autosave = vi.fn();
		setState( { isDirty: true, isAutosaveable: true } );
		render( <AutosaveMonitor autosave={ autosave } interval={ 5 } /> );

		// New edit arrives while an autosave is already in progress: the tick
		// should not consume the edits reference nor trigger an autosave.
		setState( {
			isDirty: true,
			isAutosaveable: true,
			isAutosaving: true,
			editsReference: 2,
		} );
		runAutosaveTimer();
		expect( autosave ).not.toHaveBeenCalled();

		// Once the autosave finishes, the pending edit must still be autosaved.
		setState( { isDirty: true, isAutosaveable: true, editsReference: 2 } );
		runAutosaveTimer();
		expect( autosave ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'should not autosave again until there are new edits', () => {
		const autosave = vi.fn();
		setState( { isDirty: true, isAutosaveable: true } );
		render( <AutosaveMonitor autosave={ autosave } interval={ 5 } /> );

		runAutosaveTimer();
		expect( autosave ).toHaveBeenCalledTimes( 1 );

		// No new edits: a subsequent tick should not autosave again.
		runAutosaveTimer();
		expect( autosave ).toHaveBeenCalledTimes( 1 );

		// A new distinct edit triggers another autosave.
		setState( { isDirty: true, isAutosaveable: true, editsReference: 2 } );
		runAutosaveTimer();
		expect( autosave ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'should keep pending edits and retry once the post becomes autosaveable', () => {
		const autosave = vi.fn();
		setState( { isDirty: true, isAutosaveable: false, editsReference: 2 } );
		render( <AutosaveMonitor autosave={ autosave } interval={ 5 } /> );

		runAutosaveTimer();
		expect( autosave ).not.toHaveBeenCalled();

		setState( { isDirty: true, isAutosaveable: true, editsReference: 2 } );
		runAutosaveTimer();
		expect( autosave ).toHaveBeenCalledTimes( 1 );
	} );
} );
