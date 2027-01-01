import { beforeAll, describe, expect, test } from 'vitest';
import { render } from 'vitest-browser-react';
import { createBlock, getBlockContent } from '@wordpress/blocks';
import { getLayoutStyles } from '@wordpress/global-styles-engine';
import { registerCoreBlocks } from '@wordpress/block-library';
import '../style.scss';

const url =
	'data:image/svg+xml,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"/>'
	);

// The layout styles of a block theme with a content size and block spacing.
const layoutStyles =
	':root { --wp--style--global--content-size: 200px; }' +
	getLayoutStyles( {
		selector: 'body',
		style: { spacing: { blockGap: '24px' } },
		hasBlockGapSupport: true,
	} );

describe( 'Cover without inner blocks', () => {
	beforeAll( () => registerCoreBlocks() );

	test.each( [
		[ 'color', { customOverlayColor: '#123456' } ],
		[ 'image', { url, dimRatio: 50 } ],
		[ 'repeated image', { url, dimRatio: 50, isRepeated: true } ],
		[ 'video', { url, dimRatio: 50, backgroundType: 'video' } ],
		[
			'gradient and image',
			{ url, dimRatio: 50, gradient: 'vivid-cyan-blue-to-vivid-purple' },
		],
	] )( 'fills the block with the overlay: %s', async ( _, attributes ) => {
		const { container } = await render(
			<>
				<style>{ layoutStyles }</style>
				<div
					style={ { width: '600px' } }
					dangerouslySetInnerHTML={ {
						__html: getBlockContent(
							createBlock( 'core/cover', attributes )
						),
					} }
				/>
			</>
		);
		const cover = container.querySelector( '.wp-block-cover' )!;
		// Without inner blocks, the server adds the layout class to the block
		// itself.
		cover.classList.add( 'is-layout-constrained' );
		const overlay = cover.querySelector( '.wp-block-cover__background' )!;

		expect( cover.getBoundingClientRect().width ).toBe( 600 );
		expect( overlay.getBoundingClientRect().toJSON() ).toEqual(
			cover.getBoundingClientRect().toJSON()
		);
	} );
} );
