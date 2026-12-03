import { describe, expect, it } from 'vitest';
import { resolveFieldsConfig } from '../resolve-fields-config';

const CONFIG = {
	kind: 'postType',
	name: 'attachment',
	fields: [
		{ id: 'title', type: 'text', label: 'Title' },
		{ id: 'alt_text', type: 'text', label: 'Alternative text' },
		{ id: 'caption', type: 'text', label: 'Caption' },
	],
	script_modules: [
		{ id: '@wordpress/core-fields/attachment', fields: [ 'alt_text' ] },
		{ id: 'acme/fields', fields: [ 'alt_text', 'caption' ] },
	],
};

function deferred< T >() {
	let resolve!: ( value: T ) => void;
	let reject!: ( reason: unknown ) => void;
	const promise = new Promise< T >( ( _resolve, _reject ) => {
		resolve = _resolve;
		reject = _reject;
	} );
	return { promise, resolve, reject };
}

describe( 'resolveFieldsConfig', () => {
	it( 'keeps the server order and merges the parts of each field in', async () => {
		const coreEdit = () => null;
		const fields = await resolveFieldsConfig( CONFIG, async ( id ) =>
			id === '@wordpress/core-fields/attachment'
				? { default: { alt_text: { Edit: coreEdit } } }
				: { default: {} }
		);

		expect( fields.map( ( { id } ) => id ) ).toEqual( [
			'title',
			'alt_text',
			'caption',
		] );
		expect( fields[ 1 ] ).toEqual( {
			id: 'alt_text',
			type: 'text',
			label: 'Alternative text',
			Edit: coreEdit,
		} );
	} );

	it( 'applies the modules in the server order, whichever loads first', async () => {
		const coreEdit = () => null;
		const pluginEdit = () => null;
		const core = deferred< unknown >();
		const plugin = deferred< unknown >();
		const resolving = resolveFieldsConfig( CONFIG, ( id ) =>
			id === '@wordpress/core-fields/attachment'
				? core.promise
				: plugin.promise
		);

		// The plugin module finishes first; core, listed earlier, must not
		// override it when it finishes last.
		plugin.resolve( { default: { alt_text: { Edit: pluginEdit } } } );
		core.resolve( { default: { alt_text: { Edit: coreEdit } } } );

		const fields = await resolving;
		expect( fields[ 1 ].Edit ).toBe( pluginEdit );
	} );

	it( 'ignores the parts of fields the server does not list for the module', async () => {
		const fields = await resolveFieldsConfig(
			{
				...CONFIG,
				script_modules: [
					{
						id: '@wordpress/core-fields/attachment',
						fields: [ 'alt_text' ],
					},
				],
			},
			async () => ( {
				default: {
					alt_text: { enableSorting: false },
					caption: { enableSorting: false },
					filesize: { label: 'File size' },
				},
			} )
		);

		expect( fields.map( ( { id } ) => id ) ).toEqual( [
			'title',
			'alt_text',
			'caption',
		] );
		expect( fields[ 1 ].enableSorting ).toBe( false );
		expect( fields[ 2 ].enableSorting ).toBeUndefined();
	} );

	it( 'keeps the server data of the fields whose module fails to load', async () => {
		const pluginEdit = () => null;
		const fields = await resolveFieldsConfig( CONFIG, async ( id ) => {
			if ( id === '@wordpress/core-fields/attachment' ) {
				throw new Error( 'Network error' );
			}
			return { default: { alt_text: { Edit: pluginEdit } } };
		} );

		expect( fields[ 1 ] ).toEqual( {
			id: 'alt_text',
			type: 'text',
			label: 'Alternative text',
			Edit: pluginEdit,
		} );
		expect( console ).toHaveWarned();
	} );
} );
