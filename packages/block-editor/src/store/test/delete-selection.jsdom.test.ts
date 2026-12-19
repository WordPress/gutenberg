import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { createRegistry } from '@wordpress/data';
import { store } from '../';

const BLOCK_NAME = 'core/test-merge-text';

function createTestRegistry() {
	const registry = createRegistry();
	registry.register( store );
	return registry;
}

describe( 'deleting a multi-block selection', () => {
	let registry: ReturnType< typeof createTestRegistry >;

	beforeAll( () => {
		registerBlockType( BLOCK_NAME, {
			apiVersion: 3,
			title: 'Test text',
			category: 'text',
			attributes: {
				content: { type: 'rich-text' },
				// Added to every block type by the lock hook, which isn't
				// loaded here.
				lock: { type: 'object' },
			},
			save: () => null,
			merge: (
				attributes: Record< string, unknown >,
				attributesToMerge: Record< string, unknown >
			) => ( {
				content:
					String( attributes.content ?? '' ) +
					String( attributesToMerge.content ?? '' ),
			} ),
		} as unknown as BlockConfiguration );
	} );

	afterAll( () => {
		unregisterBlockType( BLOCK_NAME );
	} );

	beforeEach( () => {
		registry = createTestRegistry();
	} );

	function setUpSelection( middleLock?: { remove: boolean } ) {
		const blocks = [
			createBlock( BLOCK_NAME, { content: 'One' } ),
			createBlock( BLOCK_NAME, { content: 'Two', lock: middleLock } ),
			createBlock( BLOCK_NAME, { content: 'Three' } ),
		];
		const { resetBlocks, selectionChange } = registry.dispatch( store );
		resetBlocks( blocks );
		selectionChange( {
			start: {
				clientId: blocks[ 0 ].clientId,
				attributeKey: 'content',
				offset: 0,
			},
			end: {
				clientId: blocks[ 2 ].clientId,
				attributeKey: 'content',
				offset: 5,
			},
		} );
		return blocks;
	}

	it( 'merges the selection when every selected block can be removed', () => {
		setUpSelection();
		const select = registry.select( store );

		expect( select.__unstableIsSelectionMergeable() ).toBe( true );

		registry.dispatch( store ).__unstableDeleteSelection();

		expect( select.getBlockCount() ).toBe( 1 );
	} );

	it( 'is not mergeable when a selected block is locked against removal', () => {
		setUpSelection( { remove: true } );

		expect(
			registry.select( store ).__unstableIsSelectionMergeable()
		).toBe( false );
	} );

	it( 'keeps a selected block that is locked against removal', () => {
		const blocks = setUpSelection( { remove: true } );
		const select = registry.select( store );

		registry.dispatch( store ).__unstableDeleteSelection();

		expect( select.getBlockOrder() ).toEqual(
			blocks.map( ( { clientId } ) => clientId )
		);
		expect(
			String( select.getBlockAttributes( blocks[ 1 ].clientId )?.content )
		).toBe( 'Two' );
	} );
} );
