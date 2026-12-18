import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { BlockConfiguration } from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import { RichTextData } from '@wordpress/rich-text';
import { store } from '../';

/*
 * Splitting, merging and deleting across blocks set a block's rich text
 * attribute from the store. It should keep the type the attribute stores
 * when the block is created: a `RichTextData` instance for a `rich-text`
 * attribute, and an HTML string for a `string` attribute.
 */

const blockSettings = ( type: 'rich-text' | 'string' ) =>
	( {
		apiVersion: 3,
		attributes: {
			content: {
				type,
				source: type === 'rich-text' ? 'rich-text' : 'html',
				selector: 'p',
				role: 'content',
			},
		},
		merge: (
			attributes: Record< string, unknown >,
			attributesToMerge: Record< string, unknown >
		) => ( {
			content:
				String( attributes.content ?? '' ) +
				String( attributesToMerge.content ?? '' ),
		} ),
		save: () => null,
		category: 'text',
		title: `Test ${ type } block`,
	} ) as unknown as BlockConfiguration;

const getContents = () =>
	select( store )
		.getBlocks()
		.map( ( block ) => block.attributes.content );

describe.each( [
	[ 'rich-text', 'core/test-rich-text', RichTextData ],
	[ 'string', 'core/test-string', String ],
] as const )( 'a %s attribute', ( type, name, expectedType ) => {
	const expectType = ( value: unknown ) => {
		if ( expectedType === RichTextData ) {
			expect( value ).toBeInstanceOf( RichTextData );
		} else {
			expect( typeof value ).toBe( 'string' );
		}
	};

	beforeAll( () => {
		registerBlockType( name, blockSettings( type ) );
	} );

	afterAll( () => {
		unregisterBlockType( name );
	} );

	beforeEach( () => {
		dispatch( store ).resetBlocks( [] );
	} );

	it( 'keeps its type in both halves when a block is split', () => {
		const block = createBlock( name, { content: 'abcd' } );
		dispatch( store ).resetBlocks( [ block ] );
		dispatch( store ).selectionChange( block.clientId, 'content', 2, 2 );

		dispatch( store ).__unstableSplitSelection();

		const contents = getContents();
		expect( contents.map( String ) ).toEqual( [ 'ab', 'cd' ] );
		contents.forEach( expectType );
	} );

	it( 'keeps its type when blocks are merged', () => {
		const blockA = createBlock( name, { content: 'ab' } );
		const blockB = createBlock( name, { content: 'cd' } );
		dispatch( store ).resetBlocks( [ blockA, blockB ] );
		dispatch( store ).selectionChange( blockB.clientId, 'content', 0, 0 );

		dispatch( store ).mergeBlocks( blockA.clientId, blockB.clientId );

		const contents = getContents();
		expect( contents.map( String ) ).toEqual( [ 'abcd' ] );
		contents.forEach( expectType );
	} );

	it( 'keeps its type when a selection across blocks is deleted', () => {
		const blockA = createBlock( name, { content: 'abcd' } );
		const blockB = createBlock( name, { content: 'efgh' } );
		dispatch( store ).resetBlocks( [ blockA, blockB ] );
		dispatch( store ).selectionChange( {
			start: {
				clientId: blockA.clientId,
				attributeKey: 'content',
				offset: 2,
			},
			end: {
				clientId: blockB.clientId,
				attributeKey: 'content',
				offset: 2,
			},
		} );

		dispatch( store ).__unstableDeleteSelection();

		const contents = getContents();
		expect( contents.map( String ) ).toEqual( [ 'abgh' ] );
		contents.forEach( expectType );
	} );
} );
