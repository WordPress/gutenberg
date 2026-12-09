import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { __unstableSerializeAndClean, createBlock } from '@wordpress/blocks';
import { useEntityBlockEditor, useEntityProp } from '@wordpress/core-data';
import { registerCoreBlocks } from '@wordpress/block-library';
import PostTimeToReadEdit from '../edit';
import type { PostTimeToReadAttributes } from '../types';

vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityProp: vi.fn(),
	useEntityBlockEditor: vi.fn(),
} ) );

globalThis.wpVitest.mockMatchMedia();

function renderEdit( attributes: PostTimeToReadAttributes ) {
	const props = {
		attributes: { displayMode: 'time', ...attributes },
		setAttributes: vi.fn(),
		context: { postId: 1, postType: 'post' },
	} as unknown as Parameters< typeof PostTimeToReadEdit >[ 0 ];
	return render( <PostTimeToReadEdit { ...props } /> );
}

describe( 'PostTimeToReadEdit', () => {
	beforeAll( () => {
		registerCoreBlocks();
	} );

	beforeEach( () => {
		// Post content with 400 words.
		vi.mocked( useEntityProp ).mockReturnValue( [
			Array( 400 ).fill( 'word' ).join( ' ' ),
			vi.fn(),
			undefined,
		] as unknown as ReturnType< typeof useEntityProp > );
		vi.mocked( useEntityBlockEditor ).mockReturnValue( [
			undefined,
			vi.fn(),
			vi.fn(),
		] as unknown as ReturnType< typeof useEntityBlockEditor > );
	} );

	test( 'uses the given average reading speed', () => {
		renderEdit( { averageReadingSpeed: 100, displayAsRange: false } );

		expect( screen.getByText( '4 minutes' ) ).toBeVisible();
	} );

	test( 'uses the default reading speed when none is set', () => {
		renderEdit( { displayAsRange: false } );

		expect( screen.getByText( '2 minutes' ) ).toBeVisible();
	} );

	test.each( [ 0, -100 ] )(
		'falls back to the default reading speed when it is %s',
		( averageReadingSpeed ) => {
			const { unmount } = renderEdit( {
				averageReadingSpeed,
				displayAsRange: false,
			} );
			expect( screen.getByText( '2 minutes' ) ).toBeVisible();
			unmount();

			renderEdit( { averageReadingSpeed, displayAsRange: true } );
			expect( screen.getByText( '2–3 minutes' ) ).toBeVisible();
		}
	);

	test.each( [
		[ 'saved', 'post content' ],
		[
			'edited',
			( {
				blocks,
			}: {
				blocks: Parameters< typeof __unstableSerializeAndClean >[ 0 ];
			} ) => __unstableSerializeAndClean( blocks ),
		],
	] )(
		'leaves out blocks omitted from the published content of a %s post',
		( _, content ) => {
			const hidden = { blockVisibility: false };
			vi.mocked( useEntityProp ).mockReturnValue( [
				content,
				vi.fn(),
				undefined,
			] as unknown as ReturnType< typeof useEntityProp > );
			vi.mocked( useEntityBlockEditor ).mockReturnValue( [
				[
					createBlock( 'core/paragraph', { content: 'One two' } ),
					createBlock( 'core/paragraph', {
						content: 'Three four',
						metadata: hidden,
					} ),
					createBlock( 'core/group', { metadata: hidden }, [
						createBlock( 'core/paragraph', {
							content: 'Five six',
						} ),
					] ),
					createBlock( 'core/paragraph', {
						content: 'Seven eight',
						metadata: {
							blockVisibility: { viewport: { mobile: false } },
						},
					} ),
				],
				vi.fn(),
				vi.fn(),
			] as unknown as ReturnType< typeof useEntityBlockEditor > );

			renderEdit( { displayMode: 'words' } );

			expect( screen.getByText( '4 words' ) ).toBeVisible();
		}
	);
} );
