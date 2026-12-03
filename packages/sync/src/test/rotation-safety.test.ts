import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import {
	TESTED_YJS_VERSIONS,
	canMoveUndoHistory,
	contentOf,
	rebuildCheckedCrdtDoc,
} from '../rotation-safety';

/**
 * The version of the Yjs that this package resolves.
 */
function installedYjsVersion(): string {
	const require = createRequire( import.meta.url );
	let dir = dirname( require.resolve( 'yjs' ) );
	while ( dir !== dirname( dir ) ) {
		try {
			const pkg = JSON.parse(
				readFileSync( join( dir, 'package.json' ), 'utf8' )
			);
			if ( 'yjs' === pkg.name ) {
				return pkg.version;
			}
		} catch {}
		dir = dirname( dir );
	}
	throw new Error( 'Yjs not found' );
}

describe( 'rotation safety', () => {
	it( 'runs on a tested version of Yjs', () => {
		// An upgrade must run the rotation tests again, and then add its
		// version to `TESTED_YJS_VERSIONS`.
		expect( TESTED_YJS_VERSIONS ).toContain( installedYjsVersion() );
	} );

	it( 'moves undo histories with the installed Yjs', () => {
		expect( canMoveUndoHistory() ).toBe( true );
	} );

	it( 'compares formatting and ignores the generation', () => {
		const create = ( bold: boolean, generation: number ) => {
			const doc = new Y.Doc();
			const text = new Y.Text( 'Bold' );
			doc.getMap( 'document' ).set( 'title', text );
			text.format( 0, 4, { bold } );
			doc.getMap( 'state' ).set( 'generation', generation );
			return doc;
		};
		expect( contentOf( create( true, 0 ) ) ).toBe(
			contentOf( create( true, 1 ) )
		);
		expect( contentOf( create( true, 0 ) ) ).not.toBe(
			contentOf( create( false, 0 ) )
		);
	} );

	it( 'returns a rebuilt document with the same content', () => {
		const doc = new Y.Doc();
		doc.getMap( 'document' ).set( 'title', new Y.Text( 'Title' ) );
		const rebuilt = new Y.Doc();
		Y.applyUpdateV2( rebuilt, rebuildCheckedCrdtDoc( doc ) );
		expect( contentOf( rebuilt ) ).toBe( contentOf( doc ) );
		expect( rebuilt.getMap( 'state' ).get( 'generation' ) ).toBe( 1 );

		// Each rebuild is another document, even with the same generation.
		const again = new Y.Doc();
		Y.applyUpdateV2( again, rebuildCheckedCrdtDoc( doc ) );
		const idOf = ( target: Y.Doc ) =>
			target.getMap( 'state' ).get( 'generationId' );
		expect( idOf( rebuilt ) ).toEqual( expect.any( Number ) );
		expect( idOf( rebuilt ) ).toBeGreaterThan( 0 );
		expect( idOf( again ) ).not.toBe( idOf( rebuilt ) );
		expect( contentOf( again ) ).toBe( contentOf( rebuilt ) );
	} );
} );
