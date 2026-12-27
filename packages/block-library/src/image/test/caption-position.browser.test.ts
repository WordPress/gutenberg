import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { render } from 'vitest-browser-react';
import { screen, within } from '@testing-library/react';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import type { BlockConfiguration, BlockEditProps } from '@wordpress/blocks';
import {
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import { useDispatch } from '@wordpress/data';
import { createElement, useEffect } from '@wordpress/element';
import { initializeEditor } from '@wordpress/integration-tests/helpers/integration-test-editor';
import { registerCoreBlocks } from '@wordpress/block-library';
import { unlock } from '../../lock-unlock';
import '../../../../components/src/popover/style.scss';
import '../../gallery/style.scss';
import '../style.scss';

const imageUrl =
	'data:image/svg+xml,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="black"/></svg>'
	);

const initialViewport = {
	width: window.innerWidth,
	height: window.innerHeight,
};

function createImage( alt: string, caption: string ) {
	return createBlock( 'core/image', { url: imageUrl, alt, caption } );
}

const VIEWPORT_SELECTOR = 'test/image-caption-viewport';

function ViewportSelector( { isSelected }: BlockEditProps ) {
	const { setResponsiveEditing, setStyleStateViewport } = unlock(
		useDispatch( blockEditorStore )
	);
	useEffect( () => {
		if ( isSelected ) {
			setResponsiveEditing( true );
			setStyleStateViewport( '@mobile' );
		}
	}, [ isSelected, setResponsiveEditing, setStyleStateViewport ] );
	return createElement( 'div', useBlockProps(), 'Edit mobile styles' );
}

async function openMobileCaptionPosition( image: HTMLElement ) {
	await userEvent.click( screen.getByText( 'Edit mobile styles' ) );
	await userEvent.click( image );
	return within(
		await screen.findByRole( 'radiogroup', {
			name: 'Image caption position',
		} )
	);
}

async function openCaptionPosition( image: HTMLElement ) {
	await userEvent.click( image );
	await userEvent.click( screen.getByRole( 'tab', { name: 'Settings' } ) );
	return within(
		await screen.findByRole( 'radiogroup', {
			name: 'Image caption position',
		} )
	);
}

async function resetCaptionSettings() {
	await userEvent.click(
		screen.getByRole( 'button', { name: 'Settings options' } )
	);
	await userEvent.click(
		await screen.findByRole( 'menuitem', { name: 'Reset all' } )
	);
}

describe( 'Image caption position', () => {
	beforeEach( () => {
		registerCoreBlocks();
		registerBlockType( VIEWPORT_SELECTOR, {
			apiVersion: 3,
			title: 'Viewport selector',
			category: 'text',
			edit: ViewportSelector,
			save: () => null,
		} as unknown as BlockConfiguration );
	} );
	afterEach( () =>
		page.viewport( initialViewport.width, initialViewport.height )
	);

	test.each( [
		[ 'width', { width: '120px' } ],
		[ 'height', { width: 'auto', height: '80px' } ],
		[ 'a resolution preset', { sizeSlug: 'medium' } ],
	] )(
		'overlays the caption on an image sized by %s without moving it',
		async ( _, size ) => {
			await initializeEditor(
				createBlock( 'core/image', {
					url: imageUrl,
					alt: 'Mountain',
					caption: 'A caption',
					...size,
				} ),
				false,
				{}
			);
			const image = screen.getByRole< HTMLImageElement >( 'img', {
				name: 'Mountain',
			} );
			await image.decode();
			const options = await openCaptionPosition( image );
			const caption = screen.getByText( 'A caption' );

			expect(
				options.getByRole( 'radio', { name: 'Outside image' } )
			).toBeChecked();
			expect( getComputedStyle( caption ).position ).toBe( 'static' );
			const { width, left } = image.getBoundingClientRect();
			const figure = screen.getByRole( 'document', {
				name: 'Block: Image',
			} );
			const figureWidth = figure.getBoundingClientRect().width;

			await userEvent.click(
				options.getByRole( 'radio', { name: 'Overlay' } )
			);
			expect( getComputedStyle( caption ).position ).toBe( 'absolute' );
			expect( image.getBoundingClientRect().width ).toBeCloseTo( width );
			expect( image.getBoundingClientRect().left ).toBeCloseTo( left );
			expect( figure.getBoundingClientRect().width ).toBeCloseTo(
				figureWidth
			);
			expect( caption.getBoundingClientRect().width ).toBeCloseTo(
				width
			);
			expect( caption.getBoundingClientRect().left ).toBeCloseTo( left );
			expect( caption.getBoundingClientRect().bottom ).toBeCloseTo(
				image.getBoundingClientRect().bottom
			);
		}
	);

	test( 'changes the caption position only at the selected viewport and resets it to the base position', async () => {
		await page.viewport( 480, 900 );
		await initializeEditor(
			[
				createBlock( 'core/image', {
					url: imageUrl,
					alt: 'Mountain',
					caption: 'A caption',
					captionPosition: 'overlay',
					style: { '@tablet': { captionPosition: 'outside' } },
				} ),
				createBlock( VIEWPORT_SELECTOR ),
			],
			false,
			{}
		);
		const image = screen.getByRole( 'img', { name: 'Mountain' } );
		const caption = screen.getByText( 'A caption' );
		const options = await openMobileCaptionPosition( image );
		const overlay = options.getByRole( 'radio', { name: 'Overlay' } );
		expect( overlay ).toBeChecked();

		await userEvent.click(
			options.getByRole( 'radio', { name: 'Outside image' } )
		);
		expect( getComputedStyle( caption ).position ).toBe( 'static' );
		await page.viewport( 1280, 900 );
		expect( getComputedStyle( caption ).position ).toBe( 'absolute' );
		await page.viewport( 480, 900 );
		expect( getComputedStyle( caption ).position ).toBe( 'static' );

		await resetCaptionSettings();
		expect( overlay ).toBeChecked();
		expect( getComputedStyle( caption ).position ).toBe( 'absolute' );
		await page.viewport( 700, 900 );
		expect( getComputedStyle( caption ).position ).toBe( 'static' );
	} );

	test.each( [ 'flex', 'grid' ] )(
		'overrides a %s Gallery caption position for one image at the selected viewport',
		async ( layout ) => {
			await page.viewport( 1280, 900 );
			// The integration editor loads block styles without the site's base layout styles.
			await render(
				createElement(
					'style',
					null,
					'body .is-layout-flex { display: flex; flex-wrap: wrap; align-items: center; } body .is-layout-grid { display: grid; }'
				)
			);
			await initializeEditor(
				[
					createBlock(
						'core/gallery',
						{
							layout: { type: layout, columnCount: 2 },
							style: {
								'@mobile': { captionPosition: 'outside' },
							},
						},
						[
							createImage( 'Mountain', 'Mountain caption' ),
							createImage( 'Lake', 'Lake caption' ),
						]
					),
					createBlock( VIEWPORT_SELECTOR ),
				],
				false,
				{}
			);
			const mountainCaption = screen.getByText( 'Mountain caption' );
			const lakeCaption = screen.getByText( 'Lake caption' );
			const gallery = screen.getByLabelText(
				layout === 'grid' ? 'Block: Gallery Grid' : 'Block: Gallery'
			);
			expect( getComputedStyle( gallery ).display ).toBe( layout );
			const mountainImage = screen.getByRole( 'img', {
				name: 'Mountain',
			} );
			const options = await openCaptionPosition( mountainImage );

			expect(
				options.getByRole( 'radio', { name: 'Overlay' } )
			).toBeChecked();
			expect( getComputedStyle( mountainCaption ).position ).toBe(
				'absolute'
			);
			await userEvent.click(
				options.getByRole( 'radio', { name: 'Outside image' } )
			);
			expect( getComputedStyle( mountainCaption ).position ).toBe(
				'static'
			);
			expect( getComputedStyle( lakeCaption ).position ).toBe(
				'absolute'
			);
			expect( lakeCaption.getBoundingClientRect().bottom ).toBeCloseTo(
				screen
					.getByRole( 'img', { name: 'Lake' } )
					.getBoundingClientRect().bottom
			);
			await resetCaptionSettings();

			await page.viewport( 480, 900 );
			const mobileOptions =
				await openMobileCaptionPosition( mountainImage );
			const outside = mobileOptions.getByRole( 'radio', {
				name: 'Outside image',
			} );
			expect( outside ).toBeChecked();
			await userEvent.click(
				mobileOptions.getByRole( 'radio', { name: 'Overlay' } )
			);
			expect( getComputedStyle( mountainCaption ).position ).toBe(
				'absolute'
			);
			expect( getComputedStyle( lakeCaption ).position ).toBe( 'static' );
			expect(
				mountainCaption.getBoundingClientRect().bottom
			).toBeCloseTo( mountainImage.getBoundingClientRect().bottom );
			await page.viewport( 1280, 900 );
			expect( getComputedStyle( mountainCaption ).position ).toBe(
				'absolute'
			);
			await page.viewport( 480, 900 );

			await resetCaptionSettings();
			expect( getComputedStyle( mountainCaption ).position ).toBe(
				'static'
			);
			expect( outside ).toBeChecked();
		}
	);
} );
