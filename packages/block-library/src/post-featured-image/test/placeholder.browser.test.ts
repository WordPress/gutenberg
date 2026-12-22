import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { screen, waitFor } from '@testing-library/react';
import { createBlock } from '@wordpress/blocks';
import { initializeEditor } from '@wordpress/integration-tests/helpers/integration-test-editor';
import { registerCoreBlocks } from '@wordpress/block-library';
import '../../../../components/src/placeholder/style.scss';
import '../style.scss';
import '../editor.scss';

// The base layout styles come from the server.
const LAYOUT_CSS = `
	.is-layout-flex { display: flex; flex-wrap: wrap; align-items: center; }
	.is-layout-flex > * { margin: 0; }
`;

async function setup(
	attributes: Record< string, unknown >,
	layout: Record< string, unknown > = {},
	stackStyle: Record< string, unknown > = {}
) {
	await initializeEditor(
		{
			name: 'core/group',
			attributes: {
				layout: {
					type: 'flex',
					orientation: 'vertical',
					justifyContent: 'stretch',
					...layout,
				},
				style: stackStyle,
			},
			innerBlocks: [
				createBlock( 'core/post-featured-image', attributes ),
				createBlock( 'core/paragraph', { content: 'Next block' } ),
			],
		},
		false,
		{}
	);

	const block = await screen.findByLabelText( 'Block: Featured Image' );
	// eslint-disable-next-line testing-library/no-node-access
	const placeholder = block.querySelector< HTMLElement >(
		'.components-placeholder'
	)!;
	const stack = screen.getByLabelText( /^Block: (Stack|Row)$/ );
	stack.style.width = '400px';
	await waitFor( () =>
		expect( getComputedStyle( stack ).display ).toBe( 'flex' )
	);

	return {
		block: block.getBoundingClientRect(),
		placeholder: placeholder.getBoundingClientRect(),
		next: screen.getByText( 'Next block' ).getBoundingClientRect(),
	};
}

describe( 'Post Featured Image placeholder in a Stack', () => {
	let style: HTMLStyleElement;

	beforeEach( async () => {
		await page.viewport( 1200, 800 );
		registerCoreBlocks();
		style = document.createElement( 'style' );
		style.textContent = LAYOUT_CSS;
		document.head.append( style );
	} );

	afterEach( () => style.remove() );

	test.each( [
		[ 'an aspect ratio', { aspectRatio: '1' }, 400, 400 ],
		[
			'a linked aspect ratio',
			{ aspectRatio: '1', isLink: true },
			400,
			400,
		],
		[
			'an aspect ratio and a relative width',
			{ aspectRatio: '1', width: '50%' },
			200,
			200,
		],
		[
			'an aspect ratio and margins',
			{
				aspectRatio: '1',
				style: { spacing: { margin: { left: '30px', right: '30px' } } },
			},
			340,
			340,
		],
		[
			'an aspect ratio and a fixed width',
			{ aspectRatio: '1', width: '150px' },
			150,
			150,
		],
		[ 'a fixed height', { height: '250px' }, 400, 250 ],
		[ 'no custom size', {}, 400, 200 ],
	] )(
		'does not cover the next block with %s',
		async ( _, attributes, width, height ) => {
			const { block, placeholder, next } = await setup( attributes );

			expect( placeholder.width ).toBeCloseTo( width );
			expect( placeholder.height ).toBeCloseTo( height );
			expect( block.height ).toBeCloseTo( height );
			expect( next.top ).toBeGreaterThanOrEqual( placeholder.bottom );
		}
	);

	// The class names of a Stack stay the same when small screens change its layout.
	test.each( [
		[ 'a centered Stack', { justifyContent: 'center' }, {} ],
		[ 'a Row', { orientation: 'horizontal', justifyContent: 'left' }, {} ],
		[
			'a Stack that is centered on small screens',
			{},
			{ '@mobile': { layout: { justifyContent: 'center' } } },
		],
		[
			'a Stack that is a Row on small screens',
			{},
			{ '@mobile': { layout: { orientation: 'horizontal' } } },
		],
	] )(
		'does not stretch the block around a fixed width in %s',
		async ( _, layout, stackStyle ) => {
			await page.viewport( 420, 800 );
			const { block, placeholder } = await setup(
				{
					aspectRatio: '1',
					width: '150px',
					style: { border: { radius: '50%' } },
				},
				layout,
				stackStyle
			);

			expect( placeholder.width ).toBeCloseTo( 150 );
			expect( block.width ).toBeCloseTo( 150 );
		}
	);

	test( 'does not stretch the block around a relative width in a centered Stack', async () => {
		const { block } = await setup(
			{ aspectRatio: '1' },
			{ justifyContent: 'center' }
		);

		expect( block.width ).toBeLessThan( 400 );
	} );
} );
