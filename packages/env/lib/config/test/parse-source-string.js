import { createRequire } from 'node:module';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
const require = createRequire( import.meta.url );
const os = require( 'node:os' );
let homedir = vi.spyOn( os, 'homedir' ).mockImplementation( () => undefined );
const { ValidationError } = require( '../validate-config' );
const { parseSourceString } = require( '../parse-source-string' );

afterAll( () => {
	vi.restoreAllMocks();
} );

describe( 'parseSourceString', () => {
	const options = {
		cacheDirectoryPath: '/test/cache',
	};

	beforeEach( () => {
		homedir = vi.spyOn( os, 'homedir' );
		homedir.mockReset().mockReturnValue( '/home/test' );
	} );

	it( 'should do nothing when given an empty source', () => {
		expect( parseSourceString( null, options ) ).toEqual( null );
	} );

	it( 'should throw when source not parseable', () => {
		expect( () => parseSourceString( 'test://test', options ) ).toThrow(
			new ValidationError(
				'Invalid or unrecognized source: "test://test".'
			)
		);
	} );

	describe( 'local sources', () => {
		it( 'should parse relative directories', () => {
			expect( parseSourceString( '.', options ) ).toEqual( {
				basename: path.basename( path.resolve( '.' ) ),
				path: path.resolve( '.' ),
				type: 'local',
			} );
		} );

		it( 'should parse home directories', () => {
			expect( parseSourceString( '~/test', options ) ).toEqual( {
				basename: 'test',
				path: '/home/test/test',
				type: 'local',
			} );
		} );

		it( 'should parse absolute directories', () => {
			expect( parseSourceString( '/absolute/test', options ) ).toEqual( {
				basename: 'test',
				path: '/absolute/test',
				type: 'local',
			} );
		} );
	} );

	describe( 'zip sources', () => {
		it( 'should parse WordPress.org sources', () => {
			expect(
				parseSourceString(
					'http://downloads.wordpress.org/plugin/gutenberg.zip',
					options
				)
			).toEqual( {
				basename: 'gutenberg',
				path: '/test/cache/gutenberg',
				type: 'zip',
				url: 'http://downloads.wordpress.org/plugin/gutenberg.zip',
			} );
		} );

		it( 'should parse other sources', () => {
			expect(
				parseSourceString( 'http://example.com/testing.zip', options )
			).toEqual( {
				basename: 'testing',
				path: '/test/cache/testing',
				type: 'zip',
				url: 'http://example.com/testing.zip',
			} );
		} );

		it.each( [
			[ 'https://example.com/v2/download?p=pro&k=1', 'download' ],
			[ 'https://example.com/v2/download/?p=pro', 'download' ],
			[ 'https://example.com/a:b%20c', 'a-b-20c' ],
			[ 'http://example.com:8080?p=pro', 'example.com' ],
		] )( 'should parse %s, which has no .zip extension', ( url, name ) => {
			const source = parseSourceString( url, options );

			expect( source ).toEqual( {
				basename: expect.stringMatching(
					new RegExp( `^${ name }-[0-9a-f]{8}$` )
				),
				path: `/test/cache/${ source.basename }`,
				type: 'zip',
				url,
			} );
		} );

		it( 'should give URLs that only differ in the query different names', () => {
			const [ first, second ] = [ 'one', 'two' ].map( ( id ) =>
				parseSourceString(
					`https://example.com/download?p=${ id }`,
					options
				)
			);

			expect( first.basename ).not.toBe( second.basename );
			expect( first.path ).not.toBe( second.path );
		} );

		it( 'should throw when the URL is not valid', () => {
			expect( () => parseSourceString( 'https://', options ) ).toThrow(
				ValidationError
			);
		} );
	} );

	describe( 'Git SSH sources', () => {
		it( 'should parse ssh protocol', () => {
			expect(
				parseSourceString( 'ssh://test/test.git#trunk', options )
			).toEqual( {
				basename: 'test',
				path: '/test/cache/test',
				clonePath: '/test/cache/test',
				ref: 'trunk',
				type: 'git',
				url: 'ssh://test/test.git',
			} );
		} );

		it( 'should parse git+ssh protocol', () => {
			expect(
				parseSourceString( 'git+ssh://test/test.git#trunk', options )
			).toEqual( {
				basename: 'test',
				path: '/test/cache/test',
				clonePath: '/test/cache/test',
				ref: 'trunk',
				type: 'git',
				url: 'git+ssh://test/test.git',
			} );
		} );

		it( 'should work without ref', () => {
			expect(
				parseSourceString( 'ssh://test/test.git', options )
			).toEqual( {
				basename: 'test',
				path: '/test/cache/test',
				clonePath: '/test/cache/test',
				ref: undefined,
				type: 'git',
				url: 'ssh://test/test.git',
			} );
		} );
	} );

	describe( 'GitHub sources', () => {
		it( 'should parse', () => {
			expect(
				parseSourceString( 'WordPress/gutenberg#trunk', options )
			).toEqual( {
				basename: 'gutenberg',
				path: '/test/cache/gutenberg',
				clonePath: '/test/cache/gutenberg',
				ref: 'trunk',
				type: 'git',
				url: 'https://github.com/WordPress/gutenberg.git',
			} );
		} );
	} );
} );
