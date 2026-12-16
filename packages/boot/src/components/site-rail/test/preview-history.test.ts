import { describe, expect, it } from 'vitest';
import { dropEntriesFrom, findPreview, recordEntry } from '../preview-history';
import type { HistoryEntries } from '../preview-history';

const previewed = ( path: string ) => ( { path, isPreviewed: true } );
const edited = ( path: string ) => ( { path, isPreviewed: false } );

describe( 'recordEntry', () => {
	it( 'keeps a document as previewed once it is edited', () => {
		const entries = recordEntry( {}, 0, '/a', true );
		expect( recordEntry( entries, 0, '/a', false ) ).toBe( entries );
	} );

	it( 'marks an edited document once it is previewed', () => {
		const entries = recordEntry( {}, 0, '/a', false );
		expect( recordEntry( entries, 0, '/a', true ) ).toEqual( {
			0: previewed( '/a' ),
		} );
	} );

	it( 'replaces the document when the place opens another', () => {
		expect(
			recordEntry( { 0: previewed( '/a' ) }, 0, '/b', false )
		).toEqual( { 0: edited( '/b' ) } );
	} );
} );

describe( 'dropEntriesFrom', () => {
	it( 'forgets what was ahead', () => {
		const entries = { 0: previewed( '/a' ), 1: previewed( '/b' ) };
		expect( dropEntriesFrom( entries, 1 ) ).toEqual( {
			0: previewed( '/a' ),
		} );
	} );
} );

describe( 'findPreview', () => {
	const entries: HistoryEntries = {
		3: previewed( '/a' ),
		4: edited( '/b' ),
		5: previewed( '/c' ),
		6: previewed( '/c' ),
		7: previewed( '/d' ),
	};

	it( 'skips documents that were only edited', () => {
		expect( findPreview( entries, 5, -1 ) ).toBe( -2 );
	} );

	it( 'skips other places of the same document', () => {
		expect( findPreview( entries, 5, 1 ) ).toBe( 2 );
	} );

	it( 'finds nothing past either end', () => {
		expect( findPreview( entries, 3, -1 ) ).toBeUndefined();
		expect( findPreview( entries, 7, 1 ) ).toBeUndefined();
		expect( findPreview( {}, 0, 1 ) ).toBeUndefined();
	} );

	it( 'treats paths with the same key as one document', () => {
		const getKey = ( path: string ) => ( path === '/' ? '/a' : path );
		expect(
			findPreview(
				{ 0: previewed( '/' ), 1: previewed( '/a' ) },
				1,
				-1,
				getKey
			)
		).toBeUndefined();
	} );
} );
