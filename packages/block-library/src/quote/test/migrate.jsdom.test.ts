import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { migrateToQuoteV2 } from '../deprecated';
import * as paragraph from '../../paragraph';
import * as quote from '../../quote';

describe( 'Migrate quote block', () => {
	beforeAll( () => {
		registerBlockType(
			{
				...( paragraph.metadata as BlockConfiguration ),
				name: paragraph.name,
			},
			paragraph.settings as Partial< BlockConfiguration >
		);
	} );

	afterAll( () => {
		unregisterBlockType( paragraph.name );
		unregisterBlockType( quote.name );
	} );

	it( 'should migrate the value attribute to inner blocks', () => {
		const [ attributes, innerBlocks ] = migrateToQuoteV2( {
			value: '<p>First paragraph</p><p>Second paragraph</p>',
			citation: 'Author',
		} );
		expect( attributes ).toEqual( {
			citation: 'Author',
		} );
		expect( serialize( innerBlocks ) ).toEqual(
			`<!-- wp:paragraph -->
<p>First paragraph</p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p>Second paragraph</p>
<!-- /wp:paragraph -->`
		);
	} );

	it.each( [ undefined, '' ] )(
		'should create a paragraph array if value is %j',
		( value ) => {
			const [ attributes, innerBlocks ] = migrateToQuoteV2( {
				value,
				citation: 'Author',
			} );
			expect( attributes ).toEqual( {
				citation: 'Author',
			} );
			expect( Array.isArray( innerBlocks ) ).toBe( true );
			expect( innerBlocks ).toHaveLength( 1 );
			expect( serialize( innerBlocks ) ).toEqual(
				`<!-- wp:paragraph -->
<p></p>
<!-- /wp:paragraph -->`
			);
		}
	);

	it( 'should keep the formats of the value', () => {
		const [ attributes, innerBlocks ] = migrateToQuoteV2( {
			value: '<p><strong>Bold</strong></p><p> and </p><p><em>italic</em></p>',
			citation: 'Author',
		} );
		expect( attributes ).toEqual( {
			citation: 'Author',
		} );
		expect( serialize( innerBlocks ) ).toEqual(
			`<!-- wp:paragraph -->
<p><strong>Bold</strong></p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p> and </p>
<!-- /wp:paragraph -->

<!-- wp:paragraph -->
<p><em>italic</em></p>
<!-- /wp:paragraph -->`
		);
	} );
} );
