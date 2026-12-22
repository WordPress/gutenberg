import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { registerBlockType, unregisterBlockType } from '@wordpress/blocks';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '../../../store';
import { useAvailablePatterns } from '../hooks';

const HEADER_PATTERN = {
	name: 'theme/header',
	content: '<!-- wp:template-part {"slug":"header"} /-->',
	blockTypes: [ 'core/template-part/header' ],
};

describe( 'useAvailablePatterns', () => {
	beforeAll( () => {
		registerBlockType( 'core/template-part', {
			apiVersion: 3,
			title: 'Template Part',
			category: 'theme',
			attributes: { slug: { type: 'string' }, theme: { type: 'string' } },
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/template-part' );
	} );

	it( 'suggests patterns while the active theme loads, then sets the theme on their template parts', async () => {
		const registry = createRegistry();
		registry.register( coreStore );
		registry.register( editorStore );
		// Mark the REST requests as resolved so the hook reads store state
		// without fetching. The active theme stays unset, as it is before
		// the active-theme request returns.
		registry
			.dispatch( coreStore )
			.finishResolution( 'getBlockPatterns', [] );
		registry
			.dispatch( coreStore )
			.finishResolution( 'getCurrentTheme', [] );
		registry.dispatch( editorStore ).updateEditorSettings( {
			__experimentalAdditionalBlockPatterns: [ HEADER_PATTERN ],
		} );

		const { result } = renderHook(
			() => useAvailablePatterns( { area: 'header', slug: 'header' } ),
			{
				wrapper: ( { children } ) => (
					<RegistryProvider value={ registry }>
						{ children }
					</RegistryProvider>
				),
			}
		);

		expect( result.current.map( ( { name } ) => name ) ).toStrictEqual( [
			'theme/header',
		] );
		expect(
			result.current[ 0 ].blocks[ 0 ].attributes.theme
		).toBeUndefined();

		// What the `getCurrentTheme` resolver does once the request returns.
		const activeTheme = { stylesheet: 'twentytwentyfive' };
		await act( async () => {
			const { receiveEntityRecords, receiveCurrentTheme } =
				registry.dispatch( coreStore );
			receiveEntityRecords( 'root', 'theme', [ activeTheme ], {
				status: 'active',
			} );
			receiveCurrentTheme( activeTheme );
		} );

		expect( result.current[ 0 ].blocks[ 0 ].attributes.theme ).toBe(
			'twentytwentyfive'
		);
	} );
} );
