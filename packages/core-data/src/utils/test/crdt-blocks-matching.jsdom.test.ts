import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCAL_EDITOR_ORIGIN, LOCAL_REPAIR_ORIGIN, Y } from '@wordpress/sync';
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

// Sends the changes `to` has not seen yet, as a provider does.
function sync( from: Y.Doc, to: Y.Doc ): void {
	Y.applyUpdateV2(
		to,
		Y.encodeStateAsUpdateV2( from, Y.encodeStateVector( to ) )
	);
}

function setContent(
	blocks: Block[],
	clientId: string,
	content: string
): Block[] {
	return blocks.map( ( block ) =>
		block.clientId === clientId
			? { ...block, attributes: { ...block.attributes, content } }
			: {
					...block,
					innerBlocks: setContent(
						block.innerBlocks,
						clientId,
						content
					),
				}
	);
}

describe( 'mergeCrdtBlocks with two people editing', () => {
	let docA: Y.Doc;
	let docB: Y.Doc;
	let undoManagerA: Y.UndoManager;
	let blocks: Block[];

	// Like the editor: each change is one transaction with the editor origin,
	// and an undo manager tracks that origin.
	const edit = ( doc: Y.Doc, nextBlocks: Block[] ) =>
		doc.transact(
			() =>
				mergeCrdtBlocks(
					doc.getArray< YBlock >( 'blocks' ),
					nextBlocks,
					null
				),
			LOCAL_EDITOR_ORIGIN
		);
	const textsOf = ( doc: Y.Doc ) =>
		getTexts( doc.getArray< YBlock >( 'blocks' ) );
	const syncBoth = () => {
		sync( docB, docA );
		sync( docA, docB );
		sync( docB, docA );
	};
	const contents = ( nextBlocks: Block[] ) =>
		nextBlocks.map( ( block ) => block.attributes.content );

	beforeEach( () => {
		docA = new Y.Doc();
		docB = new Y.Doc();
		blocks = [
			createParagraph( 'a', 'Apples are red.' ),
			createParagraph( 'b', 'Bananas are yellow.' ),
			createParagraph( 'c', 'Cherries are small.' ),
			createParagraph( 'd', 'Dates are sweet.' ),
			createParagraph( 'e', 'Elderberries are dark.' ),
			createParagraph( 'f', 'Figs are soft.' ),
		];
		mergeCrdtBlocks( docA.getArray< YBlock >( 'blocks' ), blocks, null );
		sync( docA, docB );
		undoManagerA = new Y.UndoManager( docA.getArray( 'blocks' ), {
			trackedOrigins: new Set( [ LOCAL_EDITOR_ORIGIN ] ),
		} );
		// Peer B has an undo manager too, as in the editor.
		new Y.UndoManager( docB.getArray( 'blocks' ), {
			trackedOrigins: new Set( [ LOCAL_EDITOR_ORIGIN ] ),
		} );
	} );

	afterEach( () => {
		docA.destroy();
		docB.destroy();
	} );

	it( 'keeps text that one person types into a block while another person moves it', () => {
		const moved = moveBlock( blocks, 0, 4 );

		// At the same moment: A moves the first paragraph down, B types at
		// its end.
		edit( docA, moved );
		edit( docB, setContent( blocks, 'a', 'Apples are red. Typed here.' ) );
		syncBoth();

		const expected = contents(
			setContent( moved, 'a', 'Apples are red. Typed here.' )
		);
		expect( textsOf( docA ) ).toEqual( expected );
		expect( textsOf( docB ) ).toEqual( expected );
		// The carried-over text is not a step in A's undo history.
		expect( undoManagerA.undoStack ).toHaveLength( 1 );
	} );

	it( 'keeps formatting that one person adds to a block while another person moves it', () => {
		const moved = moveBlock( blocks, 0, 4 );
		const typed = 'Apples are <strong>red</strong>. Now.';

		edit( docA, moved );
		edit( docB, setContent( blocks, 'a', typed ) );
		syncBoth();

		expect( textsOf( docA ) ).toEqual(
			contents( setContent( moved, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it( 'carries text over once, on the peer that moved the block, and a third peer gets the same result', () => {
		const docC = new Y.Doc();
		sync( docA, docC );
		const repairs = new Map< Y.Doc, number >();

		for ( const doc of [ docA, docB, docC ] ) {
			doc.on( 'afterTransaction', ( transaction: Y.Transaction ) => {
				if ( LOCAL_REPAIR_ORIGIN === transaction.origin ) {
					repairs.set( doc, ( repairs.get( doc ) ?? 0 ) + 1 );
				}
			} );
		}

		const moved = moveBlock( blocks, 0, 4 );
		edit( docA, moved );
		edit( docB, setContent( blocks, 'a', 'Apples are red. Typed here.' ) );
		// C gets B's text before A's move, the other way round from A.
		sync( docB, docC );
		syncBoth();
		sync( docA, docC );
		sync( docC, docA );
		sync( docA, docB );

		const expected = contents(
			setContent( moved, 'a', 'Apples are red. Typed here.' )
		);
		expect( textsOf( docA ) ).toEqual( expected );
		expect( textsOf( docB ) ).toEqual( expected );
		expect( textsOf( docC ) ).toEqual( expected );
		expect( [ ...repairs ] ).toEqual( [ [ docA, 1 ] ] );

		docC.destroy();
	} );

	it( 'removes the mover’s own text but keeps the other person’s when a move and typing in one undo step are undone', () => {
		const moved = moveBlock( blocks, 0, 4 );

		// One undo step: A moves the paragraph and types into it.
		edit( docA, moved );
		edit( docA, setContent( moved, 'a', 'Apples are red. By A.' ) );
		sync( docA, docB );
		edit( docB, setContent( moved, 'a', 'By B. Apples are red. By A.' ) );
		sync( docB, docA );

		undoManagerA.undo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( blocks, 'a', 'By B. Apples are red.' ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it( 'does not place text in a guessed spot when the moved block was not kept by an undo manager', () => {
		undoManagerA.destroy();
		const moved = moveBlock( blocks, 0, 4 );

		edit( docA, moved );
		edit( docB, setContent( blocks, 'a', 'Apples are very red.' ) );
		syncBoth();

		// As without this fix: the text is lost, but nothing is misplaced.
		expect( textsOf( docA ) ).toEqual( contents( moved ) );
		expect( textsOf( docB ) ).toEqual( contents( moved ) );
	} );

	it( 'places text typed in several steps into a moving block where it was typed, next to the mover’s own edits', () => {
		const moved = moveBlock( blocks, 0, 4 );

		edit( docA, moved );
		// A types into the moved paragraph before B's text arrives.
		edit( docA, setContent( moved, 'a', 'Apples are red. Moved.' ) );
		edit( docB, setContent( blocks, 'a', 'Apples are vred.' ) );
		sync( docB, docA );
		edit( docB, setContent( blocks, 'a', 'Apples are very red.' ) );
		syncBoth();

		const expected = contents(
			setContent( moved, 'a', 'Apples are very red. Moved.' )
		);
		expect( textsOf( docA ) ).toEqual( expected );
		expect( textsOf( docB ) ).toEqual( expected );
	} );

	it( 'keeps text typed into an inner block of a moving group', () => {
		const grouped = [
			{
				clientId: 'g',
				name: 'core/group',
				isValid: true,
				attributes: {},
				innerBlocks: [ createParagraph( 'inner', 'Inner text.' ) ],
			},
			...blocks.slice( 1 ),
		];
		edit( docA, grouped );
		sync( docA, docB );

		const moved = moveBlock( grouped, 0, 3 );
		edit( docA, moved );
		edit( docB, setContent( grouped, 'inner', 'Inner text. Typed here.' ) );
		syncBoth();

		for ( const doc of [ docA, docB ] ) {
			const group = doc.getArray< YBlock >( 'blocks' ).get( 3 );
			expect( group.get( 'clientId' ) ).toBe( 'g' );
			expect(
				getTexts( group.get( 'innerBlocks' ) as Y.Array< YBlock > )
			).toEqual( [ 'Inner text. Typed here.' ] );
		}
	} );

	it( 'keeps an attribute that one person sets on a block while another person moves it', () => {
		const moved = moveBlock( blocks, 0, 4 );
		const dropCapOf = ( doc: Y.Doc, index: number ) =>
			doc
				.getArray< YBlock >( 'blocks' )
				.get( index )
				.get( 'attributes' )
				?.get( 'dropCap' );

		edit( docA, moved );
		edit(
			docB,
			blocks.map( ( block ) =>
				'a' === block.clientId
					? {
							...block,
							attributes: { ...block.attributes, dropCap: true },
						}
					: block
			)
		);
		syncBoth();

		expect( textsOf( docA ) ).toEqual( contents( moved ) );
		expect( dropCapOf( docA, 4 ) ).toBe( true );
		expect( dropCapOf( docB, 4 ) ).toBe( true );
	} );

	it( 'keeps the mover’s own value when both people set the same attribute while the block moves', () => {
		const withDropCap = ( list: Block[], dropCap: boolean ) =>
			list.map( ( block ) =>
				'a' === block.clientId
					? { ...block, attributes: { ...block.attributes, dropCap } }
					: block
			);
		const moved = moveBlock( blocks, 0, 4 );

		edit( docA, moved );
		edit( docA, withDropCap( moved, true ) );
		edit( docB, withDropCap( blocks, false ) );
		syncBoth();

		for ( const doc of [ docA, docB ] ) {
			expect(
				doc
					.getArray< YBlock >( 'blocks' )
					.get( 4 )
					.get( 'attributes' )
					?.get( 'dropCap' )
			).toBe( true );
		}
	} );

	it( 'keeps text typed into a block that is moved out of a group', () => {
		const inner = createParagraph( 'inner', 'Inner text.' );
		const group = {
			clientId: 'g',
			name: 'core/group',
			isValid: true,
			attributes: {},
			innerBlocks: [ inner ],
		};
		const grouped = [ group, ...blocks.slice( 1 ) ];
		edit( docA, grouped );
		sync( docA, docB );

		// A drags the paragraph out of the group, B types into it.
		edit( docA, [
			{ ...group, innerBlocks: [] },
			inner,
			...blocks.slice( 1 ),
		] );
		edit( docB, setContent( grouped, 'inner', 'Inner text. Typed here.' ) );
		syncBoth();

		for ( const doc of [ docA, docB ] ) {
			const movedOut = doc.getArray< YBlock >( 'blocks' ).get( 1 );
			expect( movedOut.get( 'clientId' ) ).toBe( 'inner' );
			expect( String( getYText( movedOut ) ) ).toBe(
				'Inner text. Typed here.'
			);
		}
	} );

	it( 'keeps an attribute another person set on a moved block when the move is undone', () => {
		const moved = moveBlock( blocks, 0, 4 );

		edit( docA, moved );
		sync( docA, docB );
		edit(
			docB,
			moved.map( ( block ) =>
				'a' === block.clientId
					? {
							...block,
							attributes: { ...block.attributes, dropCap: true },
						}
					: block
			)
		);
		sync( docB, docA );

		undoManagerA.undo();
		syncBoth();
		for ( const doc of [ docA, docB ] ) {
			const first = doc.getArray< YBlock >( 'blocks' ).get( 0 );
			expect( first.get( 'clientId' ) ).toBe( 'a' );
			expect( first.get( 'attributes' )?.get( 'dropCap' ) ).toBe( true );
		}
	} );

	it( 'keeps text another person typed into a moved block when the move is undone and redone', () => {
		const moved = moveBlock( blocks, 0, 4 );
		const typed = 'Apples are red. Typed here.';

		edit( docA, moved );
		sync( docA, docB );
		edit( docB, setContent( moved, 'a', typed ) );
		sync( docB, docA );

		undoManagerA.undo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( blocks, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );

		undoManagerA.redo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( moved, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );

		undoManagerA.undo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( blocks, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it( 'keeps text another person typed into a block moved twice once when both moves are undone after a redo', () => {
		const movedOnce = moveBlock( blocks, 0, 2 );
		const movedTwice = moveBlock( movedOnce, 2, 4 );
		const typed = 'Apples are red. Typed here.';

		// Two undo steps, as when A moves the paragraph down twice.
		edit( docA, movedOnce );
		undoManagerA.stopCapturing();
		edit( docA, movedTwice );
		sync( docA, docB );
		edit( docB, setContent( movedTwice, 'a', typed ) );
		sync( docB, docA );

		// Undo and redo make new copies of the paragraph's text, which a
		// later undo must recognize as its own.
		undoManagerA.undo();
		undoManagerA.redo();
		undoManagerA.undo();
		undoManagerA.undo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( blocks, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it( 'keeps text another person typed after an undo of a move when the move is redone', () => {
		const moved = moveBlock( blocks, 0, 4 );
		const typed = 'Apples are red. After the undo.';

		edit( docA, moved );
		sync( docA, docB );
		undoManagerA.undo();
		sync( docA, docB );
		edit( docB, setContent( blocks, 'a', typed ) );
		sync( docB, docA );

		undoManagerA.redo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( moved, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it( 'keeps text typed while a block moved when the move is undone', () => {
		const moved = moveBlock( blocks, 0, 4 );
		const typed = 'Apples are red. Typed here.';

		edit( docA, moved );
		edit( docB, setContent( blocks, 'a', typed ) );
		syncBoth();

		undoManagerA.undo();
		syncBoth();
		expect( textsOf( docA ) ).toEqual(
			contents( setContent( blocks, 'a', typed ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it( 'keeps one copy of a block that two people move at the same moment', () => {
		edit( docA, moveBlock( blocks, 0, 4 ) );
		edit( docB, moveBlock( blocks, 0, 2 ) );
		syncBoth();

		// The first copy in the list stays.
		expect( textsOf( docA ) ).toEqual(
			contents( moveBlock( blocks, 0, 2 ) )
		);
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );

	it.each( [ 'A', 'B' ] )(
		'keeps text typed into the copy of a block that two people moved at the same moment when that copy is removed (%s types)',
		( typist ) => {
			const [ mover, typing ] =
				'A' === typist ? [ docB, docA ] : [ docA, docB ];
			const moved = moveBlock( blocks, 0, 4 );
			const typed = 'Apples are red. Typed here.';

			edit( docA, moved );
			edit( docB, moved );
			// The other peer gets the typist's move first and removes one of
			// the equal copies, which is the typist's copy in one of the
			// two orders.
			sync( typing, mover );
			// The typist types into its copy before the other move arrives.
			edit( typing, setContent( moved, 'a', typed ) );
			// The provider sends each update as it is made, so the typing
			// goes out before the removal comes in.
			sync( typing, mover );
			syncBoth();

			expect( textsOf( docA ) ).toEqual(
				contents( setContent( moved, 'a', typed ) )
			);
			expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
		}
	);

	it( 'still keeps text typed into a moving block when a peer stored something other than a block in the list', () => {
		const moved = moveBlock( blocks, 0, 4 );
		const typed = 'Apples are red. Typed here.';

		edit( docA, moved );
		edit( docB, setContent( blocks, 'a', typed ) );
		docB.getArray< unknown >( 'blocks' ).insert( 0, [ null ] );

		sync( docB, docA );

		expect(
			String( getYText( docA.getArray< YBlock >( 'blocks' ).get( 5 ) ) )
		).toBe( typed );
	} );

	it( 'still removes an entry that is not a block from the list when a block moves', () => {
		docA.getArray< unknown >( 'blocks' ).insert( 0, [ 'not a block' ] );

		edit( docA, moveBlock( blocks, 0, 4 ) );

		expect( textsOf( docA ) ).toEqual(
			contents( moveBlock( blocks, 0, 4 ) )
		);
	} );

	it( 'does not remove a copy of a block that two people move at the same moment when the copies differ', () => {
		const typed = 'Apples are red. Typed here.';
		const movedByB = setContent( moveBlock( blocks, 0, 2 ), 'a', typed );

		edit( docA, moveBlock( blocks, 0, 4 ) );
		edit( docB, movedByB );
		syncBoth();

		// A's copy lands after the block it followed when A moved it.
		const expected = contents( movedByB );
		expected.splice( 5, 0, 'Apples are red.' );
		expect( textsOf( docA ) ).toEqual( expected );
		expect( textsOf( docB ) ).toEqual( textsOf( docA ) );
	} );
} );
