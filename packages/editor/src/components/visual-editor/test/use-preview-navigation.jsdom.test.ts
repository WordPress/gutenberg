import { describe, expect, it, vi } from 'vitest';
import { parsePermalink } from '../use-preview-navigation';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'parsePermalink', () => {
	const home = 'https://example.org';

	it( 'reads the homepage, with or without a trailing slash', () => {
		expect( parsePermalink( 'https://example.org', home ) ).toEqual( {
			kind: 'homepage',
		} );
		expect( parsePermalink( 'https://example.org/', home ) ).toEqual( {
			kind: 'homepage',
		} );
		expect( parsePermalink( '/', home ) ).toEqual( { kind: 'homepage' } );
	} );

	it( 'reads the document a plain permalink names', () => {
		expect(
			parsePermalink( 'https://example.org/?page_id=12', home )
		).toEqual( { kind: 'document', postType: 'page', id: 12 } );
		expect( parsePermalink( 'https://example.org/?p=7', home ) ).toEqual( {
			kind: 'document',
			postType: 'post',
			id: 7,
		} );
		expect(
			parsePermalink( 'https://example.org/?post_type=book&p=7', home )
		).toEqual( { kind: 'document', postType: 'book', id: 7 } );
	} );

	it( 'reads the slug a pretty permalink ends in', () => {
		expect(
			parsePermalink( 'https://example.org/about/team/', home )
		).toEqual( { kind: 'slug', slug: 'team', path: '/about/team' } );
		expect(
			parsePermalink( 'https://example.org/2026/12/15/Hello-World', home )
		).toEqual( {
			kind: 'slug',
			slug: 'hello-world',
			path: '/2026/12/15/hello-world',
		} );
	} );

	it( 'reads addresses relative to the site', () => {
		expect( parsePermalink( '/about/', home ) ).toEqual( {
			kind: 'slug',
			slug: 'about',
			path: '/about',
		} );
	} );

	it( 'reads a site in a directory', () => {
		const directoryHome = 'https://example.org/blog';
		expect(
			parsePermalink( 'https://example.org/blog/', directoryHome )
		).toEqual( { kind: 'homepage' } );
		expect(
			parsePermalink( 'https://example.org/blog/about/', directoryHome )
		).toEqual( { kind: 'slug', slug: 'about', path: '/blog/about' } );
		expect(
			parsePermalink( 'https://example.org/about/', directoryHome )
		).toBeUndefined();
		expect(
			parsePermalink( 'https://example.org/blogroll/', directoryHome )
		).toBeUndefined();
	} );

	it( 'leaves out what leads away from the site', () => {
		expect(
			parsePermalink( 'https://wordpress.org/about/', home )
		).toBeUndefined();
		expect(
			parsePermalink( 'mailto:someone@example.org', home )
		).toBeUndefined();
	} );

	it( 'leaves out a search or an archive on the homepage’s address', () => {
		expect(
			parsePermalink( 'https://example.org/?s=hello', home )
		).toBeUndefined();
		expect(
			parsePermalink( 'https://example.org/?cat=3', home )
		).toBeUndefined();
	} );

	it( 'leaves out what is no address', () => {
		expect( parsePermalink( 'https://', home ) ).toBeUndefined();
		expect( parsePermalink( '/about/', 'not an address' ) ).toBeUndefined();
	} );
} );
