import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import glob from 'fast-glob';
import { beforeEach, describe, expect, test } from 'vitest';
import blockSchema from '../../schemas/json/block.json';

describe( 'block.json schema', () => {
	const jsonFiles = glob.sync(
		[ 'packages/*/src/**/block.json', '{lib,phpunit,test}/**/block.json' ],
		{ onlyFiles: true, ignore: [ '**/node_modules/**' ] }
	);
	const invalidFiles = glob.sync(
		[ 'test/integration/fixtures/block-schemas/*.json' ],
		{ onlyFiles: true }
	);
	let ajv;

	beforeEach( () => {
		ajv = new Ajv();
	} );

	test( 'strictly adheres to the draft-07 meta schema', () => {
		// Use ajv.compile instead of ajv.validateSchema to validate the schema
		// because validateSchema only checks syntax, whereas, compile checks
		// if the schema is semantically correct with strict mode.
		// See https://github.com/ajv-validator/ajv/issues/1434#issuecomment-822982571
		const result = ajv.compile( blockSchema );

		expect( result.errors ).toBe( null );
	} );

	test( 'found block.json files', () => {
		expect( jsonFiles.length ).toBeGreaterThan( 0 );
	} );

	test.each( jsonFiles )( 'validates schema for `%s`', ( filepath ) => {
		// We want to validate the block.json file using the local schema.
		// `__experimental` is a private field only used by the core blocks in
		// the Gutenberg repository, so it is not part of the public schema.
		const {
			$schema,
			__experimental: experimental,
			...blockMetadata
		} = JSON.parse( readFileSync( filepath, 'utf8' ) );

		expect( $schema ).toBe( 'https://schemas.wp.org/trunk/block.json' );
		expect( [ undefined, true, 'pluginOnly' ] ).toContain( experimental );

		const result = ajv.validate( blockSchema, blockMetadata ) || ajv.errors;

		expect( result ).toBe( true );
	} );

	test.each( invalidFiles )(
		'rejects invalid block metadata in `%s`',
		( filepath ) => {
			const { $schema, ...blockMetadata } = JSON.parse(
				readFileSync( filepath, 'utf8' )
			);

			const result = ajv.validate( blockSchema, blockMetadata );

			expect( result ).toBe( false );
		}
	);
} );
