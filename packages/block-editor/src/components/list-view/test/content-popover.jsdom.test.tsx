import type { ComponentType } from 'react';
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

// On `wp/7.2` the List View's prop types come from its JSDoc, which marks every
// prop as required and types `rootClientId` as a string.
const ListView = PrivateListView as unknown as ComponentType< {
	rootClientId: string | null;
	blockSettingsMenu: ComponentType;
	showContentPopover: boolean;
} >;

const BLOCK_NAME = 'test/content-popover';

function EmptyBlockSettingsMenu() {
	return null;
}

describe( 'List View content popover', () => {
	let registry: ReturnType< typeof createRegistry >;
	let clientId: string;

	beforeAll( () =>
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Content popover test',
			category: 'text',
			attributes: {},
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
		clientId = block.clientId;
		registry.dispatch( store ).resetBlocks( [ block ] );
	} );

	it( 'opens as soon as its block is selected, without waiting for idle time', () => {
		render(
			<SlotFillProvider>
				<RegistryProvider value={ registry }>
					<ListView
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
} );
