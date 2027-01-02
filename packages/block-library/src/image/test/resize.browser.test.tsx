import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { act, screen, waitFor, within } from '@testing-library/react';
import { render } from 'vitest-browser-react';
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

type ResizeCallback = (
	event: null,
	direction: string,
	elt: { offsetWidth: number },
	delta: { width: number; height: number }
) => void;

type ResizableBoxProps = {
	lockAspectRatio: number;
	onResize: ResizeCallback;
	onResizeStop: ResizeCallback;
};

const resize = vi.hoisted( () => ( {
	current: null as ResizableBoxProps | null,
} ) );

// Exercise the Image's resize callbacks with a real block. Pointer handling
// belongs to ResizableBox; the values it reports are CSS pixels.
vi.mock( import( '@wordpress/components' ), async ( importOriginal ) => {
	const components = await importOriginal();
	return {
		...components,
		ResizableBox: ( ( props: ResizableBoxProps ) => {
			resize.current = props;
			return null;
		} ) as unknown as typeof components.ResizableBox,
	};
} );

const imageUrl =
	'data:image/svg+xml,' +
	encodeURIComponent(
		'<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="black"/></svg>'
	);

const initialViewport = {
	width: window.innerWidth,
	height: window.innerHeight,
};

function getResizeCallbacks() {
	if ( ! resize.current ) {
		throw new Error( 'The selected Image has not rendered its resizer.' );
	}
	return resize.current;
}

const {
	ExperimentalBlockCanvas: BlockCanvas,
	ExperimentalBlockEditorProvider: BlockEditorProvider,
} = unlock( blockEditorPrivateApis );

let unmountEditor: ( () => void | Promise< void > ) | undefined;

async function setup( attributes: Record< string, unknown > ) {
	const block = createBlock( 'core/image', {
		url: imageUrl,
		alt: 'Mountain',
		...attributes,
	} );
	function TestEditor() {
		const [ blocks, setBlocks ] = useState( [ block ] );
		return (
			<BlockEditorProvider
				value={ blocks }
				onInput={ setBlocks }
				onChange={ setBlocks }
				useSubRegistry={ false }
			>
				<BlockCanvas height="600px" />
			</BlockEditorProvider>
		);
	}
	const { unmount } = await render( <TestEditor /> );
	unmountEditor = unmount;
	let image: HTMLImageElement | undefined;
	await waitFor( () => {
		const iframe =
			screen.getByTitle< HTMLIFrameElement >( 'Editor canvas' );
		if ( ! iframe.contentDocument?.body ) {
			throw new Error( 'The canvas has not loaded.' );
		}
		image = within(
			iframe.contentDocument.body
		).getByRole< HTMLImageElement >( 'img', { name: 'Mountain' } );
	} );
	await image!.decode();
	await act( async () => {
		dispatch( blockEditorStore ).selectBlock( block.clientId );
	} );
	await waitFor( () => expect( resize.current ).not.toBeNull() );
	return {
		image: image!,
		getAttributes: () =>
			select( blockEditorStore ).getBlockAttributes( block.clientId ),
	};
}

async function selectViewport( viewport: string ) {
	await act( async () => {
		unlock( dispatch( blockEditorStore ) ).setStyleStateViewport(
			viewport
		);
	} );
}

describe( 'Image resize', () => {
	beforeEach( async () => {
		resize.current = null;
		registerCoreBlocks();
		// The resize handle only shows on a large viewport.
		await page.viewport( 1280, 900 );
	} );

	afterEach( async () => {
		// The viewport is kept in the shared store, so reset it for the
		// next test, whatever order the tests run in.
		await selectViewport( 'default' );
		// The iframe must finish unmounting before unregistering its blocks.
		await act( async () => {
			await unmountEditor?.();
		} );
		unmountEditor = undefined;
		getBlockTypes().forEach( ( { name } ) => unregisterBlockType( name ) );
		select( richTextStore )
			.getFormatTypes()
			.forEach( ( { name } ) => unregisterFormatType( name ) );
		await page.viewport( initialViewport.width, initialViewport.height );
	} );

	test( 'resizes the width of the selected viewport', async () => {
		const { getAttributes } = await setup( { width: '200px' } );
		await selectViewport( '@tablet' );
		await act( async () => {
			getResizeCallbacks().onResizeStop(
				null,
				'right',
				{ offsetWidth: 120 },
				{ width: -80, height: -53 }
			);
		} );
		expect( getAttributes() ).toMatchObject( {
			width: '200px',
			style: {
				'@tablet': {
					dimensions: { width: '120px', height: 'auto' },
				},
			},
		} );
		expect( getAttributes()?.height ).toBeUndefined();
	} );

	test( 'resizes the default width when no viewport is selected', async () => {
		const { getAttributes } = await setup( { width: '200px' } );
		await act( async () => {
			getResizeCallbacks().onResizeStop(
				null,
				'right',
				{ offsetWidth: 120 },
				{ width: -80, height: -53 }
			);
		} );
		expect( getAttributes() ).toMatchObject( {
			width: '120px',
			height: 'auto',
		} );
		expect( getAttributes()?.style ).toBeUndefined();
	} );

	test( 'locks the resize to the aspect ratio of the selected viewport', async () => {
		await setup( {
			width: '200px',
			aspectRatio: '4/3',
			style: { '@mobile': { dimensions: { aspectRatio: '1' } } },
		} );
		expect( getResizeCallbacks().lockAspectRatio ).toBeCloseTo( 4 / 3 );
		await selectViewport( '@tablet' );
		await waitFor( () =>
			expect( getResizeCallbacks().lockAspectRatio ).toBeCloseTo( 4 / 3 )
		);
		await selectViewport( '@mobile' );
		await waitFor( () =>
			expect( getResizeCallbacks().lockAspectRatio ).toBe( 1 )
		);
	} );

	test( 'ignores the default aspect ratio when the selected viewport has a height', async () => {
		await setup( {
			width: '200px',
			aspectRatio: '1',
			style: {
				'@tablet': { dimensions: { width: '200px', height: '100px' } },
			},
		} );
		// The viewport styles only apply at the width of a tablet.
		screen.getByTitle( 'Editor canvas' ).style.width = '700px';
		await selectViewport( '@tablet' );
		await waitFor( () =>
			expect( getResizeCallbacks().lockAspectRatio ).toBeCloseTo( 2 )
		);
	} );

	test( 'measures the ratio when the selected viewport has an invalid aspect ratio', async () => {
		await setup( {
			width: '200px',
			aspectRatio: '1',
			style: { '@tablet': { dimensions: { aspectRatio: 1.5 } } },
		} );
		screen.getByTitle( 'Editor canvas' ).style.width = '700px';
		await selectViewport( '@tablet' );
		await waitFor( () =>
			expect( getResizeCallbacks().lockAspectRatio ).toBeCloseTo( 1.5, 2 )
		);
	} );

	test( 'previews the resize when the selected viewport already has a width', async () => {
		const { image } = await setup( {
			width: '200px',
			style: {
				'@tablet': { dimensions: { width: '180px', height: 'auto' } },
			},
		} );
		screen.getByTitle( 'Editor canvas' ).style.width = '700px';
		await selectViewport( '@tablet' );
		await waitFor( () => expect( image.offsetWidth ).toBe( 180 ) );
		await act( async () => {
			getResizeCallbacks().onResize(
				null,
				'right',
				{ offsetWidth: 120 },
				{ width: -60, height: -40 }
			);
		} );
		await waitFor( () => expect( image.offsetWidth ).toBe( 120 ) );
	} );
} );
