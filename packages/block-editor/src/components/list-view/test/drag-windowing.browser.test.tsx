import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import {
	createBlock,
	getBlockType,
	registerBlockType,
	store as blocksStore,
	unregisterBlockType,
} from '@wordpress/blocks';
import { store as keyboardShortcutsStore } from '@wordpress/keyboard-shortcuts';
import { store as noticesStore } from '@wordpress/notices';
import { store } from '../../../store';
import { PrivateListView } from '../';
import { BLOCK_LIST_ITEM_HEIGHT } from '../utils';

const BLOCK_NAME = 'test/drag-windowing';

function EmptyBlockSettingsMenu() {
	return null;
}

const settle = () =>
	new Promise( ( resolve ) =>
		requestAnimationFrame( () => requestAnimationFrame( resolve ) )
	);

describe( 'List View drag windowing', () => {
	let registry: ReturnType< typeof createRegistry >;
	let clientIds: string[];

	beforeAll( () =>
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Drag test block',
			category: 'text',
			attributes: {
				metadata: { type: 'object' },
			},
			save: () => null,
		} )
	);
	afterAll( () => unregisterBlockType( BLOCK_NAME ) );

	beforeEach( () => {
		registry = createRegistry();
		for ( const descriptor of [
			store,
			blocksStore,
			keyboardShortcutsStore,
			noticesStore,
		] ) {
			registry.register( descriptor );
		}
		registry
			.dispatch( blocksStore )
			.addBlockTypes( getBlockType( BLOCK_NAME )! );
		const blocks = Array.from( { length: 160 }, ( _, i ) =>
			createBlock( BLOCK_NAME, {
				metadata: { name: `Block ${ i }` },
			} )
		);
		clientIds = blocks.map( ( b ) => b.clientId );
		registry.dispatch( store ).resetBlocks( blocks );
	} );

	async function renderListViewPanel() {
		const screen = await render(
			<RegistryProvider value={ registry }>
				<div
					data-testid="panel"
					style={ {
						position: 'fixed',
						top: 0,
						height: 10 * BLOCK_LIST_ITEM_HEIGHT,
						width: 320,
						overflow: 'auto',
					} }
				>
					<PrivateListView
						rootClientId={ null }
						blockSettingsMenu={ EmptyBlockSettingsMenu }
					/>
				</div>
			</RegistryProvider>
		);
		const panel = screen.getByTestId( 'panel' ).element() as HTMLElement;
		await settle();
		return { screen, panel };
	}

	it( 'keeps blocks immediately beneath a large dragged selection mounted when scrolled down', async () => {
		const { panel } = await renderListViewPanel();

		// Scroll down so the render window starts past the top of the selection
		// (first = 60, last = 70 => start = 20, end = 110).
		panel.scrollTop = 60 * BLOCK_LIST_ITEM_HEIGHT;
		await settle();

		// Select and drag 50 blocks spanning past the top of the render window (blocks 15..64).
		const dragged = clientIds.slice( 15, 65 );
		registry
			.dispatch( store )
			.multiSelect( dragged[ 0 ], dragged[ dragged.length - 1 ] );
		registry.dispatch( store ).startDraggingBlocks( dragged );
		await settle();

		// Blocks 65..69 sit immediately beneath the dragged selection and must
		// remain mounted rather than collapsing into a placeholder row.
		for ( let i = 65; i <= 69; i++ ) {
			expect(
				panel.querySelector( `[data-block="${ clientIds[ i ] }"]` )
			).not.toBeNull();
		}

		// Blocks pulled upward into the viewport by the drag offset (e.g. block 120)
		// must also be mounted.
		expect(
			panel.querySelector( `[data-block="${ clientIds[ 120 ] }"]` )
		).not.toBeNull();
	} );

	it( 'mounts rows pulled into view beneath a large dragged selection at the top of the list', async () => {
		const { panel } = await renderListViewPanel();

		// Select and drag 35 blocks near the top of the list (blocks 5..39).
		const dragged = clientIds.slice( 5, 40 );
		registry
			.dispatch( store )
			.multiSelect( dragged[ 0 ], dragged[ dragged.length - 1 ] );
		registry.dispatch( store ).startDraggingBlocks( dragged );
		await settle();

		// Rows 40..50 are translated up into the visible viewport and must stay mounted.
		for ( let i = 40; i <= 50; i++ ) {
			expect(
				panel.querySelector( `[data-block="${ clientIds[ i ] }"]` )
			).not.toBeNull();
		}
	} );
} );
