import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Y } from '@wordpress/sync';
import { mergeCrdtBlocks, type Block, type YBlock } from '../crdt-blocks';

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getBlockTypes: ( () => [
		{
			name: 'core/paragraph',
			attributes: {
				content: { type: 'rich-text' },
				dropCap: { type: 'boolean' },
			},
		},
		{ name: 'core/group', attributes: {} },
	] ) as unknown as typeof import( '@wordpress/blocks' ).getBlockTypes,
} ) );

function createParagraph(
	clientId: string,
	content: string,
	attributes: Block[ 'attributes' ] = {}
): Block {
	return {
		clientId,
		name: 'core/paragraph',
		isValid: true,
		attributes: { content, ...attributes },
		innerBlocks: [],
	};
}

// The same blocks as another session gets them after a save and a page load:
// the parser gives every block a new clientId.
function withNewClientIds( blocks: Block[], prefix: string ): Block[] {
	return blocks.map( ( block, index ) => ( {
		...block,
		clientId: `${ prefix }-${ index }`,
	} ) );
}

// The parser also sets `originalContent` on every block, at any depth. A
// block added in the editor has none.
function withOriginalContent( blocks: Block[] ): Block[] {
	return blocks.map( ( block ) => ( {
		...block,
		originalContent: `<p>${ block.attributes.content ?? '' }</p>`,
		innerBlocks: withOriginalContent( block.innerBlocks ),
	} ) );
}

function moveBlock( blocks: Block[], from: number, to: number ): Block[] {
	const moved = [ ...blocks ];
	const [ block ] = moved.splice( from, 1 );
	moved.splice( to, 0, block );

	return moved;
}

function insertBlock( blocks: Block[], index: number, block: Block ): Block[] {
	const inserted = [ ...blocks ];
	inserted.splice( index, 0, block );

	return inserted;
}

function getYText( yblock: YBlock ): Y.Text {
	const content = yblock.get( 'attributes' )?.get( 'content' );

	if ( ! ( content instanceof Y.Text ) ) {
		throw new Error( 'Expected the block content to be a Y.Text.' );
	}

	return content;
}

function getYTexts( yblocks: Y.Array< YBlock > ): Y.Text[] {
	return yblocks.toArray().map( getYText );
}

function getTexts( yblocks: Y.Array< YBlock > ): string[] {
	return getYTexts( yblocks ).map( String );
}

// Text that was deleted from a Y.Text stays in the document as deleted items.
function countDeletedTextItems( yblocks: Y.Array< YBlock > ): number {
	let count = 0;

	for ( const ytext of getYTexts( yblocks ) ) {
		let item = ytext._start;

		while ( item ) {
			if ( item.deleted ) {
				count++;
			}

			item = item.right;
		}
	}

	return count;
}

// Same compaction as serializeCrdtDoc in packages/sync/src/utils.ts.
function getPersistedUpdate( doc: Y.Doc ): Uint8Array {
	const tempDoc = new Y.Doc();
	Y.applyUpdateV2( tempDoc, Y.encodeStateAsUpdateV2( doc ) );
	const update = Y.encodeStateAsUpdateV2( tempDoc );
	tempDoc.destroy();

	return update;
}

describe( 'mergeCrdtBlocks block matching', () => {
	let doc: Y.Doc;
	let yblocks: Y.Array< YBlock >;
	let blocks: Block[];

	beforeEach( () => {
		doc = new Y.Doc();
		yblocks = doc.getArray< YBlock >( 'blocks' );
		blocks = [
			createParagraph( 'a', 'Apples are red.' ),
			createParagraph( 'b', 'Bananas are yellow.' ),
			createParagraph( 'c', 'Cherries are small.' ),
			createParagraph( 'd', 'Dates are sweet.' ),
			createParagraph( 'e', 'Elderberries are dark.' ),
			createParagraph( 'f', 'Figs are soft.' ),
		];
		mergeCrdtBlocks( yblocks, blocks, null );
	} );

	afterEach( () => {
		doc.destroy();
	} );

	it( 'leaves the blocks that a moved block passes untouched', () => {
		const [ , b, c, d, e, f ] = getYTexts( yblocks );
		const movedBlocks = moveBlock( blocks, 0, 4 );

		mergeCrdtBlocks( yblocks, movedBlocks, null );

		const after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			movedBlocks.map( ( block ) => block.attributes.content )
		);
		expect( after[ 0 ] ).toBe( b );
		expect( after[ 1 ] ).toBe( c );
		expect( after[ 2 ] ).toBe( d );
		expect( after[ 3 ] ).toBe( e );
		expect( after[ 5 ] ).toBe( f );
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'does not rewrite one block into the other when two neighbours swap', () => {
		const swappedBlocks = moveBlock( blocks, 2, 3 );

		mergeCrdtBlocks( yblocks, swappedBlocks, null );

		expect( getTexts( yblocks ) ).toEqual(
			swappedBlocks.map( ( block ) => block.attributes.content )
		);
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'treats the block with the cursor as the moved block when two neighbours swap', () => {
		const [ , , c, d ] = getYTexts( yblocks );

		// Moving c down one step and moving d up one step give the same list.
		mergeCrdtBlocks( yblocks, moveBlock( blocks, 2, 3 ), {
			clientId: 'c',
			attributeKey: 'content',
			offset: 0,
		} );

		let after = getYTexts( yblocks );
		expect( after[ 2 ] ).toBe( d );
		expect( after[ 3 ] ).not.toBe( c );

		mergeCrdtBlocks( yblocks, blocks, {
			clientId: 'd',
			attributeKey: 'content',
			offset: 0,
		} );

		after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			blocks.map( ( block ) => block.attributes.content )
		);
		expect( after[ 2 ] ).not.toBe( d );
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'leaves the blocks below an added block untouched when a block near the end also changed', () => {
		const before = getYTexts( yblocks );
		const changedBlocks = insertBlock(
			[
				...blocks.slice( 0, 5 ),
				createParagraph( 'f', 'Figs are soft.', { dropCap: true } ),
			],
			1,
			createParagraph( 'new', 'Avocados are green.' )
		);

		mergeCrdtBlocks( yblocks, changedBlocks, null );

		const after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			changedBlocks.map( ( block ) => block.attributes.content )
		);
		expect( [ after[ 0 ], ...after.slice( 2 ) ] ).toEqual( before );
		before.forEach( ( ytext, index ) => {
			expect( after[ index === 0 ? 0 : index + 1 ] ).toBe( ytext );
		} );
		expect( yblocks.get( 6 ).get( 'attributes' )?.get( 'dropCap' ) ).toBe(
			true
		);
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'recognizes unchanged blocks by their content when a session with new clientIds moves a block', () => {
		const [ , b, c, d, e, f ] = getYTexts( yblocks );
		const movedBlocks = moveBlock(
			withNewClientIds( blocks, 'reloaded' ),
			0,
			4
		);

		mergeCrdtBlocks( yblocks, movedBlocks, null );

		const after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			movedBlocks.map( ( block ) => block.attributes.content )
		);
		expect( after[ 0 ] ).toBe( b );
		expect( after[ 1 ] ).toBe( c );
		expect( after[ 2 ] ).toBe( d );
		expect( after[ 3 ] ).toBe( e );
		expect( after[ 5 ] ).toBe( f );
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'recognizes blocks whose stored originalContent is out of date when a session with new clientIds moves a block', () => {
		// An earlier session loaded the post and typed in b, c, d and e.
		mergeCrdtBlocks( yblocks, withOriginalContent( blocks ), null );
		const editedBlocks = withOriginalContent( blocks ).map(
			( block, index ) => {
				if ( index === 0 || index === 5 ) {
					return block;
				}

				return {
					...block,
					attributes: {
						content: block.attributes.content + ' More.',
					},
				};
			}
		);
		mergeCrdtBlocks( yblocks, editedBlocks, null );

		const [ , b, c, d, e, f ] = getYTexts( yblocks );
		const movedBlocks = moveBlock(
			withOriginalContent( withNewClientIds( editedBlocks, 'reloaded' ) ),
			0,
			4
		);

		mergeCrdtBlocks( yblocks, movedBlocks, null );

		const after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			movedBlocks.map( ( block ) => block.attributes.content )
		);
		expect( after[ 0 ] ).toBe( b );
		expect( after[ 1 ] ).toBe( c );
		expect( after[ 2 ] ).toBe( d );
		expect( after[ 3 ] ).toBe( e );
		expect( after[ 5 ] ).toBe( f );
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'keeps every block in place when a session with new clientIds types in one of two empty paragraphs', () => {
		// An earlier session loaded a title and an empty paragraph, then added
		// three paragraphs and another empty one in the editor.
		const writtenBlocks = [
			...withOriginalContent( [
				createParagraph( 'title', 'Title' ),
				createParagraph( 'empty-1', '' ),
			] ),
			createParagraph( 'new-1', 'New one.' ),
			createParagraph( 'new-2', 'New two.' ),
			createParagraph( 'new-3', 'New three.' ),
			createParagraph( 'empty-2', '' ),
		];
		const otherDoc = new Y.Doc();
		const otherYBlocks = otherDoc.getArray< YBlock >( 'blocks' );
		mergeCrdtBlocks( otherYBlocks, writtenBlocks, null );
		const before = otherYBlocks.toArray();

		const typedBlocks = withOriginalContent(
			withNewClientIds( writtenBlocks, 'reloaded' )
		);
		typedBlocks[ 1 ] = {
			...typedBlocks[ 1 ],
			attributes: { content: 'x' },
		};
		mergeCrdtBlocks( otherYBlocks, typedBlocks, null );

		expect( getTexts( otherYBlocks ) ).toEqual(
			typedBlocks.map( ( block ) => block.attributes.content )
		);
		expect( otherYBlocks.toArray() ).toEqual( before );
		otherYBlocks.toArray().forEach( ( yblock, index ) => {
			expect( yblock ).toBe( before[ index ] );
		} );

		otherDoc.destroy();
	} );

	it( 'recognizes a block with inner blocks when a session with new clientIds adds a block next to it', () => {
		// Groups written in the editor, so no stored block has
		// `originalContent`.
		const groups: Block[] = [ 'first', 'second', 'third' ].map(
			( name ) => ( {
				clientId: name,
				name: 'core/group',
				isValid: true,
				attributes: {},
				innerBlocks: [
					createParagraph( `${ name }-1`, `The ${ name } group.` ),
					createParagraph( `${ name }-2`, `More in the ${ name }.` ),
				],
			} )
		);
		const otherDoc = new Y.Doc();
		const otherYBlocks = otherDoc.getArray< YBlock >( 'blocks' );
		mergeCrdtBlocks( otherYBlocks, groups, null );
		const getInnerYTexts = () =>
			otherYBlocks
				.toArray()
				.filter( ( yblock ) => yblock.get( 'name' ) === 'core/group' )
				.flatMap( ( yblock ) => {
					const innerBlocks = yblock.get( 'innerBlocks' );

					if ( ! innerBlocks ) {
						throw new Error( 'Expected the group to hold blocks.' );
					}

					return getYTexts( innerBlocks );
				} );
		const before = getInnerYTexts();

		const loadedGroups = withOriginalContent(
			withNewClientIds( groups, 'reloaded' ).map( ( group ) => ( {
				...group,
				innerBlocks: withNewClientIds(
					group.innerBlocks,
					`${ group.clientId }-inner`
				),
			} ) )
		);
		mergeCrdtBlocks(
			otherYBlocks,
			insertBlock(
				loadedGroups,
				1,
				createParagraph( 'new', 'Avocados are green.' )
			),
			null
		);

		const after = getInnerYTexts();
		expect( after ).toHaveLength( before.length );
		after.forEach( ( ytext, index ) => {
			expect( ytext ).toBe( before[ index ] );
		} );
		expect( after.map( String ) ).toEqual( [
			'The first group.',
			'More in the first.',
			'The second group.',
			'More in the second.',
			'The third group.',
			'More in the third.',
		] );

		otherDoc.destroy();
	} );

	it( 'recognizes blocks by their text when a session with new clientIds adds a block and every block differs in another attribute', () => {
		const before = getYTexts( yblocks );
		const changedBlocks = insertBlock(
			withNewClientIds( blocks, 'reloaded' ).map( ( block ) => ( {
				...block,
				attributes: { ...block.attributes, dropCap: false },
			} ) ),
			1,
			createParagraph( 'new', 'Avocados are green.' )
		);

		mergeCrdtBlocks( yblocks, changedBlocks, null );

		const after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			changedBlocks.map( ( block ) => block.attributes.content )
		);
		before.forEach( ( ytext, index ) => {
			expect( after[ index === 0 ? 0 : index + 1 ] ).toBe( ytext );
		} );
		expect( yblocks.get( 3 ).get( 'attributes' )?.get( 'dropCap' ) ).toBe(
			false
		);
		expect( countDeletedTextItems( yblocks ) ).toBe( 0 );
	} );

	it( 'keeps the text of a block that is split in two when its clientId is new', () => {
		const before = getYTexts( yblocks );
		const reloadedBlocks = withNewClientIds( blocks, 'reloaded' );
		const splitBlocks = [
			...reloadedBlocks.slice( 0, 2 ),
			createParagraph( 'first-half', 'Cherries' ),
			createParagraph( 'second-half', ' are small.' ),
			...reloadedBlocks.slice( 3 ),
		];

		mergeCrdtBlocks( yblocks, splitBlocks, null );

		const after = getYTexts( yblocks );
		expect( getTexts( yblocks ) ).toEqual(
			splitBlocks.map( ( block ) => block.attributes.content )
		);
		expect( after[ 2 ] ).toBe( before[ 2 ] );
		expect( after[ 4 ] ).toBe( before[ 3 ] );
	} );

	it( 'keeps the right content when identical blocks cannot be told apart', () => {
		const storedBlocks = [
			createParagraph( 'a', 'Apples are red.' ),
			createParagraph( 'empty-1', '' ),
			createParagraph( 'empty-2', '' ),
			createParagraph( 'empty-3', '' ),
			createParagraph( 'b', 'Bananas are yellow.' ),
		];
		const changedBlocks = [
			createParagraph( 'reloaded-a', 'Apples are green.' ),
			createParagraph( 'reloaded-empty-1', '' ),
			createParagraph( 'reloaded-empty-2', '' ),
			createParagraph( 'reloaded-b', 'Bananas are brown.' ),
		];
		const otherDoc = new Y.Doc();
		const otherYBlocks = otherDoc.getArray< YBlock >( 'blocks' );
		mergeCrdtBlocks( otherYBlocks, storedBlocks, null );

		mergeCrdtBlocks( otherYBlocks, changedBlocks, null );

		expect( getTexts( otherYBlocks ) ).toEqual(
			changedBlocks.map( ( block ) => block.attributes.content )
		);

		otherDoc.destroy();
	} );

	it( 'keeps text typed by one person in the right paragraph while another person moves a block', () => {
		const otherDoc = new Y.Doc();
		const otherYBlocks = otherDoc.getArray< YBlock >( 'blocks' );
		Y.applyUpdateV2( otherDoc, Y.encodeStateAsUpdateV2( doc ) );

		// At the same moment: one person moves the first paragraph down, the
		// other types at the end of the second paragraph.
		mergeCrdtBlocks( yblocks, moveBlock( blocks, 0, 4 ), null );
		mergeCrdtBlocks(
			otherYBlocks,
			[
				blocks[ 0 ],
				createParagraph( 'b', 'Bananas are yellow. Typed here.' ),
				...blocks.slice( 2 ),
			],
			null
		);

		Y.applyUpdateV2( doc, Y.encodeStateAsUpdateV2( otherDoc ) );
		Y.applyUpdateV2( otherDoc, Y.encodeStateAsUpdateV2( doc ) );

		expect( getTexts( otherYBlocks ) ).toEqual( getTexts( yblocks ) );
		expect( getTexts( yblocks ) ).toEqual( [
			'Bananas are yellow. Typed here.',
			'Cherries are small.',
			'Dates are sweet.',
			'Elderberries are dark.',
			'Apples are red.',
			'Figs are soft.',
		] );

		otherDoc.destroy();
	} );

	it( 'keeps the saved document close to the size of its content over many editing sessions', () => {
		const words = 'apple banana cherry date elderberry fig grape'.split(
			' '
		);
		const createText = ( seed: number ) =>
			Array.from(
				{ length: 30 },
				( _, index ) =>
					words[ ( seed * 7 + index * ( seed + 3 ) ) % words.length ]
			).join( ' ' ) + ` ${ seed }.`;

		// Blocks as the parser builds them when a session loads the post: new
		// clientIds, and `originalContent` holding the saved markup.
		const loadBlocks = ( texts: string[], session: number ): Block[] =>
			texts.map( ( text, index ) => ( {
				...createParagraph( `session-${ session }-${ index }`, text ),
				originalContent: `<p>${ text }</p>`,
			} ) );

		let texts = Array.from( { length: 100 }, ( _, index ) =>
			createText( index )
		);
		let persisted: Uint8Array | undefined;

		for ( let session = 0; session < 10; session++ ) {
			const sessionDoc = new Y.Doc();
			const sessionYBlocks = sessionDoc.getArray< YBlock >( 'blocks' );
			let sessionBlocks = loadBlocks( texts, session );

			if ( persisted ) {
				Y.applyUpdateV2( sessionDoc, persisted );
			} else {
				mergeCrdtBlocks( sessionYBlocks, sessionBlocks, null );
			}

			const edit = ( nextBlocks: Block[] ) => {
				sessionBlocks = nextBlocks;
				mergeCrdtBlocks( sessionYBlocks, [ ...nextBlocks ], null );
			};
			const type = ( index: number, text: string ) => {
				for ( const character of text ) {
					const block = sessionBlocks[ index ];
					const nextBlocks = [ ...sessionBlocks ];
					nextBlocks[ index ] = {
						...block,
						attributes: {
							...block.attributes,
							content: block.attributes.content + character,
						},
					};
					edit( nextBlocks );
				}
			};
			const pick = ( step: number ) =>
				( session * 31 + step * 17 ) % ( sessionBlocks.length - 1 );

			// A short session: add a paragraph and write in it, fix a few
			// words elsewhere, move one block, remove one block.
			edit(
				insertBlock(
					sessionBlocks,
					pick( 1 ),
					createParagraph( `session-${ session }-new`, '' )
				)
			);
			type( pick( 1 ), `New paragraph ${ session } with a few words.` );
			type( pick( 2 ), ' A few more words.' );
			edit( moveBlock( sessionBlocks, pick( 3 ), pick( 4 ) ) );
			edit( sessionBlocks.filter( ( _, index ) => index !== pick( 5 ) ) );

			texts = sessionBlocks.map( ( block ) =>
				String( block.attributes.content )
			);
			expect( getTexts( sessionYBlocks ) ).toEqual( texts );

			persisted = getPersistedUpdate( sessionDoc );
			sessionDoc.destroy();
		}

		// A new document holding the same content, with no editing history.
		const freshDoc = new Y.Doc();
		mergeCrdtBlocks(
			freshDoc.getArray< YBlock >( 'blocks' ),
			loadBlocks( texts, 0 ),
			null
		);
		const freshSize = getPersistedUpdate( freshDoc ).byteLength;
		freshDoc.destroy();

		expect( persisted?.byteLength ).toBeLessThan( freshSize * 1.5 );
	} );
} );
