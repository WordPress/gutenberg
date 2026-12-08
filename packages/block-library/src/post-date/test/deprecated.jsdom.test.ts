import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// Load block support registration filters.
import '@wordpress/block-editor';
import {
	getBlockType,
	parse,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import deprecated from '../deprecated';
import metadata from '../block.json';
import type { PostDateAttributes } from '../types';

describe( 'Post Date deprecations', () => {
	beforeAll( () => {
		if ( getBlockType( metadata.name ) ) {
			unregisterBlockType( metadata.name );
		}
		registerBlockType( metadata, {
			deprecated,
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( metadata.name );
	} );

	it( 'returns migrated attributes from v2.migrate when displayType is neither date nor modified', () => {
		const migratedAttributes = deprecated[ 2 ].migrate!(
			{
				displayType: 'custom',
				textAlign: 'right',
				format: 'Y-m-d',
			},
			[]
		);

		expect( migratedAttributes ).toEqual( {
			format: 'Y-m-d',
			style: {
				typography: {
					textAlign: 'right',
				},
			},
			className: undefined,
			metadata: undefined,
		} );
	} );

	it( 'preserves anchor, empty datetime, and migrated textAlign when displayType is neither date nor modified', () => {
		const [ parsedBlock ] = parse(
			'<!-- wp:post-date {"displayType":"custom","anchor":"important","datetime":"","textAlign":"center"} /-->'
		);

		expect( parsedBlock.attributes ).toEqual(
			expect.objectContaining( {
				anchor: 'important',
				datetime: '',
				style: {
					typography: {
						textAlign: 'center',
					},
				},
			} )
		);
		expect(
			( parsedBlock.attributes as PostDateAttributes ).metadata?.bindings
				?.datetime
		).toBeUndefined();
	} );

	it( 'preserves anchor and empty datetime when displayType is an empty string on parse and serialize', () => {
		const blocks = parse(
			'<!-- wp:post-date {"displayType":"","anchor":"important","datetime":""} /-->'
		);

		expect( blocks[ 0 ].attributes ).toEqual(
			expect.objectContaining( {
				anchor: 'important',
				datetime: '',
			} )
		);
		expect(
			( blocks[ 0 ].attributes as PostDateAttributes ).metadata?.bindings
				?.datetime
		).toBeUndefined();
		expect( serialize( blocks ) ).toBe(
			'<!-- wp:post-date {"datetime":"","anchor":"important"} /-->'
		);
	} );

	it( 'migrates legacy modified displayType to a post-data binding and modifier class', () => {
		const [ parsedBlock ] = parse(
			'<!-- wp:post-date {"displayType":"modified","textAlign":"left"} /-->'
		);

		expect( parsedBlock.attributes ).toEqual(
			expect.objectContaining( {
				className: 'wp-block-post-date__modified-date',
				style: {
					typography: {
						textAlign: 'left',
					},
				},
				metadata: {
					bindings: {
						datetime: {
							source: 'core/post-data',
							args: { field: 'modified' },
						},
					},
				},
			} )
		);
	} );
} );
