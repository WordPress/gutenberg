import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
	createReduxStore,
	createRegistry,
	RegistryProvider,
} from '@wordpress/data';
import { ParentEdit } from '../post_type_supports/parent/edit';
import type { PostWithParent } from '../post_type_supports/parent/types';

// The combobox scrolls the selected option into view.
globalThis.wpVitest.mockScrollIntoView();

const PAGES = [ { id: 2, title: { rendered: 'About' }, parent: 0 } ];
const BASE = { home: 'https://example.com' };

// The control reads the post type, the candidate parents, and the site's home
// URL from the `core` store; a stand-in avoids the resolvers' requests.
function createTestRegistry() {
	const store = createReduxStore( 'core', {
		reducer: ( state = {} ) => state,
		selectors: {
			getPostType: () => ( { hierarchical: true } ),
			getEntityRecords: () => PAGES,
			getEntityRecord: ( _state: unknown, kind: string ) =>
				kind === 'root' ? BASE : null,
		},
	} );
	const registry = createRegistry();
	registry.register( store );
	return registry;
}

describe( 'ParentEdit', () => {
	it( "passes the edits of the field's setValue to onChange", () => {
		const setValue = vi.fn( ( { value }: { value?: number } ) => ( {
			parent: value,
		} ) );
		const onChange = vi.fn();
		const data: PostWithParent = { id: 1, type: 'page', parent: 0 };
		render(
			<RegistryProvider value={ createTestRegistry() }>
				<ParentEdit
					data={ data }
					field={
						{
							id: 'parent',
							getValue: ( { item }: { item: PostWithParent } ) =>
								item.parent,
							setValue,
						} as any
					}
					onChange={ onChange }
				/>
			</RegistryProvider>
		);

		fireEvent.focus( screen.getByRole( 'combobox', { name: 'Parent' } ) );
		fireEvent.click( screen.getByRole( 'option', { name: 'About' } ) );

		expect( setValue ).toHaveBeenCalledWith( { item: data, value: 2 } );
		expect( onChange ).toHaveBeenCalledTimes( 1 );
		// The very object `setValue` returned, so a wrapped `setValue` sees
		// what the form gets.
		expect( onChange.mock.calls[ 0 ][ 0 ] ).toBe(
			setValue.mock.results[ 0 ].value
		);
	} );
} );
