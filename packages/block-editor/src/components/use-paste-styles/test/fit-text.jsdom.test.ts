import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
	createBlock,
	registerBlockType,
	serialize,
	unregisterBlockType,
} from '@wordpress/blocks';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { createElement } from '@wordpress/element';
import { store as noticesStore } from '@wordpress/notices';
import type { ReactNode } from 'react';
import { store as blockEditorStore } from '../../../store';
import usePasteStyles from '..';

const BLOCK_NAME = 'test/fit-text-heading';

/**
 * Pastes the styles of one block onto another.
 *
 * @param sourceAttributes The attributes of the copied block.
 * @param targetAttributes The attributes of the block pasted to.
 *
 * @return The attributes of the block pasted to, after pasting.
 */
async function pasteStyles(
	sourceAttributes: Record< string, unknown >,
	targetAttributes: Record< string, unknown >
) {
	const registry = createRegistry();
	registry.register( blockEditorStore );
	registry.register( noticesStore );
	const target = createBlock( BLOCK_NAME, targetAttributes );
	registry.dispatch( blockEditorStore ).resetBlocks( [ target ] );
	userEvent.setup();
	vi.spyOn( navigator.clipboard, 'readText' ).mockResolvedValue(
		serialize( [ createBlock( BLOCK_NAME, sourceAttributes ) ] )
	);
	const { result } = renderHook( () => usePasteStyles(), {
		wrapper: ( { children }: { children: ReactNode } ) =>
			createElement( RegistryProvider, { value: registry }, children ),
	} );
	await act( () =>
		result.current( registry.select( blockEditorStore ).getBlocks() )
	);
	return registry
		.select( blockEditorStore )
		.getBlockAttributes( target.clientId );
}

describe( 'usePasteStyles', () => {
	beforeAll( () => {
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Fit text heading',
			category: 'text',
			attributes: {
				content: { type: 'string' },
				fitText: { type: 'boolean' },
				fontSize: { type: 'string' },
			},
			supports: {
				typography: { fitText: true, fontSize: true },
			},
			save: () => null,
		} );
	} );
	afterAll( () => {
		unregisterBlockType( BLOCK_NAME );
	} );

	it( 'pastes Fit text', async () => {
		const attributes = await pasteStyles(
			{ fitText: true },
			{ content: 'Plain heading', fontSize: 'large' }
		);
		expect( attributes?.fitText ).toBe( true );
		expect( attributes?.fontSize ).toBeUndefined();
		expect( attributes?.content ).toBe( 'Plain heading' );
	} );

	it( 'turns Fit text off when the copied block has it off', async () => {
		const attributes = await pasteStyles(
			{ fontSize: 'large' },
			{ fitText: true }
		);
		expect( attributes?.fitText ).toBeUndefined();
		expect( attributes?.fontSize ).toBe( 'large' );
	} );
} );
