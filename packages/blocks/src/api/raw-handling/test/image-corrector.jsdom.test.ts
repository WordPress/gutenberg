import { describe, expect, it, vi } from 'vitest';
import { createBlobURL } from '@wordpress/blob';
import imageCorrector from '../image-corrector';
import { deepFilterHTML } from '../utils';

vi.mock( import( '@wordpress/blob' ), () => ( {
	createBlobURL: vi.fn( () => 'blob:local-url' ),
} ) );

describe( 'imageCorrector', () => {
	it( 'should correct image source', () => {
		const input = '<img src="file:LOW-RES.png">';
		const output = '<img src="">';
		expect( deepFilterHTML( input, [ imageCorrector ] ) ).toEqual( output );
	} );

	it( 'should remove trackers', () => {
		const input = '<img src="" height="1" width="1">';
		const output = '';
		expect( deepFilterHTML( input, [ imageCorrector ] ) ).toEqual( output );
	} );

	it( 'should give each pasted data-URI image a unique filename', () => {
		// 1x1 transparent PNG.
		const dataURI =
			'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC';
		deepFilterHTML( `<img src="${ dataURI }"><img src="${ dataURI }">`, [
			imageCorrector,
		] );

		const names = vi
			.mocked( createBlobURL )
			.mock.calls.map( ( [ file ] ) => file.name );
		expect( names ).toHaveLength( 2 );
		expect( names[ 0 ] ).toMatch( /^image-[0-9a-f]{8}\.png$/ );
		expect( names[ 1 ] ).toMatch( /^image-[0-9a-f]{8}\.png$/ );
		// Distinct names avoid the server-side wp_unique_filename() collision.
		expect( names[ 0 ] ).not.toBe( names[ 1 ] );
	} );

	it( 'should decode base64 and URL-encoded data URIs', async () => {
		vi.mocked( createBlobURL ).mockClear();
		deepFilterHTML(
			`<img src="data:image/png;base64,/wA="><img src="data:image/svg+xml,%3Csvg viewBox='0,0,1,1'/%3E">`,
			[ imageCorrector ]
		);

		const [ png, svg ] = vi
			.mocked( createBlobURL )
			.mock.calls.map( ( [ file ] ) => file );
		expect( png.type ).toBe( 'image/png' );
		expect( png.size ).toBe( 2 );
		expect( svg.type ).toBe( 'image/svg+xml' );
		expect( svg.size ).toBe( `<svg viewBox='0,0,1,1'/>`.length );
	} );
} );
