import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
	privateApis as blocksPrivateApis,
	rawHandler,
} from '@wordpress/blocks';
import { registerCoreBlocks } from '@wordpress/block-library';
import { unlock } from '../../packages/blocks/src/lock-unlock';
import '../../packages/editor/src/hooks';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

const { getInsertableBlocks } = unlock( blocksPrivateApis );

const getBlockNames = ( blocks ) => blocks?.map( ( { name } ) => name );

describe( 'getInsertableBlocks', () => {
	beforeAll( () => {
		registerCoreBlocks();
	} );

	it( 'should fall back to a paragraph with a link when embeds are not allowed', () => {
		const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
		const blocks = rawHandler( { HTML: `<p>${ url }</p>` } );

		expect( getBlockNames( blocks ) ).toEqual( [ 'core/embed' ] );

		const insertableBlocks = getInsertableBlocks(
			blocks,
			null,
			( { name } ) => name !== 'core/embed'
		);

		expect( getBlockNames( insertableBlocks ) ).toEqual( [
			'core/paragraph',
		] );
		expect( insertableBlocks[ 0 ].attributes.content.toString() ).toBe(
			`<a href="${ url }">${ url }</a>`
		);
	} );

	it( 'should keep allowed blocks and convert disallowed ones in order', () => {
		const url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
		const blocks = rawHandler( {
			HTML: `<p>Before</p><p>${ url }</p><p>After</p>`,
		} );

		expect( getBlockNames( blocks ) ).toEqual( [
			'core/paragraph',
			'core/embed',
			'core/paragraph',
		] );

		const insertableBlocks = getInsertableBlocks(
			blocks,
			null,
			( { name } ) => name !== 'core/embed'
		);

		expect( getBlockNames( insertableBlocks ) ).toEqual( [
			'core/paragraph',
			'core/paragraph',
			'core/paragraph',
		] );
		expect( insertableBlocks[ 1 ].attributes.content.toString() ).toBe(
			`<a href="${ url }">${ url }</a>`
		);
	} );

	it( 'should return null when a disallowed shortcode block has no insertable form', () => {
		const blocks = rawHandler( {
			HTML: '<p>[gallery ids="1,2,3"]</p>',
		} );

		expect( getBlockNames( blocks ) ).toEqual( [ 'core/gallery' ] );

		const insertableBlocks = getInsertableBlocks(
			blocks,
			null,
			( { name } ) => name !== 'core/gallery'
		);

		expect( insertableBlocks ).toBeNull();
	} );
} );
