import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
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
import { isAppleOS } from '@wordpress/keycodes';
import { store } from '../../../store';
import { unlock } from '../../../lock-unlock';
import { PrivateListView } from '../';

const BLOCK_NAME = 'test/visibility-shortcut';
const VISIBILITY_SHORTCUT = 'core/block-editor/toggle-block-visibility';

function EmptyBlockSettingsMenu() {
	return null;
}

describe( 'List View visibility shortcut', () => {
	let registry: ReturnType< typeof createRegistry >;

	beforeAll( () =>
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Visibility shortcut test',
			category: 'text',
			attributes: {
				lock: { type: 'object' },
				metadata: { type: 'object' },
			},
			save: () => null,
		} )
	);
	afterAll( () => unregisterBlockType( BLOCK_NAME ) );

	beforeEach( () => {
		vi.stubGlobal(
			'ResizeObserver',
			class {
				observe() {}
				disconnect() {}
			}
		);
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
		const block = createBlock( BLOCK_NAME, { lock: { edit: true } } );
		registry.dispatch( store ).resetBlocks( [ block ] );
		registry.dispatch( keyboardShortcutsStore ).registerShortcut( {
			name: VISIBILITY_SHORTCUT,
			category: 'block',
			description: 'Toggle visibility',
			keyCombination: {
				modifier: 'primaryShift',
				character: 'h',
			},
		} );
	} );

	it( 'does not open visibility settings from the List View shortcut for an edit-locked selection', () => {
		render(
			<RegistryProvider value={ registry }>
				<PrivateListView
					rootClientId={ null }
					blockSettingsMenu={ EmptyBlockSettingsMenu }
				/>
			</RegistryProvider>
		);
		const row = screen.getByRole( 'row', {
			name: 'Visibility shortcut test',
		} );

		const event = createEvent.keyDown( row!, {
			key: 'h',
			code: 'KeyH',
			shiftKey: true,
			metaKey: isAppleOS(),
			ctrlKey: ! isAppleOS(),
		} );
		fireEvent( row!, event );

		expect( event.defaultPrevented ).toBe( true );
		expect(
			unlock( registry.select( store ) ).getViewportModalClientIds()
		).toBeNull();
	} );
} );
