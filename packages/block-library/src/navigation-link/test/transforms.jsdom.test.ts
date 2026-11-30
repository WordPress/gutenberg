import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	createBlock,
	getBlockTypes,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { registerCoreBlocks } from '@wordpress/block-library';

describe( 'transforms', () => {
	beforeAll( () => {
		registerCoreBlocks();
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	it( 'keeps the link attributes through a Buttons round trip', () => {
		const attributes = {
			label: 'Pricing',
			url: 'https://example.com/pricing',
			rel: 'nofollow',
			title: 'See pricing',
			opensInNewTab: true,
		};
		const [ buttons ] =
			switchToBlockType(
				createBlock( 'core/navigation-link', attributes ),
				'core/buttons'
			) ?? [];
		const [ link ] =
			switchToBlockType( buttons, 'core/navigation-link' ) ?? [];

		expect( link.attributes ).toMatchObject( attributes );
		expect( typeof link.attributes.label ).toBe( 'string' );
	} );

	it( 'turns each Button into its own link', () => {
		const buttons = createBlock( 'core/buttons', {}, [
			createBlock( 'core/button', { text: 'One', url: '/one' } ),
			createBlock( 'core/button', { text: 'Two', url: '/two' } ),
		] );

		const links = switchToBlockType( buttons, 'core/navigation-link' );

		expect( links?.map( ( { attributes } ) => attributes ) ).toEqual( [
			expect.objectContaining( {
				label: 'One',
				url: '/one',
				opensInNewTab: false,
			} ),
			expect.objectContaining( {
				label: 'Two',
				url: '/two',
				opensInNewTab: false,
			} ),
		] );
	} );

	it( 'turns an empty Buttons block into an empty link', () => {
		const links = switchToBlockType(
			createBlock( 'core/buttons' ),
			'core/navigation-link'
		);

		expect( links ).toHaveLength( 1 );
		expect( links?.[ 0 ].name ).toBe( 'core/navigation-link' );
	} );
} );
