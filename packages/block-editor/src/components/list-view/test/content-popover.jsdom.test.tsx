import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { SlotFillProvider } from '@wordpress/components';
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
import { unlock } from '../../../lock-unlock';
import { PrivateListView } from '../';
import { ListViewContentFill } from '../../inspector-controls/list-view-content-popover';

globalThis.wpVitest.mockResizeObserver();

const BLOCK_NAME = 'test/content-popover';

function EmptyBlockSettingsMenu() {
	return null;
}

describe( 'List View content popover', () => {
	let registry: ReturnType< typeof createRegistry >;
	let clientId: string;
	let secondClientId: string;

	function renderListView() {
		render(
			<SlotFillProvider>
				<RegistryProvider value={ registry }>
					<PrivateListView
						rootClientId={ null }
						blockSettingsMenu={ EmptyBlockSettingsMenu }
						showContentPopover
					/>
					<ListViewContentFill>
						<input aria-label="Label" />
					</ListViewContentFill>
				</RegistryProvider>
			</SlotFillProvider>
		);
	}

	function openPanelFor( blockClientId: string ) {
		act( () => {
			registry.dispatch( store ).selectBlock( blockClientId );
			unlock( registry.dispatch( store ) ).openListViewContentPanel();
		} );
	}

	// Both rows show the same block title, so pick a row by its position.
	function focusRow( index: number ) {
		const rowButton = screen.getAllByRole( 'link', {
			name: /Content popover test/,
		} )[ index ];
		act( () => rowButton.focus() );
	}

	// Let the popover's delayed focus outside check run.
	async function runFocusOutsideCheck() {
		await act( () => new Promise( ( resolve ) => setTimeout( resolve ) ) );
	}

	beforeAll( () =>
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Content popover test',
			category: 'text',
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
		const block = createBlock( BLOCK_NAME );
		const secondBlock = createBlock( BLOCK_NAME );
		clientId = block.clientId;
		secondClientId = secondBlock.clientId;
		registry.dispatch( store ).resetBlocks( [ block, secondBlock ] );
	} );

	it( 'opens as soon as its block is selected, without waiting for idle time', () => {
		render(
			<SlotFillProvider>
				<RegistryProvider value={ registry }>
					<PrivateListView
						rootClientId={ null }
						blockSettingsMenu={ EmptyBlockSettingsMenu }
						showContentPopover
					/>
					<ListViewContentFill>
						<p>Block settings</p>
					</ListViewContentFill>
				</RegistryProvider>
			</SlotFillProvider>
		);

		act( () => {
			registry.dispatch( store ).selectBlock( clientId );
			unlock( registry.dispatch( store ) ).openListViewContentPanel();
		} );

		// Idle callbacks run on a timer in unit tests, and no timer has run
		// yet. Chrome can hold idle callbacks back until the page next paints,
		// so a popover that waits for one may not open until the mouse moves.
		expect( screen.getByText( 'Block settings' ) ).toBeInTheDocument();
	} );

	// A quick click, such as a tap on a trackpad, can select a row and open
	// the panel before the popover's delayed focus outside check runs.
	it( 'stays open for another row that a click opens before the popover finishes closing', async () => {
		renderListView();
		openPanelFor( clientId );
		act( () => screen.getByRole( 'textbox', { name: 'Label' } ).focus() );

		focusRow( 1 );
		openPanelFor( secondClientId );
		await runFocusOutsideCheck();

		expect(
			screen.getByRole( 'textbox', { name: 'Label' } )
		).toBeInTheDocument();
	} );

	it( 'stays open for the same row when a click reopens it before the popover finishes closing', async () => {
		renderListView();
		openPanelFor( clientId );
		act( () => screen.getByRole( 'textbox', { name: 'Label' } ).focus() );

		focusRow( 0 );
		openPanelFor( clientId );
		await runFocusOutsideCheck();

		expect(
			screen.getByRole( 'textbox', { name: 'Label' } )
		).toBeInTheDocument();
	} );

	it( 'closes when focus leaves it and nothing reopens it', async () => {
		renderListView();
		openPanelFor( clientId );
		act( () => screen.getByRole( 'textbox', { name: 'Label' } ).focus() );

		focusRow( 1 );
		await runFocusOutsideCheck();

		expect(
			screen.queryByRole( 'textbox', { name: 'Label' } )
		).not.toBeInTheDocument();
	} );
} );
