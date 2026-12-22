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
 * Writes that don't go through `createBlock`, such as updating attributes,
 * splitting, merging and deleting across blocks, should store the type the
 * attribute's schema stores: a `RichTextData` instance for a `rich-text`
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

	it( 'keeps its type when blocks are merged without a text selection', () => {
		const blockA = createBlock( name, { content: 'ab' } );
		const blockB = createBlock( name, { content: 'cd' } );
		const blockC = createBlock( name, { content: 'ef' } );
		dispatch( store ).resetBlocks( [ blockA, blockB, blockC ] );
		// The selection is in neither of the merged blocks, so the merge
		// stores what the block type's merge function returns.
		dispatch( store ).selectionChange( blockC.clientId, 'content', 0, 0 );

		dispatch( store ).mergeBlocks( blockA.clientId, blockB.clientId );

		const contents = getContents();
		expect( contents.map( String ) ).toEqual( [ 'abcd', 'ef' ] );
		contents.forEach( expectType );
	} );

	it( 'converts an HTML string set with updateBlockAttributes', () => {
		const block = createBlock( name, { content: 'ab' } );
		dispatch( store ).resetBlocks( [ block ] );

		dispatch( store ).updateBlockAttributes( block.clientId, {
			content: '<strong>cd</strong>',
		} );

		const [ content ] = getContents();
		expect( String( content ) ).toBe( '<strong>cd</strong>' );
		expectType( content );
	} );

	it( 'converts rich text data set with updateBlockAttributes', () => {
		const block = createBlock( name, { content: 'ab' } );
		dispatch( store ).resetBlocks( [ block ] );

		dispatch( store ).updateBlockAttributes( block.clientId, {
			content: RichTextData.fromHTMLString( '<em>cd</em>' ),
		} );

		const [ content ] = getContents();
		expect( String( content ) ).toBe( '<em>cd</em>' );
		expectType( content );
	} );

	it( 'converts attributes set per block with updateBlockAttributes', () => {
		const blockA = createBlock( name, { content: 'ab' } );
		const blockB = createBlock( name, { content: 'cd' } );
		dispatch( store ).resetBlocks( [ blockA, blockB ] );

		dispatch( store ).updateBlockAttributes(
			[ blockA.clientId, blockB.clientId ],
			{
				[ blockA.clientId ]: { content: 'x' },
				[ blockB.clientId ]: {
					content: RichTextData.fromHTMLString( 'y' ),
				},
			},
			{ uniqueByBlock: true }
		);

		const contents = getContents();
		expect( contents.map( String ) ).toEqual( [ 'x', 'y' ] );
		contents.forEach( expectType );
	} );

	it( 'converts attributes set with updateBlock', () => {
		const block = createBlock( name, { content: 'ab' } );
		dispatch( store ).resetBlocks( [ block ] );

		dispatch( store ).updateBlock( block.clientId, {
			attributes: { content: 'cd' },
		} );

		const [ content ] = getContents();
		expect( String( content ) ).toBe( 'cd' );
		expectType( content );
	} );
} );

describe( 'updateBlockAttributes across block types', () => {
	beforeAll( () => {
		registerBlockType(
			'core/test-rich-text',
			blockSettings( 'rich-text' )
		);
		registerBlockType( 'core/test-string', blockSettings( 'string' ) );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/test-rich-text' );
		unregisterBlockType( 'core/test-string' );
	} );

	it( 'converts the same attributes for each block type', () => {
		const richText = createBlock( 'core/test-rich-text', {
			content: 'ab',
		} );
		const string = createBlock( 'core/test-string', { content: 'cd' } );
		dispatch( store ).resetBlocks( [ richText, string ] );

		dispatch( store ).updateBlockAttributes(
			[ richText.clientId, string.clientId ],
			{ content: '<b>x</b>' }
		);

		const [ richTextContent, stringContent ] = getContents();
		expect( richTextContent ).toBeInstanceOf( RichTextData );
		expect( String( richTextContent ) ).toBe( '<b>x</b>' );
		expect( stringContent ).toBe( '<b>x</b>' );
	} );

	it( 'stores a value of the right type as it is', () => {
		const block = createBlock( 'core/test-rich-text', { content: 'ab' } );
		dispatch( store ).resetBlocks( [ block ] );
		const value = RichTextData.fromHTMLString( 'cd' );

		dispatch( store ).updateBlockAttributes( block.clientId, {
			content: value,
		} );

		expect( getContents()[ 0 ] ).toBe( value );
	} );
} );
