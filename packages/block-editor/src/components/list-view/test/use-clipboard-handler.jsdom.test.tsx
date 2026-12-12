import { render, screen } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	createBlock,
	getBlockType,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import useListViewClipboardHandler from '../use-clipboard-handler';
import { store as blockEditorStore } from '../../../store';

function ListViewFixture( { clientId }: { clientId: string } ) {
	const ref = useListViewClipboardHandler( { selectBlock: vi.fn() } );
	return (
		<div ref={ ref }>
			<div role="row" data-block={ clientId }>
				<button type="button">List row</button>
			</div>
		</div>
	);
}

function createClipboardEvent( type: 'copy' | 'cut' | 'paste', html = '' ) {
	const event = new Event( type, {
		bubbles: true,
		cancelable: true,
	} );
	const setData = vi.fn();
	const getData = vi.fn( ( format: string ) =>
		format === 'text/html' ? html : ''
	);
	Object.defineProperty( event, 'clipboardData', {
		value: {
			setData,
			getData,
			types: html ? [ 'text/html' ] : [],
			items: [],
			files: [],
		},
	} );
	return { event, setData, getData };
}

describe( 'List view useClipboardHandler with locked and single-use blocks', () => {
	beforeAll( () => {
		registerBlockType( 'test/regular', {
			apiVersion: 3,
			title: 'Regular',
			supports: {
				splitting: true,
			},
			attributes: {
				content: { type: 'string' },
			},
			save: ( { attributes } ) => <p>{ attributes.content as string }</p>,
		} );
		registerBlockType( 'test/single-use', {
			apiVersion: 3,
			title: 'Single Use',
			supports: {
				multiple: false,
			},
			attributes: {
				lock: { type: 'object' },
			},
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/regular' );
		unregisterBlockType( 'test/single-use' );
	} );

	function createEditorRegistry(
		blocks: ReturnType< typeof createBlock >[]
	) {
		const registry = createRegistry();
		registry.register( blocksStore );
		registry.register( blockEditorStore );
		registry.register( noticesStore );
		registry
			.dispatch( blocksStore )
			.addBlockTypes( [
				getBlockType( 'test/regular' )!,
				getBlockType( 'test/single-use' )!,
			] );
		registry.dispatch( blockEditorStore ).resetBlocks( blocks );
		return registry;
	}

	it( 'does not notify or overwrite clipboard on cut when a block is removal-locked in list view', () => {
		const lockedBlock = createBlock( 'test/single-use', {
			lock: { remove: true },
		} );
		const registry = createEditorRegistry( [ lockedBlock ] );
		registry
			.dispatch( blockEditorStore )
			.selectBlock( lockedBlock.clientId );

		render(
			<RegistryProvider value={ registry }>
				<ListViewFixture clientId={ lockedBlock.clientId } />
			</RegistryProvider>
		);

		const rowButton = screen.getByRole( 'button', { name: 'List row' } );
		rowButton.focus();

		const { event: cutEvent, setData: setCutData } =
			createClipboardEvent( 'cut' );
		rowButton.dispatchEvent( cutEvent );

		expect( cutEvent.defaultPrevented ).toBe( true );
		expect( setCutData ).not.toHaveBeenCalled();
		expect( registry.select( noticesStore ).getNotices() ).toEqual( [] );
		expect( registry.select( blockEditorStore ).getBlocks() ).toHaveLength(
			1
		);
	} );

	it( 'prevents pasting an already-used single-use block in list view without replacing the target block', () => {
		const existingSingleUse = createBlock( 'test/single-use' );
		const targetBlock = createBlock( 'test/regular', {
			content: 'Keep me',
		} );
		const registry = createEditorRegistry( [
			existingSingleUse,
			targetBlock,
		] );
		registry
			.dispatch( blockEditorStore )
			.selectBlock( targetBlock.clientId );

		render(
			<RegistryProvider value={ registry }>
				<ListViewFixture clientId={ targetBlock.clientId } />
			</RegistryProvider>
		);

		const rowButton = screen.getByRole( 'button', { name: 'List row' } );
		rowButton.focus();

		const { event: pasteEvent } = createClipboardEvent(
			'paste',
			'<!-- wp:test/single-use /-->'
		);
		rowButton.dispatchEvent( pasteEvent );

		expect( pasteEvent.defaultPrevented ).toBe( true );
		// `pasteHandler` logs the received HTML and plain text.
		expect( console ).toHaveLogged();
		expect( registry.select( blockEditorStore ).getBlocks() ).toHaveLength(
			2
		);
		expect(
			registry.select( blockEditorStore ).getBlocks()[ 1 ].clientId
		).toBe( targetBlock.clientId );
		expect( registry.select( noticesStore ).getNotices() ).toMatchObject( [
			{
				status: 'warning',
				content: '"Single Use" can only be used once.',
			},
		] );
	} );
} );
