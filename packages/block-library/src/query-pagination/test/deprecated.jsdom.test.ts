import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// Load block support registration filters.
import '@wordpress/block-editor';
import {
	getBlockType,
	parse,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import deprecated from '../deprecated';
import metadata from '../block.json';
import save from '../save';

describe( 'Query Pagination deprecations', () => {
	beforeAll( () => {
		if ( getBlockType( metadata.name ) ) {
			unregisterBlockType( metadata.name );
		}
		registerBlockType( metadata, {
			deprecated,
			save,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( metadata.name );
	} );

	it( 'preserves attributes and supports when migrating the deprecated wrapper div version', () => {
		const [ parsedBlock ] = parse(
			'<!-- wp:query-pagination {"paginationArrow":"arrow","align":"wide","backgroundColor":"primary","layout":{"type":"flex","justifyContent":"center"}} -->\n<div class="wp-block-query-pagination alignwide has-primary-background-color has-background"></div>\n<!-- /wp:query-pagination -->'
		);

		expect( parsedBlock.isValid ).toBe( true );
		expect( console ).toHaveInformed();
		expect( console ).toHaveLoggedWith(
			'Updated Block: %s',
			'core/query-pagination'
		);
		expect( parsedBlock.attributes ).toEqual(
			expect.objectContaining( {
				paginationArrow: 'arrow',
				align: 'wide',
				backgroundColor: 'primary',
				layout: {
					type: 'flex',
					justifyContent: 'center',
				},
			} )
		);
	} );
} );
