import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkAddress } from '../../src/core/write-links.ts';
import { postAddress } from '../../src/editor/post-address.ts';

const open = ( href: string, permalink: string | null ) =>
	linkAddress( href, postAddress( permalink ) );

test( 'a link goes where it goes in the post', () => {
	for ( const [ href, permalink, expected ] of [
		[ '/about', 'https://example.com/post/', 'https://example.com/about' ],
		[ '/about', 'https://example.com/?p=5', 'https://example.com/about' ],
		// On a site in a subfolder, /about is outside the site.
		[
			'/about',
			'https://example.com/blog/a/',
			'https://example.com/about',
		],
		[
			'/blog/about',
			'https://example.com/blog/?p=5',
			'https://example.com/blog/about',
		],
		[
			'../b/',
			'https://example.com/blog/a/',
			'https://example.com/blog/b/',
		],
		[
			'?page_id=2',
			'https://example.com/blog/?p=5',
			'https://example.com/blog/?page_id=2',
		],
	] ) {
		assert.equal( open( href, permalink ), expected );
	}
} );

test( 'nothing of a preview address is in the file', () => {
	const preview =
		'https://a:b@example.com/?p=5&preview_id=5&preview_nonce=0123456789#x';
	assert.equal( postAddress( preview ), 'https://example.com/' );
	assert.equal( open( '/about', preview ), 'https://example.com/about' );
} );

test( 'without an address there is no base', () => {
	assert.equal( postAddress( null ), undefined );
	assert.equal( postAddress( undefined ), undefined );
	assert.equal( postAddress( '/post' ), undefined );
	assert.equal( postAddress( 'javascript:alert(1)' ), undefined );
	assert.equal( open( '/about', null ), undefined );
} );
