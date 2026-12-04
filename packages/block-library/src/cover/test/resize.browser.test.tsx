import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import { useState } from '@wordpress/element';
import {
	createBlock,
	getBlockTypes,
	unregisterBlockType,
} from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import {
	privateApis as blockEditorPrivateApis,
	store as blockEditorStore,
} from '@wordpress/block-editor';
import {
	store as richTextStore,
	unregisterFormatType,
} from '@wordpress/rich-text';
import { registerCoreBlocks } from '@wordpress/block-library';
import { unlock } from '../../lock-unlock';

type ResizeCallbacks = {
	onResizeStart: ( height: number ) => void;
	onResize: ( height: number ) => void;
	onResizeStop: ( height: number ) => void;
	size: { height: number | string; width: number | string };
};

const resize = vi.hoisted( () => ( {
	current: null as ResizeCallbacks | null,
} ) );
let unmountEditor: ( () => void | Promise< void > ) | undefined;

function getResizeCallbacks() {
	if ( ! resize.current ) {
		throw new Error( 'The selected Cover has not rendered its resizer.' );
	}
	return resize.current;
}

// Exercise Cover's resize callbacks with a real block and iframe. Pointer
// handling belongs to ResizableBox; the values it reports are CSS pixels.
vi.mock( import( '../edit/resizable-cover-popover' ), () => ( {
	default: ( props ) => {
		resize.current = props;
		return <></>;
	},
} ) );

const {
	ExperimentalBlockCanvas: BlockCanvas,
	ExperimentalBlockEditorProvider: BlockEditorProvider,
} = unlock( blockEditorPrivateApis );

async function setup(
	minHeightUnit: string | undefined,
	minHeight = 10,
	innerBlocks: ReturnType< typeof createBlock >[] = []
) {
	const block = createBlock(
		'core/cover',
		{
			overlayColor: 'black',
			style: {
				dimensions: {
					minHeight: minHeightUnit
						? `${ minHeight }${ minHeightUnit }`
						: undefined,
					minWidth: '50px',
				},
			},
		},
		innerBlocks
	);
	function TestEditor() {
		const [ blocks, setBlocks ] = useState( [ block ] );
		return (
			<BlockEditorProvider
				value={ blocks }
				onInput={ setBlocks }
				onChange={ setBlocks }
				useSubRegistry={ false }
				settings={ {
					__experimentalFeatures: {
						blocks: {
							'core/cover': {
								dimensions: { minHeight: true },
							},
						},
					},
					colors: [
						{ name: 'Black', slug: 'black', color: '#000000' },
					],
				} }
			>
				<BlockCanvas height="600px" />
			</BlockEditorProvider>
		);
	}
	const { unmount } = await render( <TestEditor /> );
	unmountEditor = unmount;
	let cover: HTMLElement | undefined;
	await waitFor( () => {
		// The canvas is in a different document from the resize popover.
		const iframe =
			screen.getByTitle< HTMLIFrameElement >( 'Editor canvas' );
		expect( iframe?.contentDocument?.body ).toBeTruthy();
		if ( ! iframe.contentDocument?.body ) {
			throw new Error( 'The canvas has not loaded.' );
		}
		cover = within( iframe.contentDocument.body ).getByLabelText(
			'Block: Cover'
		);
	} );
	if ( ! cover ) {
		throw new Error( 'The Cover has not rendered.' );
	}
	const view = cover.ownerDocument.defaultView;
	if ( ! view ) {
		throw new Error( 'The canvas window is unavailable.' );
	}
	cover.ownerDocument.documentElement.style.fontSize = '20px';
	cover.style.fontSize = '25px';
	// Content can make the rendered height larger than the minimum. It must
	// never become the conversion factor for that minimum's CSS unit.
	cover.style.height = '700px';
	await act( async () => {
		dispatch( blockEditorStore ).selectBlock( block.clientId );
	} );
	await waitFor( () => expect( resize.current ).not.toBeNull() );
	return {
		cover,
		view,
		getAttributes: () =>
			select( blockEditorStore ).getBlockAttributes( block.clientId ),
	};
}

describe( 'Cover resize units', () => {
	beforeEach( () => {
		resize.current = null;
		registerCoreBlocks();
	} );

	afterEach( async () => {
		// The viewport is kept in the shared store, so reset it for the
		// next test, whatever order the tests run in.
		await act( async () => {
			unlock( dispatch( blockEditorStore ) ).setStyleStateViewport(
				'default'
			);
		} );
		// The iframe must finish unmounting before unregistering its blocks.
		await act( async () => {
			await unmountEditor?.();
		} );
		unmountEditor = undefined;
		getBlockTypes().forEach( ( { name } ) => unregisterBlockType( name ) );
		select( richTextStore )
			.getFormatTypes()
			.forEach( ( { name } ) => unregisterFormatType( name ) );
	} );

	test.each( [ 'px', 'em', 'rem', 'vw', 'vh' ] as const )(
		'preserves %s while resizing in the canvas document',
		async ( unit ) => {
			const { cover, view, getAttributes } = await setup( unit );
			expect( view ).not.toBe( window );
			const pixelsPerUnit = {
				px: 1,
				em: 25,
				rem: 20,
				vw: view.innerWidth / 100,
				vh: view.innerHeight / 100,
			}[ unit ];
			const callbacks = getResizeCallbacks();
			await act( async () => {
				callbacks.onResizeStart( 300 );
				callbacks.onResize( 300 );
			} );
			expect( getAttributes() ).toMatchObject( {
				style: {
					dimensions: {
						minHeight: `${ Number(
							( 300 / pixelsPerUnit ).toFixed( 2 )
						) }${ unit }`,
						minWidth: '50px',
					},
				},
			} );
			expect( select( blockEditorStore ).isSelectionEnabled() ).toBe(
				false
			);
			await act( async () => {
				getResizeCallbacks().onResizeStop( 400 );
			} );
			expect( getAttributes() ).toMatchObject( {
				style: {
					dimensions: {
						minHeight: `${ Number(
							( 400 / pixelsPerUnit ).toFixed( 2 )
						) }${ unit }`,
						minWidth: '50px',
					},
				},
			} );
			expect(
				parseFloat( view.getComputedStyle( cover ).minHeight )
			).toBeCloseTo( 400, 1 );
			expect( select( blockEditorStore ).isSelectionEnabled() ).toBe(
				true
			);
		}
	);

	test( 'preserves a relative unit when the initial minimum is zero', async () => {
		const { getAttributes } = await setup( 'em', 0 );
		await act( async () => {
			getResizeCallbacks().onResizeStart( 300 );
			getResizeCallbacks().onResizeStop( 400 );
		} );
		expect( getAttributes() ).toMatchObject( {
			style: { dimensions: { minHeight: '16em' } },
		} );
	} );

	test( 'falls back to pixels when the font size cannot provide a nonzero em', async () => {
		const { cover, getAttributes } = await setup( 'em' );
		cover.style.fontSize = '0px';
		await act( async () => {
			getResizeCallbacks().onResizeStart( 300 );
			getResizeCallbacks().onResizeStop( 400 );
		} );
		expect( getAttributes() ).toMatchObject( {
			style: { dimensions: { minHeight: '400px' } },
		} );
	} );

	test.each( [ undefined, '%' ] )(
		'uses pixels for an unsupported unit (%s)',
		async ( unit ) => {
			const { getAttributes } = await setup( unit );
			await act( async () => {
				getResizeCallbacks().onResizeStart( 300 );
				getResizeCallbacks().onResizeStop( 400 );
			} );
			expect( getAttributes() ).toMatchObject( {
				style: { dimensions: { minHeight: '400px' } },
			} );
		}
	);
	test( 'resizes the minimum height of the selected viewport', async () => {
		const { getAttributes } = await setup( 'px', 300 );
		await act( async () => {
			unlock( dispatch( blockEditorStore ) ).setStyleStateViewport(
				'@mobile'
			);
		} );
		await waitFor( () =>
			expect( getResizeCallbacks().size ).toEqual( {
				height: 300,
				width: 'auto',
			} )
		);
		await act( async () => {
			getResizeCallbacks().onResizeStart( 300 );
			getResizeCallbacks().onResizeStop( 120 );
		} );
		expect( getAttributes()?.style ).toEqual( {
			dimensions: { minHeight: '300px', minWidth: '50px' },
			'@mobile': { dimensions: { minHeight: '120px' } },
		} );
		await waitFor( () =>
			expect( getResizeCallbacks().size ).toEqual( {
				height: 120,
				width: 'auto',
			} )
		);
	} );
	test( 'toggles full height for the selected viewport only', async () => {
		const { getAttributes } = await setup( 'px', 300, [
			createBlock( 'core/paragraph' ),
		] );
		await act( async () => {
			unlock( dispatch( blockEditorStore ) ).setStyleStateViewport(
				'@mobile'
			);
		} );
		const getToggle = () =>
			screen.getByRole( 'button', { name: 'Full height' } );
		// The default minimum height is inherited, so it can't be toggled off.
		await waitFor( () =>
			expect( getToggle() ).toHaveAttribute( 'aria-pressed', 'false' )
		);

		await userEvent.click( getToggle() );
		await waitFor( () =>
			expect( getAttributes()?.style ).toEqual( {
				dimensions: { minHeight: '300px', minWidth: '50px' },
				'@mobile': { dimensions: { minHeight: '100vh' } },
			} )
		);
		await waitFor( () =>
			expect( getToggle() ).toHaveAttribute( 'aria-pressed', 'true' )
		);

		await userEvent.click( getToggle() );
		await waitFor( () =>
			expect( getAttributes()?.style ).toEqual( {
				dimensions: { minHeight: '300px', minWidth: '50px' },
			} )
		);
	} );
} );
