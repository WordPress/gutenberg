import { beforeEach, describe, expect, test, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createBlock, registerBlockType } from '@wordpress/blocks';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import {
	store as blockEditorStore,
	useBlockProps,
} from '@wordpress/block-editor';
import { useDispatch, useSelect } from '@wordpress/data';
import { createElement, useEffect } from '@wordpress/element';
import {
	initializeEditor,
	selectBlock,
} from '@wordpress/integration-tests/helpers/integration-test-editor';
import { registerCoreBlocks } from '@wordpress/block-library';
import { unlock } from '../../lock-unlock';
import useGetMedia from '../use-get-media';
import type { GalleryMedia } from '../types';

// The attachment records never resolve in this environment, so a test that
// needs the images' sizes provides them through this hook.
vi.mock( import( '../use-get-media' ), () => ( { default: vi.fn() } ) );

const NO_MEDIA: GalleryMedia[] = [];

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const IMAGE_ATTRIBUTES = {
	id: 1,
	url: 'https://example.com/image.jpg',
	alt: 'Example image',
};

const VIEWPORT_STATE_INITIALIZER = 'test/viewport-state-initializer';

const createGallery = ( attributes = {} ) =>
	createBlock( 'core/gallery', attributes, [
		createBlock( 'core/image', IMAGE_ATTRIBUTES ),
		createBlock( 'core/image', {
			...IMAGE_ATTRIBUTES,
			id: 2,
		} ),
	] );

// Ratios for the aspect ratio control. Without them only Original is offered,
// so the control shows only for a saved ratio that isn't offered.
const ASPECT_RATIO_SETTINGS = {
	__experimentalFeatures: {
		dimensions: {
			defaultAspectRatios: true,
			aspectRatios: {
				default: [
					{ name: 'Square - 1:1', slug: 'square', ratio: '1' },
					{ name: 'Wide - 16:9', slug: '16-9', ratio: '16/9' },
					{ name: 'Tall - 9:16', slug: '9-16', ratio: '9/16' },
				],
				theme: [ { name: 'Avatar', slug: 'avatar', ratio: '1' } ],
			},
		},
	},
};

function ViewportStateInitializer() {
	const { setResponsiveEditing, setStyleStateViewport } = unlock(
		useDispatch( blockEditorStore )
	);

	useEffect( () => {
		setResponsiveEditing( true );
		setStyleStateViewport( '@mobile' );
	}, [ setResponsiveEditing, setStyleStateViewport ] );

	return createElement( 'div', useBlockProps() );
}

const MULTI_SELECTION_INITIALIZER = 'test/multi-selection-initializer';

// Renders a button that selects every Gallery in the editor. The galleries must
// be next to each other, since a multi-selection is a range of blocks.
// Selecting from a click rather than on mount keeps the block toolbar from
// opening while the editor is still being set up.
function MultiSelectionInitializer() {
	const { getBlockOrder, getBlockName } = useSelect( blockEditorStore );
	const { multiSelect } = useDispatch( blockEditorStore );

	function multiSelectGalleries() {
		const clientIds = getBlockOrder().filter(
			( id ) => getBlockName( id ) === 'core/gallery'
		);
		multiSelect( clientIds[ 0 ], clientIds[ clientIds.length - 1 ] );
	}

	return createElement(
		'div',
		useBlockProps(),
		createElement(
			'button',
			{ type: 'button', onClick: multiSelectGalleries },
			'Select galleries'
		)
	);
}

async function selectGalleries() {
	await userEvent.click(
		screen.getByRole( 'button', { name: 'Select galleries' } )
	);
}

/**
 * Registers the core blocks up front so inner blocks can be created before the
 * editor is initialized, then renders the given block.
 *
 * @param block    Block to render, created with `createBlock`.
 * @param settings Additional editor settings.
 */
async function setup( block: Block | Block[], settings?: object ) {
	return initializeEditor( block, false, settings as object );
}

describe( 'Gallery block', () => {
	beforeEach( () => {
		vi.mocked( useGetMedia ).mockReturnValue( NO_MEDIA );
		registerCoreBlocks();
		registerBlockType( VIEWPORT_STATE_INITIALIZER, {
			apiVersion: 3,
			title: 'Viewport state initializer',
			category: 'text',
			supports: {
				html: false,
				inserter: false,
			},
			edit: ViewportStateInitializer,
			save: () => null,
		} as unknown as BlockConfiguration );
		registerBlockType( MULTI_SELECTION_INITIALIZER, {
			apiVersion: 3,
			title: 'Multi-selection initializer',
			category: 'text',
			supports: {
				html: false,
				inserter: false,
			},
			edit: MultiSelectionInitializer,
			save: () => null,
		} as unknown as BlockConfiguration );
	} );

	describe( 'Block toolbar', () => {
		test( 'does not offer alignment for an image inside a gallery', async () => {
			await setup(
				createBlock( 'core/gallery', {}, [
					createBlock( 'core/image', IMAGE_ATTRIBUTES ),
				] )
			);

			await selectBlock( 'Block: Image' );

			// The gallery lays its images out with the flex layout, which
			// permits no alignments, so the child image must not offer them.
			expect(
				screen.queryByRole( 'button', { name: 'Align block' } )
			).not.toBeInTheDocument();
		} );

		test( 'offers alignment for an image outside a gallery', async () => {
			await setup( createBlock( 'core/image', IMAGE_ATTRIBUTES ) );

			await selectBlock( 'Block: Image' );

			expect(
				screen.getByRole( 'button', { name: 'Align block' } )
			).toBeInTheDocument();
		} );
	} );

	describe( 'Order by', () => {
		test( 'offers a sort control in Settings for a static gallery that reads as a custom order until the media resolves', async () => {
			await setup( createGallery() );
			await selectBlock( 'Block: Gallery' );

			const orderBy = await screen.findByRole( 'combobox', {
				name: 'Order by',
			} );
			expect( orderBy ).toHaveTextContent( 'Custom' );
			await userEvent.click( orderBy );
			// The attachment records never resolve in this environment, so
			// there's nothing to sort by yet; Random doesn't need them. Custom
			// is only choosable while Random is on, since that's all it does.
			expect(
				await screen.findByRole( 'option', {
					name: 'Newest to oldest',
				} )
			).toHaveAttribute( 'aria-disabled', 'true' );
			expect(
				await screen.findByRole( 'option', { name: 'Custom' } )
			).toHaveAttribute( 'aria-disabled', 'true' );
			expect(
				await screen.findByRole( 'option', { name: 'Random' } )
			).not.toHaveAttribute( 'aria-disabled' );
		} );

		test( 'stores a random order for a static gallery and clears it when choosing the custom order', async () => {
			await setup( createGallery() );
			await selectBlock( 'Block: Gallery' );

			const orderBy = await screen.findByRole( 'combobox', {
				name: 'Order by',
			} );
			await userEvent.click( orderBy );
			await userEvent.click(
				await screen.findByRole( 'option', { name: 'Random' } )
			);
			expect( orderBy ).toHaveTextContent( 'Random' );
			await userEvent.click( orderBy );
			expect(
				await screen.findByRole( 'option', { name: 'Custom' } )
			).not.toHaveAttribute( 'aria-disabled' );

			await userEvent.click(
				await screen.findByRole( 'option', { name: 'Custom' } )
			);
			expect( orderBy ).toHaveTextContent( 'Custom' );
			await userEvent.click( orderBy );
			expect(
				await screen.findByRole( 'option', { name: 'Custom' } )
			).toHaveAttribute( 'aria-disabled', 'true' );
		} );

		test( 'offers a random order but no custom order for a dynamic gallery', async () => {
			await setup(
				createBlock( 'core/gallery', {
					dynamicContent: { source: 'core/attached-media' },
				} )
			);
			await selectBlock( 'Block: Dynamic Gallery' );

			const orderBy = await screen.findByRole( 'combobox', {
				name: 'Order by',
			} );
			expect( orderBy ).toHaveTextContent( 'Newest to oldest' );
			await userEvent.click( orderBy );
			expect(
				screen.queryByRole( 'option', { name: 'Custom' } )
			).not.toBeInTheDocument();
			await userEvent.keyboard( '{Escape}' );
			// The order lives in Settings; the Source panel is a plain
			// PanelBody with no resettable items, hence no options menu.
			expect(
				screen.getByRole( 'button', { name: 'Settings options' } )
			).toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Source options' } )
			).not.toBeInTheDocument();

			await userEvent.click( orderBy );
			await userEvent.click(
				await screen.findByRole( 'option', { name: 'Random' } )
			);
			expect( orderBy ).toHaveTextContent( 'Random' );

			await userEvent.click( orderBy );
			await userEvent.click(
				await screen.findByRole( 'option', { name: 'A → Z' } )
			);
			expect( orderBy ).toHaveTextContent( 'A → Z' );
		} );
	} );

	describe( 'Resolution', () => {
		test( 'shows the saved size as unavailable when none of the images has it', async () => {
			// Small images, with only a thumbnail and the full size.
			const sizes = {
				thumbnail: { source_url: 'image-150x150.jpg' },
				full: { source_url: 'image.jpg' },
			};
			vi.mocked( useGetMedia ).mockReturnValue( [
				{ id: 1, media_details: { sizes } },
				{ id: 2, media_details: { sizes } },
			] );
			await setup( createGallery() );
			await selectBlock( 'Block: Gallery' );

			// The Gallery keeps its default `large` size.
			const resolution = await screen.findByRole( 'combobox', {
				name: 'Resolution',
			} );
			expect( resolution ).toHaveTextContent( 'large (unavailable)' );
			await userEvent.click( resolution );
			expect(
				await screen.findByRole( 'option', {
					name: 'large (unavailable)',
				} )
			).toHaveAttribute( 'aria-disabled', 'true' );
			expect(
				await screen.findByRole( 'option', { name: 'Thumbnail' } )
			).not.toHaveAttribute( 'aria-disabled' );
		} );
	} );

	describe( 'Aspect ratio', () => {
		test( 'shows a saved ratio the theme no longer offers as unavailable', async () => {
			await setup(
				createGallery( { aspectRatio: '4/3' } ),
				ASPECT_RATIO_SETTINGS
			);
			await selectBlock( 'Block: Gallery' );

			const aspectRatio = await screen.findByRole( 'combobox', {
				name: 'Aspect ratio',
			} );
			expect( aspectRatio ).toHaveTextContent( '4/3 (unavailable)' );
			await userEvent.click( aspectRatio );
			expect(
				await screen.findByRole( 'option', {
					name: '4/3 (unavailable)',
				} )
			).toHaveAttribute( 'aria-disabled', 'true' );
			expect(
				await screen.findByRole( 'option', { name: 'Original' } )
			).not.toHaveAttribute( 'aria-disabled' );
		} );

		test( 'groups the ratios by orientation, after those that have none', async () => {
			// 4/3 is not offered, so it stays first as unavailable instead of
			// joining the landscape ratios.
			await setup(
				createGallery( { aspectRatio: '4/3' } ),
				ASPECT_RATIO_SETTINGS
			);
			await selectBlock( 'Block: Gallery' );
			await userEvent.click(
				await screen.findByRole( 'combobox', { name: 'Aspect ratio' } )
			);

			const toLabels = ( options: HTMLElement[] ) =>
				options.map( ( option ) => option.textContent );
			const landscape = await screen.findByRole( 'group', {
				name: 'Landscape',
			} );
			const portrait = screen.getByRole( 'group', { name: 'Portrait' } );

			expect(
				toLabels( within( landscape ).getAllByRole( 'option' ) )
			).toEqual( [ 'Wide - 16:9' ] );
			expect(
				toLabels( within( portrait ).getAllByRole( 'option' ) )
			).toEqual( [ 'Tall - 9:16' ] );
			expect(
				toLabels(
					within( screen.getByRole( 'listbox' ) ).getAllByRole(
						'option'
					)
				)
			).toEqual( [
				'4/3 (unavailable)',
				'Original',
				'Square - 1:1',
				'Avatar',
				'Wide - 16:9',
				'Tall - 9:16',
			] );
		} );

		test( 'lists a theme ratio that is not a string with those that have no orientation', async () => {
			const { dimensions } = ASPECT_RATIO_SETTINGS.__experimentalFeatures;
			await setup( createGallery(), {
				__experimentalFeatures: {
					dimensions: {
						...dimensions,
						aspectRatios: {
							...dimensions.aspectRatios,
							theme: [
								{ name: 'Number', slug: 'number', ratio: 1.5 },
								{ name: 'No ratio', slug: 'no-ratio' },
							],
						},
					},
				},
			} );
			await selectBlock( 'Block: Gallery' );
			await userEvent.click(
				await screen.findByRole( 'combobox', { name: 'Aspect ratio' } )
			);

			expect(
				within( await screen.findByRole( 'listbox' ) )
					.getAllByRole( 'option' )
					.map( ( option ) => option.textContent )
			).toEqual( [
				'Original',
				'Square - 1:1',
				'Number',
				'No ratio',
				'Wide - 16:9',
				'Tall - 9:16',
			] );
		} );

		test( 'keeps the control for a saved ratio when no ratios are offered', async () => {
			// Without ratios from the theme or the defaults, only Original is
			// offered.
			await setup( createGallery( { aspectRatio: '4/3' } ) );
			await selectBlock( 'Block: Gallery' );

			expect(
				await screen.findByRole( 'combobox', { name: 'Aspect ratio' } )
			).toHaveTextContent( '4/3 (unavailable)' );
		} );

		test( 'keeps the control for a viewport override to Original when no ratios are offered', async () => {
			await setup( [
				createGallery( {
					aspectRatio: '4/3',
					layout: { type: 'grid' },
				} ),
				createBlock( VIEWPORT_STATE_INITIALIZER ),
			] );
			await selectBlock( 'Block: Gallery Grid' );

			const aspectRatio = await screen.findByRole( 'combobox', {
				name: 'Aspect ratio',
			} );
			await userEvent.click( aspectRatio );
			await userEvent.click(
				await screen.findByRole( 'option', { name: 'Original' } )
			);

			// Original is now the only item, but the override can still be
			// reset to bring back the saved ratio.
			expect(
				screen.getByRole( 'combobox', { name: 'Aspect ratio' } )
			).toHaveTextContent( 'Original' );
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Settings options' } )
			);
			await userEvent.click(
				await screen.findByRole( 'menuitem', {
					name: 'Aspect ratio, reset to default',
				} )
			);
			expect(
				await screen.findByRole( 'combobox', { name: 'Aspect ratio' } )
			).toHaveTextContent( '4/3 (unavailable)' );
		} );
	} );

	describe( 'Layout', () => {
		test( 'keeps the custom Gallery controls for the default Flex layout', async () => {
			await setup( createGallery() );
			await selectBlock( 'Block: Gallery' );

			expect(
				await screen.findByRole( 'slider', { name: 'Columns' } )
			).toBeInTheDocument();
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).toBeInTheDocument();
			expect(
				screen.queryByText( 'Min. column width' )
			).not.toBeInTheDocument();
		} );

		test( 'shows only viewport-enabled Flex Gallery settings while editing a viewport state', async () => {
			await setup( [
				createGallery(),
				createBlock( VIEWPORT_STATE_INITIALIZER ),
			] );
			await selectBlock( 'Block: Gallery' );

			expect(
				await screen.findByRole( 'slider', { name: 'Columns' } )
			).toBeInTheDocument();
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).toBeInTheDocument();
			expect(
				screen.queryByRole( 'combobox', { name: 'Order by' } )
			).not.toBeInTheDocument();
		} );

		test( 'sets a mobile caption position on a Grid Gallery and restores the desktop position on reset', async () => {
			await setup( [
				createGallery( {
					layout: { type: 'grid' },
					captionPosition: 'outside',
				} ),
				createBlock( VIEWPORT_STATE_INITIALIZER ),
			] );
			await selectBlock( 'Block: Gallery Grid' );

			const captionPosition = await screen.findByRole( 'radiogroup', {
				name: 'Image caption position',
			} );
			const outside = within( captionPosition ).getByRole( 'radio', {
				name: 'Outside image',
			} );
			const overlay = within( captionPosition ).getByRole( 'radio', {
				name: 'Overlay',
			} );
			expect( outside ).toBeChecked();
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).not.toBeChecked();

			await userEvent.click( overlay );
			expect( overlay ).toBeChecked();

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Settings options' } )
			);
			await userEvent.click(
				await screen.findByRole( 'menuitem', { name: 'Reset all' } )
			);
			expect( outside ).toBeChecked();
		} );

		test( 'offers the aspect ratio for a viewport state in a non-Flex layout', async () => {
			await setup(
				[
					createGallery( { layout: { type: 'grid' } } ),
					createBlock( VIEWPORT_STATE_INITIALIZER ),
				],
				ASPECT_RATIO_SETTINGS
			);
			await selectBlock( 'Block: Gallery Grid' );

			// Grid's aspect ratio can be set independently at each viewport.
			expect(
				await screen.findByRole( 'combobox', { name: 'Aspect ratio' } )
			).toBeInTheDocument();
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).not.toBeChecked();
		} );

		test( 'toggles Grid cropping and resets it to off', async () => {
			await setup( createGallery( { layout: { type: 'grid' } } ) );
			await selectBlock( 'Block: Gallery Grid' );

			const crop = await screen.findByLabelText( 'Crop images to fit' );
			expect( crop ).not.toBeChecked();
			await userEvent.click( crop );
			expect( crop ).toBeChecked();
			expect(
				screen.getByRole( 'document', { name: 'Block: Gallery Grid' } )
			).toHaveClass( 'is-cropped' );

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Settings options' } )
			);
			await userEvent.click(
				await screen.findByRole( 'menuitem', { name: 'Reset all' } )
			);
			expect( crop ).not.toBeChecked();
			expect(
				screen.getByRole( 'document', { name: 'Block: Gallery Grid' } )
			).not.toHaveClass( 'is-cropped' );
		} );

		test( 'sets a mobile crop override on a Grid Gallery and restores the desktop setting on reset', async () => {
			await setup( [
				createGallery( {
					layout: { type: 'grid' },
					gridImageCrop: true,
				} ),
				createBlock( VIEWPORT_STATE_INITIALIZER ),
			] );
			await selectBlock( 'Block: Gallery Grid' );

			const crop = await screen.findByLabelText( 'Crop images to fit' );
			expect( crop ).toBeChecked();
			await userEvent.click( crop );
			expect( crop ).not.toBeChecked();
			// The viewport override does not change the desktop crop class.
			expect(
				screen.getByRole( 'document', { name: 'Block: Gallery Grid' } )
			).toHaveClass( 'is-cropped' );

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Settings options' } )
			);
			await userEvent.click(
				await screen.findByRole( 'menuitem', { name: 'Reset all' } )
			);
			expect( crop ).toBeChecked();
		} );

		test( 'stores a viewport aspect ratio on the Gallery instead of the images', async () => {
			await setup(
				[ createGallery(), createBlock( VIEWPORT_STATE_INITIALIZER ) ],
				ASPECT_RATIO_SETTINGS
			);
			await selectBlock( 'Block: Gallery' );

			await userEvent.click(
				await screen.findByRole( 'combobox', { name: 'Aspect ratio' } )
			);
			expect(
				await screen.findByRole( 'option', { name: 'Avatar' } )
			).toBeInTheDocument();
			await userEvent.click(
				await screen.findByRole( 'option', { name: 'Wide - 16:9' } )
			);

			// The ratio is rendered from the Gallery's own responsive CSS for
			// the viewport, so the images keep their base inline style.
			screen.getAllByRole( 'img' ).forEach( ( image ) => {
				// eslint-disable-next-line jest-dom/prefer-to-have-style -- toHaveStyle() is disallowed in jsdom tests.
				expect( image.style.aspectRatio ).not.toBe( '16/9' );
			} );
			// The generated stylesheet has no accessible query to find it by.
			// eslint-disable-next-line testing-library/no-node-access
			const styleElements = document.querySelectorAll( 'style' );
			expect(
				Array.from( styleElements ).some( ( element ) =>
					element.textContent.includes(
						'aspect-ratio:16/9 !important'
					)
				)
			).toBe( true );
		} );

		test( 'preserves layout settings when switching Gallery variations', async () => {
			await setup(
				createGallery( {
					columns: 2,
					imageCrop: false,
					layout: {
						type: 'grid',
						columnCount: 4,
						minimumColumnWidth: '10rem',
					},
				} )
			);
			await selectBlock( 'Block: Gallery Grid' );

			const gridCrop = screen.getByLabelText( 'Crop images to fit' );
			expect( gridCrop ).not.toBeChecked();
			await userEvent.click( gridCrop );
			expect( gridCrop ).toBeChecked();
			expect(
				screen.queryByRole( 'slider', { name: 'Columns' } )
			).not.toBeInTheDocument();
			expect(
				screen.getByRole( 'radio', { name: 'Gallery Grid' } )
			).toBeChecked();

			await userEvent.click(
				await screen.findByRole( 'radio', {
					name: 'Transform to Gallery',
				} )
			);

			// Switching layouts restores each layout's own settings.
			expect(
				screen.getByRole( 'slider', { name: 'Columns' } )
			).toHaveValue( '2' );
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).not.toBeChecked();

			await userEvent.click(
				screen.getByRole( 'radio', {
					name: 'Transform to Gallery Grid',
				} )
			);
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).toBeChecked();
			await userEvent.click(
				screen.getByRole( 'tab', { name: 'Styles' } )
			);

			expect(
				await screen.findByRole( 'spinbutton', { name: 'Columns' } )
			).toHaveDisplayValue( '4' );
			expect(
				await screen.findByRole( 'spinbutton', {
					name: 'Minimum column width',
				} )
			).toHaveDisplayValue( '10' );
		} );
	} );

	describe( 'Multi-selection', () => {
		test( 'only shows the settings that apply to every selected static gallery', async () => {
			await setup(
				[
					createGallery( { linkTo: 'media' } ),
					createGallery( { linkTo: 'media' } ),
					createBlock( MULTI_SELECTION_INITIALIZER ),
				],
				ASPECT_RATIO_SETTINGS
			);
			await selectGalleries();

			expect(
				await screen.findByRole( 'slider', { name: 'Columns' } )
			).toBeInTheDocument();
			expect(
				screen.getByLabelText( 'Crop images to fit' )
			).toBeInTheDocument();

			expect(
				screen.queryByRole( 'button', { name: 'Link' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Add' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Use attached images' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'combobox', { name: 'Order by' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByLabelText( 'Open images in new tab' )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'combobox', { name: 'Aspect ratio' } )
			).not.toBeInTheDocument();
		} );

		test( 'does not show the default settings while editing a viewport state', async () => {
			await setup( [
				createGallery(),
				createGallery(),
				createBlock( VIEWPORT_STATE_INITIALIZER ),
				createBlock( MULTI_SELECTION_INITIALIZER ),
			] );
			await selectGalleries();

			expect(
				screen.queryByRole( 'slider', { name: 'Columns' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByLabelText( 'Crop images to fit' )
			).not.toBeInTheDocument();
		} );

		test( 'shows the layout settings for galleries with the same layout type', async () => {
			await setup( [
				createGallery( { layout: { type: 'grid' } } ),
				createGallery( { layout: { type: 'grid' } } ),
				createBlock( MULTI_SELECTION_INITIALIZER ),
			] );
			await selectGalleries();

			await userEvent.click(
				await screen.findByRole( 'tab', { name: 'Styles' } )
			);
			expect(
				await screen.findByRole( 'spinbutton', {
					name: 'Minimum column width',
				} )
			).toBeInTheDocument();
		} );

		test( 'hides the layout settings for galleries with different layout types', async () => {
			await setup( [
				createGallery( { layout: { type: 'grid' } } ),
				createGallery(),
				createBlock( MULTI_SELECTION_INITIALIZER ),
			] );
			await selectGalleries();

			// Layout is the only Styles panel in this test editor, so the tab
			// isn't shown without it.
			expect( await screen.findByText( '2 Blocks' ) ).toBeInTheDocument();
			expect(
				screen.queryByRole( 'tab', { name: 'Styles' } )
			).not.toBeInTheDocument();
		} );

		test( 'does not offer to detach selected dynamic galleries', async () => {
			await setup( [
				createBlock( 'core/gallery', {
					dynamicContent: { source: 'core/attached-media' },
				} ),
				createBlock( 'core/gallery', {
					dynamicContent: { source: 'core/attached-media' },
				} ),
				createBlock( MULTI_SELECTION_INITIALIZER ),
			] );
			await selectGalleries();

			expect(
				await screen.findByLabelText( 'Crop images to fit' )
			).toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Detach' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'button', { name: 'Detach Gallery' } )
			).not.toBeInTheDocument();
			expect(
				screen.queryByRole( 'combobox', { name: 'Order by' } )
			).not.toBeInTheDocument();
		} );
	} );
} );
