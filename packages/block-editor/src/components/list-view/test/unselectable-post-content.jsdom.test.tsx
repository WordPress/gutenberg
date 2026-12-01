/**
 * Interaction regression for https://github.com/WordPress/gutenberg/issues/87651
 *
 * Exercises the real List View click, keyboard select-all, and shift-select
 * paths. The Post Content wrapper must not become selected. Its inner block
 * stays editable: its mode is default, and the wrapper subtree is not inert.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
	act,
	createEvent,
	fireEvent,
	render,
	screen,
	within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect } from '@wordpress/element';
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
import { unlock } from '../../../lock-unlock';
import { PrivateListView } from '../';
import useBlockSelection from '../use-block-selection';
import { UNSELECTABLE_EDITING_MODE } from '../../block-editing-mode/selection';

globalThis.wpVitest.mockResizeObserver();

const TITLE = 'test/page-title';
const CONTENT = 'test/post-content';
const PARAGRAPH = 'test/page-paragraph';
const FOOTER = 'test/page-footer';

function EmptyBlockSettingsMenu() {
	return null;
}

function register( name: string, title: string ) {
	registerBlockType( name, {
		apiVersion: 3,
		title,
		category: 'text',
		attributes: {},
		save: () => null,
	} );
}

describe( 'unselectable Post Content in List View', () => {
	let registry: ReturnType< typeof createRegistry >;
	let titleId: string;
	let contentId: string;
	let paragraphId: string;
	let footerId: string;

	beforeAll( () => {
		register( TITLE, 'Page title' );
		register( CONTENT, 'Post Content' );
		register( PARAGRAPH, 'Page paragraph' );
		register( FOOTER, 'Page footer' );
	} );
	afterAll( () => {
		for ( const name of [ TITLE, CONTENT, PARAGRAPH, FOOTER ] ) {
			unregisterBlockType( name );
		}
	} );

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
			.addBlockTypes( [
				getBlockType( TITLE )!,
				getBlockType( CONTENT )!,
				getBlockType( PARAGRAPH )!,
				getBlockType( FOOTER )!,
			] );
		const paragraph = createBlock( PARAGRAPH );
		const content = createBlock( CONTENT, {}, [ paragraph ] );
		const title = createBlock( TITLE );
		const footer = createBlock( FOOTER );
		titleId = title.clientId;
		contentId = content.clientId;
		paragraphId = paragraph.clientId;
		footerId = footer.clientId;
		registry.dispatch( store ).resetBlocks( [ title, content, footer ] );
		registry
			.dispatch( store )
			.setBlockEditingMode( contentId, UNSELECTABLE_EDITING_MODE );
		registry.dispatch( keyboardShortcutsStore ).registerShortcut( {
			name: 'core/block-editor/select-all',
			category: 'selection',
			description: 'Select all blocks',
			keyCombination: { modifier: 'primary', character: 'a' },
		} );
	} );

	function renderList() {
		let updateBlockSelection:
			| ReturnType< typeof useBlockSelection >[ 'updateBlockSelection' ]
			| undefined;
		function Harness() {
			const { updateBlockSelection: update } = useBlockSelection();
			useEffect( () => {
				updateBlockSelection = update;
			}, [ update ] );
			return null;
		}
		const view = render(
			<RegistryProvider value={ registry }>
				<PrivateListView
					rootClientId={ null }
					blockSettingsMenu={ EmptyBlockSettingsMenu }
				/>
				<Harness />
			</RegistryProvider>
		);
		if ( ! updateBlockSelection ) {
			throw new Error( 'selection harness did not mount' );
		}
		return { ...view, updateBlockSelection };
	}

	function selectedIds() {
		return registry.select( store ).getSelectedBlockClientIds();
	}

	it( 'clears a selection when the selected block becomes unselectable', () => {
		const actions = registry.dispatch( store );
		actions.unsetBlockEditingMode( contentId );
		actions.selectBlock( contentId );
		expect( selectedIds() ).toEqual( [ contentId ] );
		actions.setBlockEditingMode( contentId, UNSELECTABLE_EDITING_MODE );
		expect( selectedIds() ).toEqual( [] );
		expect( registry.select( store ).isBlockSelected( contentId ) ).toBe(
			false
		);
	} );

	it( 'does not select the wrapper when its List View row is clicked', () => {
		renderList();
		fireEvent.click( screen.getByRole( 'link', { name: /Post Content/ } ) );
		expect( selectedIds() ).not.toContain( contentId );
		expect( registry.select( store ).getSelectedBlockClientId() ).not.toBe(
			contentId
		);
	} );

	it( 'keeps the inner block editable and selectable', () => {
		renderList();
		const contentRow = screen.getByRole( 'row', { name: /Post Content/ } );
		fireEvent.click(
			within( contentRow ).getByTestId( 'list-view-expander' )
		);
		fireEvent.click(
			screen.getByRole( 'link', { name: /Page paragraph/ } )
		);

		expect( registry.select( store ).getSelectedBlockClientId() ).toBe(
			paragraphId
		);
		expect(
			registry.select( store ).getBlockEditingMode( paragraphId )
		).toBe( 'default' );
		expect(
			unlock( registry.select( store ) ).isBlockSubtreeDisabled(
				contentId
			)
		).toBe( false );
		expect(
			registry.select( store ).getBlockEditingMode( contentId )
		).toBe( UNSELECTABLE_EDITING_MODE );
	} );

	it( 'does not include the wrapper in keyboard select-all', () => {
		renderList();
		const row = screen.getByRole( 'row', { name: /Page title/ } );
		const event = createEvent.keyDown( row, {
			key: 'a',
			code: 'KeyA',
			ctrlKey: true,
		} );
		fireEvent( row, event );

		expect( selectedIds() ).not.toContain( contentId );
		expect( selectedIds() ).toEqual(
			expect.arrayContaining( [ titleId, footerId ] )
		);
	} );

	it( 'does not shift-select onto the wrapper', async () => {
		const { updateBlockSelection } = renderList();
		const titleLink = screen.getByRole( 'link', { name: /Page title/ } );
		await userEvent.click( titleLink );
		expect( registry.select( store ).getSelectedBlockClientId() ).toBe(
			titleId
		);

		// Same arguments focusRow passes for shift+ArrowDown onto Post Content.
		await act( async () => {
			await updateBlockSelection!(
				{
					shiftKey: true,
					type: 'keydown',
					keyCode: 40,
					preventDefault() {},
				},
				titleId,
				contentId
			);
		} );
		expect( selectedIds() ).toEqual( [ titleId ] );

		// A selectable destination still extends the range, and the wrapper
		// in the middle stays out of the reported selection.
		await act( async () => {
			await updateBlockSelection!(
				{
					shiftKey: true,
					type: 'keydown',
					keyCode: 40,
					preventDefault() {},
				},
				contentId,
				footerId
			);
		} );
		expect( selectedIds() ).toEqual( [ titleId, footerId ] );
		expect( selectedIds() ).not.toContain( contentId );
	} );
} );
