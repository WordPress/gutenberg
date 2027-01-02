import { afterEach, beforeEach, describe, expect, test } from 'vitest';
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

const {
	ExperimentalBlockCanvas: BlockCanvas,
	ExperimentalBlockEditorProvider: BlockEditorProvider,
} = unlock( blockEditorPrivateApis );

const initialViewport = {
	width: window.innerWidth,
	height: window.innerHeight,
};

let unmountEditor: ( () => void | Promise< void > ) | undefined;

function getImageUrl( width: number, height: number ) {
	return (
		'data:image/svg+xml,' +
		encodeURIComponent(
			`<svg xmlns="http://www.w3.org/2000/svg" width="${ width }" height="${ height }"/>`
		)
	);
}

async function setup(
	naturalSize: { width: number; height: number },
	attributes: Record< string, unknown > = {}
) {
	const block = createBlock( 'core/image', {
		url: getImageUrl( naturalSize.width, naturalSize.height ),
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
		expect( image.offsetWidth ).toBeGreaterThan( 0 );
	} );
	await act( async () => {
		dispatch( blockEditorStore ).selectBlock( block.clientId );
	} );
	return {
		getHandle: () =>
			image!.ownerDocument.querySelector< HTMLElement >(
				'.components-resizable-box__handle-right'
			),
		getAttributes: () =>
			select( blockEditorStore ).getBlockAttributes( block.clientId ),
		resetSize: () =>
			act( async () => {
				dispatch( blockEditorStore ).updateBlockAttributes(
					block.clientId,
					{ width: undefined, height: undefined }
				);
			} ),
	};
}

async function dragHandle( handle: HTMLElement, deltaX: number ) {
	const view = handle.ownerDocument.defaultView!;
	const rect = handle.getBoundingClientRect();
	const start = {
		clientX: rect.x + rect.width / 2,
		clientY: rect.y + rect.height / 2,
		bubbles: true,
	};
	const end = { ...start, clientX: start.clientX + deltaX };
	await act( async () => {
		handle.dispatchEvent( new view.MouseEvent( 'mousedown', start ) );
	} );
	expect( select( blockEditorStore ).isSelectionEnabled() ).toBe( false );
	if ( deltaX ) {
		await act( async () => {
			view.dispatchEvent( new view.MouseEvent( 'mousemove', end ) );
		} );
	}
	await act( async () => {
		view.dispatchEvent( new view.MouseEvent( 'mouseup', end ) );
	} );
}

describe( 'Image resize handles', () => {
	beforeEach( async () => {
		registerCoreBlocks();
		// The handles only show on a large viewport.
		await page.viewport( 1280, 900 );
	} );

	afterEach( async () => {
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

	test( 'keeps the automatic size when a handle is clicked without dragging', async () => {
		const { getHandle, getAttributes } = await setup( {
			width: 240,
			height: 160,
		} );
		await waitFor( () => expect( getHandle() ).not.toBeNull() );
		const attributes = getAttributes();

		await dragHandle( getHandle()!, 0 );

		expect( getAttributes() ).toEqual( attributes );
		expect( select( blockEditorStore ).isSelectionEnabled() ).toBe( true );
	} );

	test( 'saves the new width when a handle is dragged', async () => {
		const { getHandle, getAttributes } = await setup( {
			width: 240,
			height: 160,
		} );
		await waitFor( () => expect( getHandle() ).not.toBeNull() );

		await dragHandle( getHandle()!, 60 );

		expect( getAttributes() ).toMatchObject( {
			width: '300px',
			height: 'auto',
		} );
		expect( select( blockEditorStore ).isSelectionEnabled() ).toBe( true );
	} );

	test( 'keeps a size reset after a drag when a handle is clicked', async () => {
		const { getHandle, getAttributes, resetSize } = await setup( {
			width: 240,
			height: 160,
		} );
		await waitFor( () => expect( getHandle() ).not.toBeNull() );
		await dragHandle( getHandle()!, 60 );
		expect( getAttributes()?.width ).toBe( '300px' );
		await resetSize();

		await dragHandle( getHandle()!, 0 );

		expect( getAttributes()?.width ).toBeUndefined();
	} );

	test( 'keeps a width smaller than the resize minimum when a handle is clicked', async () => {
		// The minimum height of 20px makes the minimum width 130px.
		const { getHandle, getAttributes } = await setup(
			{ width: 260, height: 40 },
			{ width: '80px' }
		);
		await waitFor( () => expect( getHandle() ).not.toBeNull() );

		await dragHandle( getHandle()!, 0 );

		expect( getAttributes()?.width ).toBe( '80px' );
	} );
} );
