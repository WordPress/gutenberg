import {
	afterEach,
	beforeEach,
	describe,
	expect,
	onTestFinished,
	test,
	vi,
} from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
	cleanup as cleanupBrowser,
	render as renderBrowser,
} from 'vitest-browser-react';
import { screen, act, within, waitFor } from '@testing-library/react';
import {
	createBlock,
	getBlockTypes,
	parse,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { createElement, useState } from '@wordpress/element';
import { dispatch, select } from '@wordpress/data';
import {
	store as richTextStore,
	unregisterFormatType,
} from '@wordpress/rich-text';
import {
	BlockInspector,
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import type { MediaUploadOptions } from '@wordpress/block-editor';
import {
	initializeEditor,
	selectBlock,
} from '@wordpress/integration-tests/helpers/integration-test-editor';
import { store as noticesStore } from '@wordpress/notices';
import { registerCoreBlocks } from '@wordpress/block-library';
// Keep the matrix popover above the block toolbar, as in the editor.
import '../../../../block-editor/src/components/block-popover/style.scss';
import '../../../../components/src/popover/style.scss';
import { unlock } from '../../lock-unlock';
import { getMediaColor } from '../edit/color-utils';
import getMediaTypeFromUrl from '../edit/get-media-type-from-url';

vi.mock( import( '../edit/color-utils' ), { spy: true } );
vi.mock( import( '../edit/get-media-type-from-url' ), { spy: true } );

const {
	ExperimentalBlockCanvas: BlockCanvas,
	ExperimentalBlockEditorProvider: BlockEditorProvider,
	openMediaEditorModalKey,
} = unlock( blockEditorPrivateApis );
const defaultSettings = {
	__experimentalFeatures: {
		blocks: {
			'core/cover': {
				dimensions: {
					minHeight: true,
				},
			},
		},
		color: {
			defaultPalette: true,
			defaultGradients: true,
			palette: {
				default: [
					{ name: 'Black', slug: 'black', color: '#000000' },
					{ name: 'White', slug: 'white', color: '#ffffff' },
				],
			},
		},
	},
	colors: [ { name: 'Black', slug: 'black', color: '#000000' } ],
	disableCustomColors: false,
	disableCustomGradients: false,
};

const disabledColorSettings = {
	color: {
		defaultPalette: false,
		defaultGradients: false,
	},
	disableCustomColors: true,
	disableCustomGradients: true,
};

async function setup(
	attributes?: Record< string, unknown >,
	customSettings?: Record< string, unknown >,
	innerBlocks: Block[] = []
) {
	const testBlock = { name: 'core/cover', attributes, innerBlocks };
	const settings = customSettings || defaultSettings;
	return initializeEditor( testBlock, false, settings );
}

async function activateWithKeyboard( element: HTMLElement ) {
	act( () => element.focus() );
	expect( element ).toHaveFocus();
	await userEvent.keyboard( '{Enter}' );
}

async function createAndSelectBlock() {
	const view = await setup( { overlayColor: 'black' }, undefined, [
		createBlock( 'core/paragraph' ),
	] );
	const cover = screen.getByLabelText( 'Block: Cover' );
	await act( async () => cover.focus() );
	await waitFor( () => expect( cover ).toHaveClass( 'is-selected' ) );
	return view;
}

/**
 * Adds media to the Cover placeholder through its "Insert from URL" popover.
 *
 * @param url The media URL to insert.
 */
async function insertFromURL( url: string ) {
	await activateWithKeyboard(
		screen.getByRole( 'button', { name: 'Insert from URL' } )
	);
	const input = await screen.findByRole( 'textbox', { name: 'URL' } );
	// The field keeps its value while the block has no background.
	await userEvent.clear( input );
	await userEvent.type( input, url );
	await userEvent.click( screen.getByRole( 'button', { name: 'Apply' } ) );
}

async function openStylesTabIfAvailable() {
	const stylesTab = screen.queryByRole( 'tab', {
		name: 'Styles',
	} );

	if ( stylesTab ) {
		await userEvent.click( stylesTab );
	}
}

async function openSettingsTabIfAvailable() {
	const settingsTab = screen.queryByRole( 'tab', {
		name: 'Settings',
	} );

	if ( settingsTab ) {
		await userEvent.click( settingsTab );
	}
}

describe( 'Cover block', () => {
	beforeEach( () => registerCoreBlocks() );

	describe( 'Editor canvas', () => {
		test( 'shows placeholder if background image and color not set', async () => {
			await setup();

			expect(
				within( screen.getByLabelText( 'Block: Cover' ) ).getByRole(
					'button',
					{ name: 'Insert from URL' }
				)
			).toBeInTheDocument();
		} );

		describe( 'Insert from URL', () => {
			// Skip sampling the background colour, which would load the URL.
			beforeEach( () => {
				vi.mocked( getMediaColor ).mockResolvedValue( '#000000' );
			} );

			test( 'sets an image background from a URL inserted in the placeholder', async () => {
				await setup();

				await insertFromURL( 'https://example.com/photo.jpg' );

				const cover = screen.getByLabelText( 'Block: Cover' );
				await waitFor( () =>
					expect( cover ).toHaveAttribute(
						'data-url',
						'https://example.com/photo.jpg'
					)
				);
				expect(
					// eslint-disable-next-line testing-library/no-node-access
					cover.querySelector( '.wp-block-cover__image-background' )
				).toHaveAttribute( 'src', 'https://example.com/photo.jpg' );
			} );

			test( 'treats a URL without a protocol as HTTPS', async () => {
				await setup();

				await insertFromURL( '  example.com/photo.jpg ' );

				await waitFor( () =>
					expect(
						screen.getByLabelText( 'Block: Cover' )
					).toHaveAttribute(
						'data-url',
						'https://example.com/photo.jpg'
					)
				);
			} );

			test( 'keeps a background chosen while an earlier URL was being probed', async () => {
				let resolveProbe: (
					type: 'image' | 'video'
				) => void = () => {};
				vi.mocked( getMediaTypeFromUrl ).mockReturnValueOnce(
					new Promise( ( resolve ) => {
						resolveProbe = resolve;
					} )
				);
				await setup();

				// The first URL has no extension, so it waits on the probe.
				await insertFromURL( 'https://example.com/slow-media' );
				await insertFromURL( 'https://example.com/photo.jpg' );

				const cover = screen.getByLabelText( 'Block: Cover' );
				await waitFor( () =>
					expect( cover ).toHaveAttribute(
						'data-url',
						'https://example.com/photo.jpg'
					)
				);

				await act( async () => resolveProbe( 'video' ) );

				expect( cover ).toHaveAttribute(
					'data-url',
					'https://example.com/photo.jpg'
				);
				expect(
					// eslint-disable-next-line testing-library/no-node-access
					cover.querySelector( 'video' )
				).not.toBeInTheDocument();
			} );

			test( 'keeps a background chosen while an earlier image color was sampled', async () => {
				let resolveColor: ( color: string ) => void = () => {};
				vi.mocked( getMediaColor ).mockReturnValueOnce(
					new Promise( ( resolve ) => {
						resolveColor = resolve;
					} )
				);
				await setup();

				// The image waits on its color, the video doesn't need one.
				await insertFromURL( 'https://example.com/photo.jpg' );
				await insertFromURL( 'https://example.com/clip.mp4' );

				const cover = screen.getByLabelText( 'Block: Cover' );
				await waitFor( () =>
					expect( cover ).toHaveAttribute(
						'data-url',
						'https://example.com/clip.mp4'
					)
				);

				await act( async () => resolveColor( '#ffffff' ) );

				expect( cover ).toHaveAttribute(
					'data-url',
					'https://example.com/clip.mp4'
				);
			} );

			test( 'samples the color of an image upload preview', async () => {
				await setup( undefined, {
					...defaultSettings,
					// Leave the upload pending, so only the preview is shown.
					mediaUpload: vi.fn(),
				} );

				const fileInput = screen
					.getByLabelText( 'Block: Cover' )
					// eslint-disable-next-line testing-library/no-node-access
					.querySelector< HTMLInputElement >( 'input[type="file"]' )!;
				await userEvent.upload(
					fileInput,
					new File( [ 'image' ], 'photo.png', { type: 'image/png' } )
				);

				await waitFor( () =>
					expect( getMediaColor ).toHaveBeenCalledWith(
						expect.stringMatching( /^blob:/ )
					)
				);
			} );

			test( 'sets a video background from a URL inserted in the placeholder', async () => {
				await setup();

				await insertFromURL( 'https://example.com/clip.mp4' );

				const cover = screen.getByLabelText( 'Block: Cover' );
				await waitFor( () =>
					expect( cover ).toHaveAttribute(
						'data-url',
						'https://example.com/clip.mp4'
					)
				);
				expect(
					// eslint-disable-next-line testing-library/no-node-access
					cover.querySelector( '.wp-block-cover__video-background' )
				).toHaveAttribute( 'src', 'https://example.com/clip.mp4' );
			} );

			test( 'embeds a video from a provider link inserted in the placeholder', async () => {
				await setup();

				await insertFromURL(
					'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
				);

				const cover = screen.getByLabelText( 'Block: Cover' );
				await waitFor( () =>
					expect( cover ).toHaveAttribute(
						'data-url',
						'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
					)
				);
				// The link is embedded, not loaded as a video file.
				expect(
					// eslint-disable-next-line testing-library/no-node-access
					cover.querySelector( 'video' )
				).not.toBeInTheDocument();
			} );

			test( 'does not embed a video from a provider that is not allowed', async () => {
				await setup( { allowedVideoProviders: [ 'vimeo' ] } );

				await insertFromURL(
					'https://www.youtube.com/watch?v=dQw4w9WgXcQ'
				);

				await waitFor( () =>
					expect(
						select( noticesStore )
							.getNotices()
							.map( ( notice ) => notice.content )
					).toContain(
						'Videos from this provider can’t be used as a background for this block. Try a link to a video file instead.'
					)
				);
				expect(
					screen.getByLabelText( 'Block: Cover' )
				).not.toHaveAttribute( 'data-url' );
			} );
		} );

		test( 'can set overlay color using color picker on block placeholder', async () => {
			await setup();
			const colorPicker = screen.getByRole( 'button', {
				name: 'Black',
			} );
			await activateWithKeyboard( colorPicker );
			const color = colorPicker.style.backgroundColor;
			await waitFor( () =>
				expect(
					screen.getByLabelText( 'Block: Cover' )
				).not.toHaveClass( 'is-placeholder' )
			);

			const coverBlock = screen.getByLabelText( 'Block: Cover' );
			// eslint-disable-next-line testing-library/no-node-access
			const overlay = coverBlock.querySelector(
				'.wp-block-cover__background'
			);
			await waitFor( () =>
				expect(
					window.getComputedStyle( overlay! ).backgroundColor
				).toBe( color )
			);
		} );

		test( 'can have the title edited', async () => {
			await setup();

			const colorButton = screen.getByRole( 'button', { name: 'Black' } );
			await activateWithKeyboard( colorButton );
			await waitFor( () =>
				expect(
					screen.getByLabelText( 'Block: Cover' )
				).not.toHaveClass( 'is-placeholder' )
			);

			const title = screen.getByLabelText( 'Empty block;', {
				exact: false,
			} );
			act( () => title.focus() );
			expect( title ).toHaveFocus();
			await userEvent.keyboard( 'abc' );
			expect( title ).toHaveTextContent( 'abc' );
		} );
	} );

	describe( 'Block toolbar', () => {
		test( 'full height toggle sets minHeight style attribute to 100vh when clicked', async () => {
			await createAndSelectBlock();

			const cover = screen.getByLabelText( 'Block: Cover' );
			expect( window.getComputedStyle( cover ).minHeight ).not.toBe(
				`${ window.innerHeight }px`
			);

			await userEvent.click( screen.getByLabelText( 'Full height' ) );

			await waitFor( () =>
				expect(
					window.getComputedStyle(
						screen.getByLabelText( 'Block: Cover' )
					).minHeight
				).toBe( `${ window.innerHeight }px` )
			);
		} );

		test( 'full height toggle and resize handle are hidden when the theme opts out of minimum height', async () => {
			const settings = {
				...defaultSettings,
				__experimentalFeatures: {
					...defaultSettings.__experimentalFeatures,
					blocks: {
						'core/cover': {
							dimensions: {
								minHeight: false,
							},
						},
					},
				},
			};
			await setup( { overlayColor: 'black' }, settings, [
				createBlock( 'core/paragraph' ),
			] );
			const cover = screen.getByLabelText( 'Block: Cover' );
			await act( async () => cover.focus() );
			await waitFor( () => expect( cover ).toHaveClass( 'is-selected' ) );

			expect(
				screen.queryByLabelText( 'Full height' )
			).not.toBeInTheDocument();
			expect(
				// eslint-disable-next-line testing-library/no-node-access
				document.querySelector(
					'.block-library-cover__resize-container'
				)
			).not.toBeInTheDocument();
		} );

		test( 'content position button sets content position', async () => {
			await createAndSelectBlock();
			const cover = screen.getByLabelText( 'Block: Cover' );

			expect( cover ).not.toHaveClass( 'has-custom-content-position' );

			await userEvent.click(
				screen.getByLabelText( 'Change content position' )
			);
			expect( cover ).not.toHaveClass( 'has-custom-content-position' );

			await userEvent.click(
				within( screen.getByRole( 'grid' ) ).getByRole( 'gridcell', {
					name: 'Top Left',
				} )
			);

			await waitFor( () =>
				expect( cover ).toHaveClass( 'has-custom-content-position' )
			);

			expect( cover ).toHaveClass( 'is-position-top-left' );
		} );

		test( 'replaces the background media with a URL from the replace flow', async () => {
			vi.mocked( getMediaColor ).mockResolvedValue( '#000000' );
			await setup( {
				url: 'http://localhost/my-image.jpg',
				backgroundType: 'image',
			} );

			await selectBlock( 'Block: Cover' );

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Replace' } )
			);
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Edit link' } )
			);

			const urlInput = screen.getByRole( 'combobox', {
				name: 'Paste or type URL',
			} );
			await userEvent.clear( urlInput );
			await userEvent.type( urlInput, 'https://example.com/photo.png' );
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Apply' } )
			);

			await waitFor( () =>
				expect(
					screen.getByLabelText( 'Block: Cover' )
				).toHaveAttribute( 'data-url', 'https://example.com/photo.png' )
			);
		} );

		test( 'clears media when clear media button clicked', async () => {
			await setup( {
				url: 'http://localhost/my-image.jpg',
			} );

			await selectBlock( 'Block: Cover' );
			expect(
				within( screen.getByLabelText( 'Block: Cover' ) ).getByRole(
					'presentation'
				)
			).toBeInTheDocument();

			await userEvent.click(
				screen.getByRole( 'button', { name: 'Replace' } )
			);
			await activateWithKeyboard(
				screen.getByRole( 'menuitem', { name: 'Reset' } )
			);

			expect(
				within( screen.getByLabelText( 'Block: Cover' ) ).queryByRole(
					'presentation'
				)
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'media editor Undo', () => {
		const originalUrl =
			'data:image/svg+xml,' +
			encodeURIComponent(
				'<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="black"/></svg>'
			);
		const updatedImage = { id: 11, url: `${ originalUrl }#edited` };

		beforeEach( () => {
			vi.mocked( getMediaColor ).mockResolvedValue( '#ffffff' );
		} );

		afterEach( async () => {
			await cleanupBrowser();
			getBlockTypes().forEach( ( { name } ) =>
				unregisterBlockType( name )
			);
			select( richTextStore )
				.getFormatTypes()
				.forEach( ( { name } ) => unregisterFormatType( name ) );
		} );

		async function openMediaEditor( initialAttributes = {} ) {
			const openModal = vi.fn();
			const block = createBlock( 'core/cover', {
				id: 10,
				url: originalUrl,
				backgroundType: 'image',
				sizeSlug: 'medium',
				overlayColor: 'black',
				isDark: true,
				isUserOverlayColor: false,
				...initialAttributes,
			} );
			function TestEditor() {
				const [ blocks, setBlocks ] = useState( [ block ] );
				return createElement(
					BlockEditorProvider,
					{
						value: blocks,
						onInput: setBlocks,
						onChange: setBlocks,
						useSubRegistry: false,
						settings: {
							...defaultSettings,
							[ openMediaEditorModalKey ]: openModal,
						},
					},
					createElement( BlockInspector ),
					createElement( BlockCanvas, {
						height: '100%',
						shouldIframe: false,
					} )
				);
			}
			await renderBrowser( createElement( TestEditor ) );
			await userEvent.click( screen.getByLabelText( 'Block: Cover' ) );
			await userEvent.click(
				screen.getByRole( 'button', { name: 'Edit image' } )
			);
			const { clientId } = select( blockEditorStore ).getBlocks()[ 0 ];
			return {
				...openModal.mock.calls[ 0 ][ 0 ],
				getAttributes: () =>
					select( blockEditorStore ).getBlockAttributes( clientId ),
				editAttributes: ( attributes: Record< string, unknown > ) =>
					dispatch( blockEditorStore ).updateBlockAttributes(
						clientId,
						attributes
					),
			};
		}

		test( 'restores only the previous image without reverting Cover settings', async () => {
			const { onUpdate, onUndo, getAttributes, editAttributes } =
				await openMediaEditor();
			await act( () => onUpdate( updatedImage ) );
			expect( getAttributes() ).toMatchObject( {
				id: 11,
				sizeSlug: 'full',
				overlayColor: 'white',
				isDark: false,
			} );
			await act( () =>
				editAttributes( { dimRatio: 75, sizeSlug: 'large' } )
			);
			const beforeUndo = getAttributes();

			act( () => onUndo() );

			expect( getAttributes() ).toEqual( {
				...beforeUndo,
				id: 10,
				url: originalUrl,
			} );
		} );

		test( 'preserves an overlay chosen after saving when undoing the media update', async () => {
			const { onUpdate, onUndo, getAttributes, editAttributes } =
				await openMediaEditor();
			await act( () => onUpdate( updatedImage ) );
			await act( () =>
				editAttributes( {
					overlayColor: undefined,
					customOverlayColor: '#000000',
					isUserOverlayColor: true,
					dimRatio: 90,
					isDark: true,
				} )
			);

			const beforeUndo = getAttributes();
			act( () => onUndo() );

			expect( getAttributes() ).toEqual( {
				...beforeUndo,
				id: 10,
				url: originalUrl,
			} );
		} );

		test( 'does not reapply a media update when Undo runs before its color loads', async () => {
			const { onUpdate, onUndo, getAttributes } = await openMediaEditor();
			const previous = getAttributes();
			let resolveColor: ( color: string ) => void;
			vi.mocked( getMediaColor ).mockReturnValueOnce(
				new Promise( ( resolve ) => {
					resolveColor = resolve;
				} )
			);
			let updatePromise: Promise< void >;
			act( () => {
				updatePromise = onUpdate( updatedImage );
			} );

			act( () => onUndo() );
			await act( async () => {
				resolveColor( '#ffffff' );
				await updatePromise;
			} );

			expect( getAttributes() ).toEqual( previous );
			expect(
				screen.getByRole( 'button', { name: 'Edit image' } )
			).toBeEnabled();
		} );
	} );

	describe( 'Inspector controls', () => {
		describe( 'Media settings', () => {
			test( 'does not display media settings panel if url is not set', async () => {
				await setup();
				expect(
					screen.queryByRole( 'heading', {
						name: 'Settings',
					} )
				).not.toBeInTheDocument();
			} );
			test( 'does not display settings panel in the settings tab when the block has no media', async () => {
				await createAndSelectBlock();

				await openSettingsTabIfAvailable();
				expect(
					screen.queryByRole( 'heading', {
						name: 'Settings',
					} )
				).not.toBeInTheDocument();
				expect(
					screen.getByRole( 'button', {
						name: 'Advanced',
					} )
				).toBeInTheDocument();
			} );
			test( 'offers to embed a video from the media control', async () => {
				await createAndSelectBlock();

				await activateWithKeyboard(
					within(
						screen.getByRole( 'tabpanel', { name: 'Content' } )
					).getByRole( 'button', { name: 'Add media' } )
				);
				await activateWithKeyboard(
					await screen.findByRole( 'menuitem', {
						name: 'Embed video from URL',
					} )
				);

				expect(
					await screen.findByRole( 'textbox', { name: 'Video URL' } )
				).toBeInTheDocument();
			} );
			test( 'sets the background from a URL entered in the media control', async () => {
				vi.mocked( getMediaColor ).mockResolvedValue( '#000000' );
				await createAndSelectBlock();

				await activateWithKeyboard(
					within(
						screen.getByRole( 'tabpanel', { name: 'Content' } )
					).getByRole( 'button', { name: 'Add media' } )
				);
				await userEvent.type(
					await screen.findByRole( 'combobox', {
						name: 'Paste or type URL',
					} ),
					'https://example.com/photo.jpg'
				);
				await userEvent.click(
					screen.getByRole( 'button', { name: 'Apply' } )
				);

				await waitFor( () =>
					expect(
						screen.getByLabelText( 'Block: Cover' )
					).toHaveAttribute(
						'data-url',
						'https://example.com/photo.jpg'
					)
				);
			} );
			test( 'displays media settings panel if url is set', async () => {
				await setup( {
					url: 'http://localhost/my-image.jpg',
				} );

				await selectBlock( 'Block: Cover' );
				await openSettingsTabIfAvailable();
				expect(
					await screen.findByRole( 'heading', { name: 'Settings' } )
				).toBeInTheDocument();
			} );
		} );

		test( 'sets hasParallax attribute to true if fixed background toggled', async () => {
			await setup( {
				url: 'http://localhost/my-image.jpg',
			} );
			expect( screen.getByLabelText( 'Block: Cover' ) ).not.toHaveClass(
				'has-parallax'
			);
			await selectBlock( 'Block: Cover' );
			await openSettingsTabIfAvailable();
			await userEvent.click(
				await screen.findByLabelText( 'Fixed background' )
			);
			expect( screen.getByLabelText( 'Block: Cover' ) ).toHaveClass(
				'has-parallax'
			);
		} );

		test( 'sets isRepeated attribute to true if repeated background toggled', async () => {
			await setup( {
				url: 'http://localhost/my-image.jpg',
			} );
			expect( screen.getByLabelText( 'Block: Cover' ) ).not.toHaveClass(
				'is-repeated'
			);
			await selectBlock( 'Block: Cover' );
			await openSettingsTabIfAvailable();
			await userEvent.click(
				await screen.findByLabelText( 'Repeated background' )
			);
			expect( screen.getByLabelText( 'Block: Cover' ) ).toHaveClass(
				'is-repeated'
			);
		} );

		test( 'sets left focalPoint attribute when focal point values changed', async () => {
			await setup( {
				url: 'http://localhost/my-image.jpg',
			} );

			await selectBlock( 'Block: Cover' );
			await openSettingsTabIfAvailable();
			await userEvent.clear( await screen.findByLabelText( 'Left' ) );
			await userEvent.type( screen.getByLabelText( 'Left' ), '100' );

			const image = within(
				screen.getByLabelText( 'Block: Cover' )
			).getByRole( 'presentation' );
			expect( window.getComputedStyle( image ).objectPosition ).toBe(
				'100% 50%'
			);
		} );

		test( 'sets alt attribute if text entered in alt text box', async () => {
			await setup( {
				url: 'http://localhost/my-image.jpg',
			} );

			await selectBlock( 'Block: Cover' );
			await openSettingsTabIfAvailable();
			await userEvent.type(
				await screen.findByLabelText( 'Alternative text' ),
				'Me'
			);
			expect( screen.getByAltText( 'Me' ) ).toBeInTheDocument();
		} );

		describe( 'Color panel', () => {
			test( 'applies selected opacity to block when number control value changed', async () => {
				const { container } = await createAndSelectBlock();

				// eslint-disable-next-line testing-library/no-node-access
				const overlay = container.getElementsByClassName(
					'wp-block-cover__background'
				);

				expect( overlay[ 0 ] ).toHaveClass( 'has-background-dim-100' );

				await openStylesTabIfAvailable();
				await userEvent.fill(
					screen.getByRole( 'spinbutton', {
						name: 'Overlay opacity',
					} ),
					'40'
				);

				expect( overlay[ 0 ] ).toHaveClass( 'has-background-dim-40' );
			} );

			test( 'applies selected opacity to block when slider moved', async () => {
				const { container } = await createAndSelectBlock();

				// eslint-disable-next-line testing-library/no-node-access
				const overlay = container.getElementsByClassName(
					'wp-block-cover__background'
				);

				expect( overlay[ 0 ] ).toHaveClass( 'has-background-dim-100' );

				await openStylesTabIfAvailable();

				await userEvent.fill(
					screen.getByRole( 'slider', {
						name: 'Overlay opacity',
					} ),
					'30'
				);

				expect( overlay[ 0 ] ).toHaveClass( 'has-background-dim-30' );
			} );

			describe( 'when colors are disabled', () => {
				test( 'does not render overlay control', async () => {
					await setup( undefined, disabledColorSettings );
					await selectBlock( 'Block: Cover' );
					await openStylesTabIfAvailable();

					const overlayControl = screen.queryByRole( 'button', {
						name: 'Overlay',
					} );

					expect( overlayControl ).not.toBeInTheDocument();
				} );
				test( 'does not render opacity control', async () => {
					await setup( undefined, disabledColorSettings );
					await selectBlock( 'Block: Cover' );
					await openStylesTabIfAvailable();

					const opacityControl = screen.queryByRole( 'slider', {
						name: 'Overlay opacity',
					} );

					expect( opacityControl ).not.toBeInTheDocument();
				} );
			} );
		} );

		describe( 'Dimensions panel', () => {
			test( 'sets minHeight attribute when number control value changed', async () => {
				await createAndSelectBlock();
				await openStylesTabIfAvailable();
				const input = screen.getByRole( 'spinbutton', {
					name: 'Minimum height',
				} );
				await userEvent.clear( input );
				await userEvent.type( input, '300' );

				expect(
					window.getComputedStyle(
						screen.getByLabelText( 'Block: Cover' )
					).minHeight
				).toBe( '300px' );
			} );
		} );
	} );

	describe( 'isDark settings', () => {
		// Each local WebM contains only solid 32×32 frames, with no audio.
		test.each( [
			{
				scenario: 'a black video',
				url: new URL( './fixtures/black.webm', import.meta.url ).href,
				contrastClass: 'is-dark-theme',
			},
			{
				scenario: 'a white video',
				url: new URL( './fixtures/white.webm', import.meta.url ).href,
				contrastClass: 'is-light',
			},
			{
				scenario: 'a white video with an empty first sample',
				url: new URL( './fixtures/white.webm', import.meta.url ).href,
				contrastClass: 'is-light',
				emptyFirstFrame: true,
			},
		] )(
			'uses contrasting text when selecting $scenario',
			async ( { url, contrastClass, emptyFirstFrame } ) => {
				onTestFinished( async () => {
					await cleanupBrowser();
					getBlockTypes().forEach( ( { name } ) =>
						unregisterBlockType( name )
					);
					select( richTextStore )
						.getFormatTypes()
						.forEach( ( { name } ) =>
							unregisterFormatType( name )
						);
				} );
				const response = await fetch( url );
				expect( response.ok ).toBe( true );
				const file = new File(
					[ await response.blob() ],
					'background.webm',
					{ type: 'video/webm' }
				);
				const settings = {
					...defaultSettings,
					mediaUpload( { onFileChange }: MediaUploadOptions ) {
						onFileChange?.( [ { id: 1, type: 'video', url } ] );
					},
				};
				const block = createBlock( 'core/cover' );
				function TestEditor() {
					const [ blocks, setBlocks ] = useState( [ block ] );
					return createElement(
						BlockEditorProvider,
						{
							value: blocks,
							onInput: setBlocks,
							onChange: setBlocks,
							useSubRegistry: false,
							settings,
						},
						createElement( BlockCanvas, {
							height: '100%',
							shouldIframe: false,
						} )
					);
				}
				await renderBrowser( createElement( TestEditor ) );

				if ( emptyFirstFrame ) {
					// Simulate loadeddata before the first frame can be drawn.
					vi.spyOn(
						CanvasRenderingContext2D.prototype,
						'drawImage'
					).mockImplementationOnce( () => undefined );
					// Make the fallback different from the decoded frame.
					vi.mocked( getMediaColor ).mockResolvedValue( '#000000' );
				}

				const cover = page.getByLabelText( 'Block: Cover' );
				await cover
					.getByTestId( 'form-file-upload-input' )
					.upload( file );

				await expect
					.poll( () => {
						// The muted background video has no UI controls or label.
						// eslint-disable-next-line testing-library/no-node-access
						const video = cover.element().querySelector( 'video' );
						return (
							video?.currentSrc === url &&
							video.videoWidth === 32 &&
							video.readyState >=
								HTMLMediaElement.HAVE_CURRENT_DATA
						);
					} )
					.toBe( true );
				await expect.element( cover ).toHaveClass( contrastClass );
				const savedMarkup = serialize(
					select( blockEditorStore ).getBlocks()
				);
				const [ savedCover ] = parse( savedMarkup );
				expect( savedCover ).toMatchObject( {
					name: 'core/cover',
					isValid: true,
					attributes: {
						backgroundType: 'video',
						isDark: contrastClass === 'is-dark-theme',
						url,
					},
				} );
			}
		);

		test( 'should toggle is-light class if background changed from light to dark', async () => {
			await setup();
			const colorPicker = screen.getByRole( 'button', {
				name: 'White',
			} );
			await activateWithKeyboard( colorPicker );

			await waitFor( () =>
				expect( screen.getByLabelText( 'Block: Cover' ) ).toHaveClass(
					'is-light'
				)
			);
			const coverBlock = screen.getByLabelText( 'Block: Cover' );

			await selectBlock( 'Block: Cover' );
			await openStylesTabIfAvailable();
			await userEvent.click( screen.getByText( 'Overlay' ) );
			const popupColorPicker = screen.getByRole( 'option', {
				name: 'Black',
			} );
			await userEvent.click( popupColorPicker );
			expect( coverBlock ).not.toHaveClass( 'is-light' );
		} );
		test( 'should remove is-light class if overlay color is removed', async () => {
			await setup();
			const colorPicker = screen.getByRole( 'button', {
				name: 'White',
			} );
			await activateWithKeyboard( colorPicker );
			await waitFor( () =>
				expect( screen.getByLabelText( 'Block: Cover' ) ).toHaveClass(
					'is-light'
				)
			);
			const coverBlock = screen.getByLabelText( 'Block: Cover' );
			await selectBlock( 'Block: Cover' );
			await openStylesTabIfAvailable();
			await userEvent.click( screen.getByText( 'Overlay' ) );
			// The default color is black, so clicking the black color button will remove the background color,
			// which should remove the isDark setting and assign the is-light class.
			const popupColorPicker = screen.getByRole( 'option', {
				name: 'White',
			} );
			await userEvent.click( popupColorPicker );
			expect( coverBlock ).not.toHaveClass( 'is-light' );
		} );
	} );

	describe( 'isDark with a featured image', () => {
		afterEach( () => {
			vi.mocked( getMediaColor ).mockReset();
		} );

		test( 'leaves the isDark class alone on a preview canvas', async () => {
			vi.mocked( getMediaColor ).mockResolvedValue( '#000000' );

			await setup(
				{
					useFeaturedImage: true,
					dimRatio: 50,
					isDark: false,
				},
				{ ...defaultSettings, isPreviewMode: true }
			);

			expect( getMediaColor ).not.toHaveBeenCalled();
			expect( screen.getByLabelText( 'Block: Cover' ) ).toHaveClass(
				'is-light'
			);
		} );
	} );
} );
