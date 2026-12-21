import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import PasswordEdit from '../post_type_supports/password/edit';
import type { PostWithPassword } from '../post_type_supports/password/types';

const post: PostWithPassword = { password: 'secret', status: 'publish' };

function mountEdit() {
	const setValue = vi.fn( ( { value }: { value?: string } ) => ( {
		password: value,
	} ) );
	const onChange = vi.fn();
	render(
		<PasswordEdit
			data={ post }
			field={
				{
					id: 'password',
					getValue: ( { item }: { item: PostWithPassword } ) =>
						item.password,
					setValue,
				} as any
			}
			onChange={ onChange }
		/>
	);
	return { setValue, onChange };
}

describe( 'PasswordEdit', () => {
	it( "passes the edits of the field's setValue to onChange when the password changes", () => {
		const { setValue, onChange } = mountEdit();
		fireEvent.change( screen.getByRole( 'textbox', { name: 'Password' } ), {
			target: { value: 'new secret' },
		} );
		expect( setValue ).toHaveBeenCalledWith( {
			item: post,
			value: 'new secret',
		} );
		expect( onChange ).toHaveBeenCalledTimes( 1 );
		// The very object `setValue` returned, so a wrapped `setValue` sees
		// what the form gets.
		expect( onChange.mock.calls[ 0 ][ 0 ] ).toBe(
			setValue.mock.results[ 0 ].value
		);
	} );

	it( "clears the password through the field's setValue when protection is turned off", () => {
		const { setValue, onChange } = mountEdit();
		fireEvent.click(
			screen.getByRole( 'checkbox', { name: 'Password protected' } )
		);
		expect( setValue ).toHaveBeenCalledWith( { item: post, value: '' } );
		expect( onChange ).toHaveBeenCalledTimes( 1 );
		expect( onChange.mock.calls[ 0 ][ 0 ] ).toBe(
			setValue.mock.results[ 0 ].value
		);
	} );
} );
