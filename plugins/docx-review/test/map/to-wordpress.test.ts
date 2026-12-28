import { strict as assert } from 'node:assert';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
// The core has no build step, so its tests run in Node alone.
import { describe, it } from 'node:test';
import {
	hashBlock,
	parseBlocks,
	serializeBlocks,
	walkBlocks,
} from '../../src/core/blocks.ts';
import { parseRichText, serializeRichText } from '../../src/core/html.ts';
import { outlineOf } from '../../src/core/outline.ts';
import { readDocx } from '../../src/core/read.ts';
import {
	outlineOfContent,
	resolve,
	resolveAll,
} from '../../src/core/resolve.ts';
import { remapNoteIds, toWordPress } from '../../src/core/to-wordpress.ts';
import type {
	DocxDocument,
	Table,
	WordPressImport,
	DocBlock,
} from '../../src/core/types.ts';
import { compareOutlines } from '../../tools/compare.ts';
import {
	change,
	doc,
	footnote,
	item,
	nestedChanges,
	paragraph,
	table,
	text,
} from './fixtures.ts';

const DECISIONS = [ 'accept', 'reject' ] as const;

// Both decisions give the text and structure the document itself has.
function assertOutlines( source: DocxDocument ): WordPressImport {
	const imported = toWordPress( source );
	for ( const decision of DECISIONS ) {
		const decided = resolve(
			imported,
			Object.fromEntries(
				imported.notes
					.filter( ( { kind } ) => kind === 'suggestion' )
					.map( ( { id } ) => [ id, decision ] )
			)
		);
		assert.doesNotMatch(
			decided.content,
			/wp-suggestion-|"suggestion":/,
			`${ decision }: nothing is left to decide`
		);
		assert.deepEqual(
			compareOutlines(
				outlineOf( source, decision ),
				outlineOfContent( decided.content, decided.footnotes )
			).failures,
			[],
			decision
		);
	}
	return imported;
}

const types = ( { content }: WordPressImport ) =>
	[ ...content.matchAll( /"type":"(pending-[a-z]+)"/g ) ].map(
		( [ , type ] ) => type
	);

describe( 'inline changes', () => {
	it( 'writes marks in the canonical order', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [
						'a',
						text( 'b', [ 'r1' ] ),
						text( 'c', [ 'r1', 'r2' ] ),
						text(
							'd',
							[ 'r3' ],
							{ bold: true },
							{
								formatChange: { change: 'r4', before: {} },
							}
						),
					] ),
				],
				[
					change( 'r1', 'insert' ),
					change( 'r2', 'delete', 'Bob' ),
					change( 'r3', 'delete' ),
					change( 'r4', 'format', 'Bob' ),
				]
			)
		);
		assert.ok(
			imported.content.includes(
				'<p>a<mark data-suggestion-id="1" data-suggestion-type="add" data-author="9000000000001" class="wp-suggestion-add">b<mark data-suggestion-id="2" data-suggestion-type="del" data-author="9000000000002" class="wp-suggestion-del">c</mark></mark><mark data-suggestion-id="4" data-suggestion-type="format" data-author="9000000000002" class="wp-suggestion-format"><mark data-suggestion-id="3" data-suggestion-type="del" data-author="9000000000001" class="wp-suggestion-del"><strong>d</strong></mark></mark></p>'
			),
			imported.content
		);
		assert.deepEqual( imported.notes[ 3 ].payload!.operations, [
			{
				type: 'inline-suggestion',
				attribute: 'content',
				suggestionType: 'format',
				delta: [
					{
						offset: 0,
						length: 1,
						added: [ { type: 'core/bold' } ],
						removed: [],
					},
				],
				beforeHTML: 'd',
				afterHTML: '<strong>d</strong>',
			},
		] );
	} );

	it( 'gives the old formatting back on reject', () => {
		const imported = toWordPress(
			doc(
				[
					paragraph( [
						text(
							'x',
							[],
							{ color: 'ff0000', italic: true },
							{
								formatChange: {
									change: 'r1',
									before: { underline: true, italic: true },
								},
							}
						),
					] ),
				],
				[ change( 'r1', 'format' ) ]
			)
		);
		assert.match(
			resolveAll( imported, 'reject' ),
			/<p><em><span style="text-decoration: underline">x<\/span><\/em><\/p>/
		);
		assert.match(
			resolveAll( imported, 'accept' ),
			/<p><em><mark style="background-color:transparent;color:#ff0000" class="has-inline-color">x<\/mark><\/em><\/p>/
		);
	} );

	it( 'reports a change with nothing to show', () => {
		const imported = toWordPress(
			doc(
				[
					paragraph( [
						'x',
						{
							type: 'break',
							kind: 'column',
							changes: [ 'r1' ],
							format: {},
							comments: [],
						},
					] ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		assert.deepEqual( imported.notes, [] );
		assert.deepEqual(
			imported.losses.map( ( { code } ) => code ),
			[ 'page-break', 'hidden-change' ]
		);
	} );
} );

describe( 'paragraphs', () => {
	const inserted = [ change( 'r1', 'insert' ) ];
	const deleted = [ change( 'r1', 'delete' ) ];

	it( 'inserts and removes whole paragraphs', () => {
		for ( const changes of [ inserted, deleted ] ) {
			const imported = assertOutlines(
				doc(
					[
						paragraph( [ 'one' ] ),
						paragraph( [ text( 'two', [ 'r1' ] ) ], {
							mark: [ 'r1' ],
						} ),
						paragraph( [ 'three' ] ),
					],
					changes
				)
			);
			assert.equal( types( imported ).length, 1 );
			assert.doesNotMatch( imported.content, /groupId/ );
		}
	} );

	it( 'keeps the first paragraph when a new one was typed after it', () => {
		// Word marks the end of "one" as new and gives its mark to "two".
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ 'one' ], { mark: [ 'r1' ] } ),
					paragraph( [ text( 'two', [ 'r1' ] ) ] ),
				],
				inserted
			)
		);
		assert.deepEqual( types( imported ), [ 'pending-insert' ] );
	} );

	it( 'replaces paragraphs that split, merge or change kind', () => {
		const split = assertOutlines(
			doc(
				[
					paragraph( [ 'one ' ], { mark: [ 'r1' ] } ),
					paragraph( [ 'two' ] ),
				],
				inserted
			)
		);
		assert.deepEqual( types( split ), [
			'pending-remove',
			'pending-insert',
			'pending-insert',
		] );
		assert.equal( split.content.match( /"groupId":"gr1"/g )!.length, 3 );
		// One of them decides all.
		assert.equal( resolve( split, { 2: 'accept' } ).notes.length, 0 );

		// The joined paragraph is what the second one was.
		const merge = assertOutlines(
			doc(
				[
					paragraph( [ 'one ' ], { mark: [ 'r1' ] } ),
					paragraph( [ 'two' ], { format: { heading: 2 } } ),
				],
				deleted
			)
		);
		assert.match( resolveAll( merge, 'accept' ), /<h2[^>]*>one two<\/h2>/ );

		assertOutlines(
			doc(
				[
					paragraph( [ 'title' ], {
						format: { heading: 1 },
						formatChange: { change: 'r1', before: {} },
					} ),
				],
				[ change( 'r1', 'paragraph-format' ) ]
			)
		);
	} );

	it( 'keeps the order of new paragraphs inside a split', () => {
		assertOutlines(
			doc(
				[
					paragraph( [ 'one' ], { mark: [ 'r1' ] } ),
					paragraph( [ text( 'two', [ 'r1' ] ) ], {
						mark: [ 'r1' ],
					} ),
					paragraph( [ text( 'three', [ 'r1' ] ) ], {
						mark: [ 'r1' ],
					} ),
					paragraph( [ 'four' ] ),
				],
				inserted
			)
		);
	} );

	it( 'nests the removal of a paragraph that is itself new', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ text( 'x', [ 'r1', 'r2' ] ) ], {
						mark: [ 'r1', 'r2' ],
					} ),
					paragraph( [ 'y' ] ),
				],
				[ change( 'r1', 'insert' ), change( 'r2', 'delete', 'Bob' ) ]
			)
		);
		assert.deepEqual( types( imported ), [
			'pending-insert',
			'pending-remove',
		] );
	} );

	it( 'suggests heading levels and alignment as attributes', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ 'title' ], {
						format: { heading: 3, align: 'center' },
						formatChange: {
							change: 'r1',
							before: { heading: 2 },
						},
					} ),
				],
				[ change( 'r1', 'paragraph-format' ) ]
			)
		);
		assert.deepEqual( types( imported ), [ 'pending-attributes' ] );
		assert.match(
			resolveAll( imported, 'accept' ),
			/<h3 class="wp-block-heading has-text-align-center">/
		);
	} );

	it( 'decides both ends of a move together', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ text( 'moved', [ 'r1' ] ) ], {
						mark: [ 'r1' ],
					} ),
					paragraph( [ 'stays' ] ),
					paragraph( [ text( 'moved', [ 'r2' ] ) ], {
						mark: [ 'r2' ],
					} ),
					paragraph( [ 'end' ] ),
				],
				[
					change( 'r1', 'move-from', 'Ann', { moveName: 'm' } ),
					change( 'r2', 'move-to', 'Ann', { moveName: 'm' } ),
				]
			)
		);
		assert.equal( resolve( imported, { 1: 'reject' } ).notes.length, 0 );
	} );
} );

describe( 'changes inside a split or merge', () => {
	const source = nestedChanges();
	// The changes the content still asks about.
	const openIn = ( { content, notes }: WordPressImport ) =>
		new Set(
			notes
				.filter( ( { id } ) =>
					new RegExp(
						`data-suggestion-id="${ id }"|"commentId":${ id }\\b`
					).test( content )
				)
				.flatMap( ( { word } ) => word.changeIds! )
		);
	const noteOf = ( { notes }: WordPressImport, id: string ) =>
		notes.find( ( { word } ) => word.changeIds!.includes( id ) )!.id;

	it( 'stay open when only the split or merge is decided', () => {
		const imported = assertOutlines( source );
		for ( const [ split, others ] of [
			[ 'r3', [ 'r1', 'r2', 'r4' ] ],
			[ 'r6', [ 'r5', 'r7' ] ],
		] as const ) {
			for ( const decision of DECISIONS ) {
				const next = resolve( imported, {
					[ noteOf( imported, split ) ]: decision,
				} );
				const open = openIn( next );
				assert.equal( open.has( split ), false );
				others.forEach( ( id ) =>
					assert.ok(
						open.has( id ),
						`${ split } ${ decision } ${ id }`
					)
				);
				// No note is left without its mark.
				assert.equal(
					next.notes.length,
					new Set(
						[
							...next.content.matchAll(
								/data-suggestion-id="(\d+)"|"commentId":(\d+)/g
							),
						].map( ( [ , a, b ] ) => a ?? b )
					).size
				);
			}
		}
	} );

	it( 'are linked in every version, and to nothing else', () => {
		const { notes } = toWordPress( source, { importId: 'one' } );
		const links = new Map< string, string[] >();
		for ( const { payload, word } of notes ) {
			const link = payload!.copyOf;
			assert.ok( ! link || /^[A-Za-z0-9_-]{1,64}$/.test( link ), link );
			for ( const id of word.changeIds! ) {
				links.set( id, [ ...( links.get( id ) ?? [] ), link ?? '' ] );
			}
		}
		const nested = [ 'r1', 'r2', 'r4', 'r5', 'r7' ].map( ( id ) =>
			links.get( id )
		);
		nested.forEach( ( [ first, ...others ]: any ) => {
			assert.ok( first.startsWith( 'cone-' ) );
			assert.deepEqual( others, [ first ] );
		} );
		assert.equal( new Set( nested.flat() ).size, nested.length );
		for ( const id of [ 'r3', 'r6' ] ) {
			assert.deepEqual( [ ...new Set( links.get( id ) ) ], [ '' ] );
		}
		const other = toWordPress( source, { importId: 'two' } );
		assert.ok(
			other.notes.every(
				( { payload } ) => ! payload!.copyOf?.startsWith( 'cone-' )
			)
		);
	} );

	it( 'are decided in every version at once, without the split', () => {
		const imported = toWordPress( source );
		const all = new Set( Object.keys( source.changes ) );
		for ( const id of [ 'r1', 'r2', 'r4', 'r5', 'r7' ] ) {
			const copies = imported.notes.filter( ( { word } ) =>
				word.changeIds!.includes( id )
			);
			for ( const decision of DECISIONS ) {
				const [ first, second ] = copies.map( ( note ) =>
					resolve( imported, { [ note.id ]: decision } )
				);
				assert.equal( first.content, second.content );
				assert.deepEqual(
					openIn( first ),
					new Set( [ ...all ].filter( ( other ) => other !== id ) )
				);
			}
		}
	} );

	it( 'are not linked when they are in different text', () => {
		const { notes } = toWordPress(
			doc(
				[
					paragraph( [ 'a ', text( 'b', [ 'r1' ] ) ] ),
					paragraph( [ text( 'c', [ 'r1' ] ), ' d' ] ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		assert.equal( notes.length, 2 );
		assert.ok( notes.every( ( { payload } ) => ! payload!.copyOf ) );
	} );

	it( 'keep their author, date and Word change in each copy', () => {
		const { notes } = toWordPress( source );
		for ( const id of [ 'r1', 'r2', 'r4', 'r5', 'r7' ] ) {
			const copies = notes.filter( ( { word } ) =>
				word.changeIds!.includes( id )
			);
			assert.equal( copies.length, 2 );
			for ( const note of copies ) {
				assert.equal( note.author, source.changes[ id ].author );
				assert.equal( note.date, source.changes[ id ].date );
				assert.deepEqual( note.word.changeIds, [ id ] );
			}
		}
	} );

	it( 'give the text each combination of decisions has in Word', () => {
		let next = toWordPress( source );
		for ( const [ id, decision ] of [
			[ 'r3', 'accept' ],
			[ 'r1', 'reject' ],
			[ 'r2', 'accept' ],
			[ 'r6', 'reject' ],
			[ 'r5', 'accept' ],
			[ 'r7', 'reject' ],
			[ 'r4', 'accept' ],
		] as const ) {
			next = resolve( next, { [ noteOf( next, id ) ]: decision } );
		}
		assert.deepEqual( next.notes, [] );
		assert.deepEqual(
			outlineOfContent( next.content ).nodes.map( ( node ) =>
				( node as { text: string } ).text.trim()
			),
			[ 'one old new', 'two bold', 'three', 'four' ]
		);
	} );

	it( 'by another person stay when an added paragraph is rejected', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph(
						[ text( 'a', [ 'r1' ] ), text( 'b', [ 'r2' ] ) ],
						{ mark: [ 'r1' ] }
					),
					paragraph( [ 'c' ] ),
				],
				[ change( 'r1', 'insert' ), change( 'r2', 'insert', 'Bob' ) ]
			)
		);
		const next = resolve( imported, {
			[ imported.notes.find(
				( { word } ) => word.changeIds![ 0 ] === 'r1'
			)!.id ]: 'reject',
		} );
		assert.deepEqual( [ ...openIn( next ) ], [ 'r2' ] );
		assert.deepEqual(
			outlineOfContent( resolveAll( next, 'accept' ) ).nodes.map(
				( node ) => ( node as { text: string } ).text.trim()
			),
			[ 'bc' ]
		);
	} );

	it( 'stay open in a removed paragraph that is kept', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ 'x' ] ),
					paragraph(
						[ text( 'a', [ 'r1' ] ), text( 'b', [ 'r2', 'r1' ] ) ],
						{ mark: [ 'r1' ] }
					),
					paragraph( [ 'c' ] ),
				],
				[ change( 'r1', 'delete' ), change( 'r2', 'insert', 'Bob' ) ]
			)
		);
		const next = resolve( imported, {
			[ imported.notes.find(
				( { word } ) => word.changeIds![ 0 ] === 'r1'
			)!.id ]: 'reject',
		} );
		assert.deepEqual( [ ...openIn( next ) ], [ 'r2' ] );
	} );
} );

describe( 'lists', () => {
	it( 'keeps items below a removed parent', () => {
		assertOutlines(
			doc(
				[
					item( 0, [ 'a' ] ),
					item( 0, [ text( 'b', [ 'r1' ] ) ], { mark: [ 'r1' ] } ),
					item( 1, [ 'c' ] ),
					item( 0, [ 'd' ] ),
				],
				[ change( 'r1', 'delete' ) ]
			)
		);
	} );

	it( 'leaves no empty list behind', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ 'a' ] ),
					item( 0, [ text( 'b', [ 'r1' ] ) ], { mark: [ 'r1' ] } ),
					item( 1, [ text( 'c', [ 'r2' ] ) ], { mark: [ 'r2' ] } ),
					paragraph( [ 'd' ] ),
				],
				[ change( 'r1', 'insert' ), change( 'r2', 'insert', 'Bob' ) ]
			)
		);
		assert.doesNotMatch( resolveAll( imported, 'reject' ), /wp:list/ );
	} );

	const spacersIn = ( content: string ) =>
		content.split( '"spacer":true' ).length - 1;

	it( 'fills a level that is skipped with a spacer', () => {
		const { content, losses } = assertOutlines(
			doc( [
				item( 1, [ 'above all' ] ),
				item( 0, [ 'a' ] ),
				item( 3, [ 'b' ] ),
				item( 0, [ 'c' ] ),
			] )
		);
		assert.equal( spacersIn( content ), 3 );
		assert.match(
			content,
			/<ol style="list-style-type:none" class="wp-block-list"><!-- wp:list-item {"metadata":{"docx":{"spacer":true}}} -->\n<li><!-- wp:list -->/
		);
		assert.deepEqual( losses, [] );
	} );

	const numbered = ( level: number, name: string, start?: number ) =>
		item( level, [ name ], {
			format: { list: { ordered: true, level, numId: '1', start } },
		} );

	it( 'starts another list where a spacer would hide a marker', () => {
		const { content, losses } = assertOutlines(
			doc( [
				numbered( 0, 'a', 1 ),
				numbered( 0, 'b', 2 ),
				numbered( 2, 'c', 1 ),
				numbered( 1, 'd', 1 ),
				numbered( 1, 'e', 2 ),
				numbered( 0, 'f', 3 ),
				numbered( 0, 'g', 4 ),
			] )
		);
		assert.deepEqual( losses, [] );
		const lists = parseBlocks( content ).filter( ( { name } ) => name );
		assert.deepEqual(
			lists.map( ( { attrs } ) => attrs ),
			[
				{ style: { bottom: '0' } },
				{ type: 'none', style: { top: '0', bottom: '0' } },
				{ start: 3, style: { top: '0' } },
			].map( ( { style, ...attrs } ) => ( {
				style: { spacing: { margin: style } },
				ordered: true,
				...attrs,
			} ) )
		);
		assert.match( content, /<ol start="3" style="margin-top:0"/ );
	} );

	it( 'keeps the levels where the next number is still to decide', () => {
		const imported = toWordPress(
			doc(
				[
					numbered( 0, 'z', 1 ),
					{
						...numbered( 0, 'a', 2 ),
						inlines: [ text( 'a', [ 'r1' ] ) ],
						markChanges: [ 'r1' ],
					},
					numbered( 0, 'b', 3 ),
					numbered( 2, 'c', 1 ),
					numbered( 1, 'd', 1 ),
					numbered( 0, 'e', 4 ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		assert.deepEqual( imported.losses, [] );
		// The last item is in a list of its own: 3 without "a", 4 with it.
		for ( const [ decision, number ] of [
			[ 'reject', 3 ],
			[ 'accept', 4 ],
		] as const ) {
			const content = resolveAll( imported, decision );
			assert.equal( spacersIn( content ), 2 );
			assert.equal(
				parseBlocks( content )
					.filter( ( { name } ) => name === 'core/list' )
					.at( -1 )!.attrs.start,
				number
			);
		}
	} );

	it( 'numbers each copy of a list for the state it stands for', () => {
		const imported = toWordPress(
			doc(
				[
					{ ...numbered( 0, 'a', 1 ), markChanges: [ 'r1' ] },
					numbered( 0, 'b', 2 ),
					numbered( 1, 'c', 1 ),
					paragraph( [ 'between' ] ),
					numbered( 0, 'd', 3 ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		const starts = ( content: string ) =>
			parseBlocks( content )
				.filter( ( { name } ) => name === 'core/list' )
				.map( ( { attrs } ) => attrs.start ?? 1 );
		assert.deepEqual( starts( imported.content ), [ 1, 1, 2 ] );
		// The last list is the same in both states, but for its number.
		assert.deepEqual( imported.losses, [] );
		for ( const { id } of imported.notes ) {
			assert.deepEqual(
				starts( resolve( imported, { [ id ]: 'accept' } ).content ),
				[ 1, 3 ]
			);
			assert.deepEqual(
				starts( resolve( imported, { [ id ]: 'reject' } ).content ),
				[ 1, 2 ]
			);
		}
	} );

	for ( const [ kind, inTable, starts ] of [
		// The reader counts the item of a removed row too.
		[ 'insert', [ 1, 2 ], [ 2, 3 ] ],
		[ 'delete', [ 1, 2 ], [ 3, 2 ] ],
	] as const ) {
		it( `goes on from numbered items in a table: ${ kind }`, () => {
			const rows = table( [
				{ cells: [ 'x' ] },
				{ cells: [ 'y' ], changes: [ 'r1' ] },
			] );
			rows.rows.forEach( ( { cells: [ cell ] }, at ) => {
				cell.blocks = [ numbered( 0, `n${ at }`, inTable[ at ] ) ];
			} );
			const imported = toWordPress(
				doc(
					[ rows, numbered( 0, 'below', 3 ) ],
					[
						change(
							'r1',
							kind === 'insert' ? 'row-insert' : 'row-delete'
						),
					]
				)
			);
			assert.ok(
				imported.losses.every(
					( { code } ) => code !== 'open-list-number'
				)
			);
			assert.deepEqual(
				( [ 'reject', 'accept' ] as const ).map(
					( decision ) =>
						parseBlocks( resolveAll( imported, decision ) ).find(
							( { name } ) => name === 'core/list'
						)!.attrs.start
				),
				starts
			);
		} );
	}

	for ( const kind of [ 'insert', 'delete' ] as const ) {
		it( `numbers a list that goes on after a heading: ${ kind }`, () => {
			const startsOf = ( last: DocBlock, numId?: string ) => {
				const imported = toWordPress(
					doc(
						[
							numbered( 0, 'a', 1 ),
							paragraph( [ text( 'title', [ 'r1' ] ) ], {
								mark: [ 'r1' ],
								format: {
									heading: 2,
									// The reader does not count a removed one.
									...( numId && {
										hiddenList: {
											ordered: true,
											level: 0,
											numId,
											...( kind === 'insert' && {
												start: numId === '1' ? 2 : 1,
											} ),
										},
									} ),
								},
							} ),
							last,
						],
						[ change( 'r1', kind ) ]
					)
				);
				assert.deepEqual( imported.losses, [] );
				return ( [ 'reject', 'accept' ] as const ).map(
					( decision ) =>
						parseBlocks( resolveAll( imported, decision ) )
							.filter( ( { name } ) => name === 'core/list' )
							.at( -1 )!.attrs.start ?? 1
				);
			};
			const next = numbered( 0, 'b', kind === 'insert' ? 3 : 2 );
			assert.deepEqual(
				startsOf( next, '1' ),
				kind === 'insert' ? [ 2, 3 ] : [ 3, 2 ]
			);
			// A list that starts again does not depend on it, nor does one
			// after a heading without a number, or with one of another list.
			assert.deepEqual(
				startsOf( numbered( 0, 'b', 1 ), '1' ),
				[ 1, 1 ]
			);
			assert.deepEqual( startsOf( numbered( 0, 'b', 2 ) ), [ 2, 2 ] );
			assert.deepEqual(
				startsOf( numbered( 0, 'b', 2 ), '7' ),
				[ 2, 2 ]
			);
		} );
	}

	it( 'compares each copy of an item with its own level', () => {
		const { losses } = assertOutlines(
			doc(
				[
					item( 0, [ 'a' ] ),
					item( 2, [ 'b' ] ),
					item( 1, [ 'c' ], {
						formatChange: {
							change: 'r1',
							before: {
								list: { ordered: false, level: 0, numId: '1' },
							},
						},
					} ),
				],
				[ change( 'r1', 'paragraph-format' ) ]
			)
		);
		assert.deepEqual( losses, [] );
	} );

	it( 'fills skipped levels in each copy of a replaced list', () => {
		const { content, losses } = assertOutlines(
			doc(
				[
					item( 0, [ 'a' ], { mark: [ 'r1' ] } ),
					item( 0, [ 'b' ] ),
					item( 2, [ 'c' ] ),
					item( 1, [ 'd' ] ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		assert.deepEqual( losses, [] );
		assert.equal( spacersIn( content ), 4 );
	} );

	it( 'keeps each item of a split list to decide on its own', () => {
		const { notes, losses } = assertOutlines(
			doc(
				[
					item( 0, [ 'a' ] ),
					item( 2, [ 'b' ] ),
					item( 1, [ text( 'c', [ 'r1' ] ) ], { mark: [ 'r1' ] } ),
					item( 1, [ 'd' ] ),
					item( 0, [ text( 'e', [ 'r2' ] ) ], { mark: [ 'r2' ] } ),
				],
				[ change( 'r1', 'insert' ), change( 'r2', 'delete' ) ]
			)
		);
		assert.deepEqual( losses, [] );
		assert.deepEqual( notes.map( ( { word } ) => word.changeIds ).sort(), [
			[ 'r1' ],
			[ 'r2' ],
		] );
	} );

	it( 'removes a spacer with an added item, and keeps it otherwise', () => {
		const added = assertOutlines(
			doc(
				[
					item( 0, [ 'a' ] ),
					item( 2, [ text( 'b', [ 'r1' ] ) ], { mark: [ 'r1' ] } ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		assert.equal( spacersIn( resolveAll( added, 'reject' ) ), 0 );
		assert.equal( spacersIn( resolveAll( added, 'accept' ) ), 1 );
		const edited = assertOutlines(
			doc(
				[
					item( 0, [ 'a' ] ),
					item( 2, [ 'b', text( 'c', [ 'r1' ] ) ] ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		assert.equal( spacersIn( resolveAll( edited, 'reject' ) ), 1 );
	} );

	it( 'counts a spacer as an item once it shows', () => {
		const { content } = toWordPress(
			doc( [ item( 0, [ 'a' ] ), item( 2, [ 'b' ] ) ] )
		);
		const spacer = '{"metadata":{"docx":{"spacer":true}}} -->\n<li>';
		const count = ( html: string ) => outlineOfContent( html ).nodes.length;
		assert.equal( count( content ), 2 );
		assert.equal(
			count( content.replace( spacer, `${ spacer }typed` ) ),
			3
		);
		assert.equal(
			count(
				content
					.replace( ',"type":"none"', '' )
					.replace( ' style="list-style-type:none"', '' )
			),
			3
		);
	} );
} );

describe( 'a format change made at another time', () => {
	const formatted = {
		format: { heading: 3 as const },
		formatChange: {
			change: 'r2',
			before: { heading: 2 as const, align: 'center' as const },
		},
	};
	const changes = ( kind: 'insert' | 'delete' ) => [
		change( 'r1', kind ),
		{ ...change( 'r2', 'paragraph-format' ), date: '2021-01-01T00:00:00Z' },
	];
	for ( const kind of [ 'insert', 'delete' ] as const ) {
		it( `is decided apart from the paragraph: ${ kind }`, () => {
			const imported = assertOutlines(
				doc(
					[
						paragraph( [ 'a' ] ),
						paragraph( [ text( 'b', [ 'r1' ] ) ], {
							mark: [ 'r1' ],
							...formatted,
						} ),
						paragraph( [ 'c' ] ),
					],
					changes( kind )
				)
			);
			assert.deepEqual( imported.losses, [] );
			assert.deepEqual(
				imported.notes.map( ( { word } ) => word.changeIds ).sort(),
				[ [ 'r1' ], [ 'r2' ] ]
			);
			const noteOf = ( id: string ) =>
				imported.notes.find(
					( { word } ) => word.changeIds![ 0 ] === id
				)!.id;
			const kept = kind === 'insert' ? 'accept' : 'reject';
			const next = resolve( imported, { [ noteOf( 'r1' ) ]: kept } );
			assert.equal( next.notes.length, 1 );
			assert.match( next.content, /<h2[^>]*>b</ );
			assert.match( resolveAll( next, 'accept' ), /<h3[^>]*>b</ );
		} );
	}

	it( 'is decided apart from a split', () => {
		const imported = assertOutlines(
			doc(
				[
					paragraph( [ 'one ' ], {
						mark: [ 'r1' ],
						format: { heading: 2 },
					} ),
					paragraph( [ 'two' ], formatted ),
				],
				changes( 'insert' )
			)
		);
		assert.deepEqual( imported.losses, [] );
		const formats = imported.notes.filter(
			( { word } ) => word.changeIds![ 0 ] === 'r2'
		);
		assert.equal( formats.length, 2 );
		assert.ok( formats[ 0 ].payload!.copyOf );
		assert.equal(
			formats[ 0 ].payload!.copyOf,
			formats[ 1 ].payload!.copyOf
		);
		assert.ok(
			imported.notes.every( ( { word } ) => word.changeIds!.length === 1 )
		);
	} );
} );

describe( 'pictures browsers cannot show', () => {
	it( 'counts each picture once', () => {
		const picture = {
			...text( '' ),
			type: 'image',
			image: { part: 'word/media/image1.emf' },
		} as unknown as ReturnType< typeof text >;
		const { losses } = toWordPress( doc( [ paragraph( [ picture ] ) ] ) );
		assert.deepEqual(
			losses.map( ( { code, count } ) => [ code, count ] ),
			[ [ 'image-format', 1 ] ]
		);
	} );
} );

describe( 'changes made at different times', () => {
	for ( const [ name, dates ] of [
		[ 'two dates', [ '2020-01-01T10:00:00Z', '2020-01-01T10:01:00Z' ] ],
		[ 'one date', [ '2020-01-01T10:00:00Z', undefined ] ],
	] as const ) {
		it( `decides the text with its paragraph, in notes of their own: ${ name }`, () => {
			const { notes, losses } = assertOutlines(
				doc(
					[
						paragraph( [ 'a' ] ),
						paragraph( [ text( 'b', [ 'r2' ] ) ], {
							mark: [ 'r1' ],
						} ),
						paragraph( [ 'c' ] ),
					],
					[
						{ ...change( 'r1', 'insert' ), date: dates[ 0 ] },
						{ ...change( 'r2', 'insert' ), date: dates[ 1 ] },
					]
				)
			);
			assert.deepEqual(
				notes
					.map( ( { word } ) => [ word.changeIds, word.date ] )
					.sort(),
				[
					[ [ 'r1' ], dates[ 0 ] ],
					[ [ 'r2' ], dates[ 1 ] ],
				]
			);
			assert.deepEqual(
				losses.map( ( { code } ) => code ),
				[ 'combined-marks' ]
			);
			assert.ok( notes[ 0 ].payload!.copyOf );
			assert.equal(
				notes[ 0 ].payload!.copyOf,
				notes[ 1 ].payload!.copyOf
			);
		} );
	}
} );

describe( 'tables', () => {
	it( 'removes a row with the last of the moves that empty it', () => {
		const source = doc(
			[
				table( [
					{
						cells: [
							[ text( 'a', [ 'r1' ] ) ],
							[ text( 'b', [ 'r2' ] ) ],
						],
					},
					{ cells: [ 'c', 'd' ] },
				] ),
			],
			[ change( 'r1', 'move-from' ), change( 'r2', 'move-from' ) ]
		);
		( source.blocks[ 0 ] as Table ).rows[ 0 ].movedBy = [ 'r1', 'r2' ];
		const imported = assertOutlines( source );
		const rows = ( decisions: Record< number, 'accept' > ) =>
			resolve( imported, decisions ).content.split( '<tr>' ).length - 1;
		assert.equal( imported.notes.length, 2 );
		assert.equal( rows( { 1: 'accept' } ), 2 );
		assert.equal( rows( { 2: 'accept' } ), 2 );
		assert.equal( rows( { 1: 'accept', 2: 'accept' } ), 1 );
	} );

	it( 'gives each change its own suggestion', () => {
		const imported = assertOutlines(
			doc(
				[
					table( [
						{ cells: [ 'a', [ text( 'b', [ 'r1' ] ) ] ] },
						{
							cells: [ [ text( 'c', [ 'r3' ] ) ], 'd' ],
							changes: [ 'r2' ],
						},
					] ),
				],
				[
					change( 'r1', 'delete' ),
					change( 'r2', 'row-insert', 'Bob' ),
					change( 'r3', 'insert', 'Bob' ),
				]
			)
		);
		assert.match(
			imported.content,
			/<td><mark data-suggestion-id="2" data-suggestion-type="add" data-author="9000000000002" data-suggestion-scope="row" class="wp-suggestion-add">c<\/mark><\/td>/
		);
		assert.deepEqual(
			imported.notes.map( ( { payload, word } ) => [
				payload!.operations[ 0 ],
				word.changeIds,
			] ),
			[
				[
					{
						type: 'inline-suggestion',
						attribute: 'body.0.cells.1.content',
						suggestionType: 'del',
					},
					[ 'r1' ],
				],
				[
					{
						type: 'inline-suggestion',
						attribute: 'body.1.cells.0.content',
						suggestionType: 'add',
						scope: 'row',
					},
					[ 'r2', 'r3' ],
				],
			]
		);
		assert.deepEqual( imported.losses, [] );
		// Decided one at a time.
		const next = resolve( imported, { 2: 'reject' } );
		assert.equal( next.content.match( /<tr>/g )!.length, 1 );
		assert.equal( next.notes.length, 1 );
	} );

	it( 'decides rows one by one when several people added them', () => {
		const imported = assertOutlines(
			doc(
				[
					table( [
						{ cells: [ 'a' ], changes: [ 'r1' ] },
						{ cells: [ 'b' ], changes: [ 'r2' ] },
					] ),
				],
				[
					change( 'r1', 'row-insert' ),
					change( 'r2', 'row-insert', 'Bob' ),
				]
			)
		);
		assert.deepEqual( types( imported ), [] );
		const next = resolve( imported, { 1: 'reject' } );
		assert.match( next.content, /data-suggestion-id="2"[^>]*>b</ );
	} );

	it( 'marks rows without text', () => {
		const imported = assertOutlines(
			doc(
				[
					table( [
						{ cells: [ 'a', 'b' ] },
						{ cells: [ '', '' ], changes: [ 'r1' ] },
						{ cells: [ '', '' ], changes: [ 'r1', 'r2' ] },
					] ),
				],
				[
					change( 'r1', 'row-insert' ),
					change( 'r2', 'row-delete', 'Bob' ),
				]
			)
		);
		assert.equal( imported.content.match( /\u200B/g )!.length, 2 );
		const accepted = resolveAll( imported, 'accept' );
		assert.equal( accepted.match( /<tr>/g )!.length, 2 );
		assert.doesNotMatch( accepted, /\u200B/ );
		assert.equal(
			resolveAll( imported, 'reject' ).match( /<tr>/g )!.length,
			1
		);
	} );

	it( 'keeps a removed row removable once the text in it was decided', () => {
		const imported = toWordPress(
			doc(
				[
					table( [
						{ cells: [ 'a' ] },
						{
							cells: [ [ text( 'b', [ 'r2' ] ) ] ],
							changes: [ 'r1' ],
						},
					] ),
				],
				[
					change( 'r1', 'row-delete' ),
					change( 'r2', 'insert', 'Bob' ),
				]
			)
		);
		const idOf = ( id: string ) =>
			imported.notes.find( ( { word } ) => word.changeIds![ 0 ] === id )!
				.id;
		const next = resolve( imported, { [ idOf( 'r2' ) ]: 'reject' } );
		assert.equal( next.content.match( /<tr>/g )!.length, 2 );
		assert.equal(
			resolve( next, { [ idOf( 'r1' ) ]: 'accept' } ).content.match(
				/<tr>/g
			)!.length,
			1
		);
	} );

	it( 'tracks the line breaks between the paragraphs of a cell', () => {
		const grid = table( [ { cells: [ 'a' ] } ] );
		const [ cell ] = grid.rows[ 0 ].cells;
		cell.blocks = [
			paragraph( [ 'a' ] ),
			paragraph( [ text( 'b', [ 'r1' ] ) ], { mark: [ 'r1' ] } ),
			paragraph( [ 'c' ], { mark: [ 'r2' ] } ),
			paragraph( [ 'd' ] ),
		];
		const imported = toWordPress(
			doc(
				[ grid ],
				[ change( 'r1', 'insert' ), change( 'r2', 'delete' ) ]
			)
		);
		assert.match(
			resolveAll( imported, 'accept' ),
			/<td>a<br>b<br>cd<\/td>/
		);
		assert.match(
			resolveAll( imported, 'reject' ),
			/<td>a<br>c<br>d<\/td>/
		);
	} );

	it( 'proposes the whole table when a merged cell crosses a change', () => {
		const grid = table( [
			{ cells: [ 'a', 'b' ] },
			{ cells: [ 'c' ], changes: [ 'r1' ] },
			{ cells: [ 'd', 'e' ] },
		] );
		grid.rows[ 0 ].cells[ 0 ].rowSpan = 2;
		grid.rows[ 2 ].cells[ 1 ].blocks = [
			paragraph( [ text( 'e', [ 'r2' ] ) ] ),
		];
		const imported = assertOutlines(
			doc(
				[ grid ],
				[
					change( 'r1', 'row-insert' ),
					change( 'r2', 'insert', 'Bob' ),
				]
			)
		);
		assert.deepEqual( types( imported ), [ 'pending-attributes' ] );
		assert.match(
			imported.losses.find( ( { code } ) => code === 'combined-table' )!
				.message,
			/Ann, Bob/
		);
	} );

	it( 'inserts and removes whole tables', () => {
		for ( const kind of [ 'row-insert', 'row-delete' ] as const ) {
			const imported = assertOutlines(
				doc(
					[
						table( [
							{ cells: [ 'a' ], changes: [ 'r1' ] },
							{ cells: [ 'b' ], changes: [ 'r1' ] },
						] ),
					],
					[ change( 'r1', kind ) ]
				)
			);
			assert.equal( types( imported ).length, 1 );
		}
	} );
} );

describe( 'footnotes and comments', () => {
	const body = ( ...inlines: Array< ReturnType< typeof text > > ) => ( {
		id: '1',
		noteType: 'footnote' as const,
		blocks: [ paragraph( inlines ) ],
	} );

	it( 'replaces the anchor of a footnote with tracked text', () => {
		const imported = assertOutlines(
			doc(
				[ paragraph( [ 'x', footnote( '1' ) ] ) ],
				[ change( 'r1', 'insert' ) ],
				{
					footnotes: [
						body( text( 'old' ), text( ' new', [ 'r1' ] ) ),
					],
				}
			)
		);
		assert.equal( imported.stats.footnotes, 1 );
		assert.equal( imported.footnotes.length, 2 );
		assert.ok(
			imported.losses.some( ( { code } ) => code === 'footnote-numbers' )
		);
		const accepted = resolve( imported, { 1: 'accept' } );
		assert.deepEqual( accepted.footnotes, [
			{ id: 'docx-fn-f1-a', content: 'old new' },
		] );
		assert.match( accepted.content, /id="docx-fn-f1-a-link">1<\/a>/ );
	} );

	it( 'drops the footnotes block with the last footnote', () => {
		const imported = assertOutlines(
			doc(
				[ paragraph( [ 'x', footnote( '1', [ 'r1' ] ) ] ) ],
				[ change( 'r1', 'insert' ) ],
				{ footnotes: [ body( text( 'note' ) ) ] }
			)
		);
		assert.doesNotMatch( resolveAll( imported, 'reject' ), /wp:footnotes/ );
	} );

	it( 'threads replies and marks every paragraph covered', () => {
		const covered = { comments: [ '0', '1' ] };
		const { content, notes } = toWordPress(
			doc(
				[
					paragraph( [ text( 'one', [], {}, covered ) ] ),
					paragraph( [ text( 'two', [], {}, covered ) ] ),
				],
				[],
				{
					comments: [
						{ id: '0', author: 'Ann', text: 'why?' },
						{ id: '1', author: 'Bob', text: 'so', parentId: '0' },
					],
				}
			)
		);
		assert.deepEqual(
			notes.map( ( { id, parent } ) => [ id, parent ] ),
			[
				[ 1, undefined ],
				[ 2, 1 ],
			]
		);
		assert.equal(
			content.match( /<mark data-id="1" class="wp-note">/g )!.length,
			2
		);
	} );
} );

describe( 'other content', () => {
	it( 'says where text is missing', () => {
		const missing = {
			type: 'opaque' as const,
			key: 'body/90',
			element: 'w:altChunk',
			label: 'Embedded file: text missing',
		};
		const { content } = toWordPress( doc( [ missing ] ) );
		assert.match(
			content,
			/<p><small class="docx-placeholder">Embedded file: text missing<\/small><\/p>/
		);
		assert.deepEqual( outlineOfContent( content ).nodes[ 0 ], {
			type: 'paragraph',
			kind: 'p',
			text: '',
		} );
	} );
} );

describe( 'long documents', () => {
	it( 'says how large a file can be', () => {
		const file = readFileSync(
			new URL( '../../trial/sample.docx', import.meta.url )
		);
		assert.throws(
			() => readDocx( new Uint8Array( file ), { maxBytes: 3 * 1024 } ),
			/too large\. Unpacked, it can have up to 0 MB/
		);
	} );

	it( 'has no limit on the number of paragraphs', () => {
		const blocks = Array.from( { length: 150000 }, () =>
			item( 0, [ 'a' ] )
		);
		const imported = toWordPress( doc( blocks ) );
		assert.equal( imported.stats.paragraphs, blocks.length );
		assert.equal(
			outlineOfContent( resolveAll( imported, 'accept' ) ).nodes.length,
			blocks.length
		);
	} );
} );

describe( 'markup', () => {
	it( 'comes back byte for byte', () => {
		const html =
			'a &amp; b<br><strong>c<em>d</em></strong>&nbsp;<a href="?a=1&amp;b=2">e</a>';
		assert.equal( serializeRichText( parseRichText( html ) ), html );
		const content =
			'<!-- wp:list {"ordered":true, "x":"\\u002d\\u002d"} -->\n<ol><!-- wp:list-item -->\n<li>a</li>\n<!-- /wp:list-item --></ol>\n<!-- /wp:list -->\n\n<p>loose</p>\n<!-- wp:spacer /-->';
		assert.equal( serializeBlocks( parseBlocks( content ) ), content );
	} );

	it( 'renumbers notes and keeps the hashes', () => {
		const { content, notes } = toWordPress(
			doc(
				[
					paragraph( [ 'a', text( 'b', [ 'r1' ] ) ] ),
					paragraph( [ text( 'c', [ 'r1' ] ) ], { mark: [ 'r1' ] } ),
					paragraph( [ 'd' ] ),
				],
				[ change( 'r1', 'insert' ) ]
			)
		);
		const map = Object.fromEntries(
			notes.map( ( { id } ) => [ id, id + 40 ] )
		);
		const renumbered = remapNoteIds( content, map );
		assert.match( renumbered, /data-suggestion-id="41"/ );
		assert.match( renumbered, /"commentId":42/ );
		assert.doesNotMatch( renumbered, /"noteId":\[[12]\]/ );
		walkBlocks( parseBlocks( renumbered ), ( block ) =>
			assert.equal( hashBlock( block ), block.attrs.metadata.docx.h )
		);
	} );
} );

describe( 'real files', () => {
	const folder = new URL( '../../trial/', import.meta.url ).pathname;
	const corpus = process.env.DOCX_CORPUS;
	const files = [
		join( folder, 'sample.docx' ),
		...( corpus && existsSync( corpus )
			? readdirSync( corpus )
					.filter( ( name ) => name.endsWith( '.docx' ) )
					.map( ( name ) => join( corpus, name ) )
			: [] ),
	];

	it( `keeps text and structure in ${ files.length } files`, () => {
		const failed: string[] = [];
		for ( const file of files ) {
			const source = readDocx( new Uint8Array( readFileSync( file ) ) );
			const imported = toWordPress( source );
			assert.deepEqual( toWordPress( source ), imported );
			for ( const { word, kind } of imported.notes ) {
				assert.ok( kind === 'comment' || word.changeIds?.length );
			}
			const skipsLevels = imported.losses.some(
				( { code } ) => code === 'list-level'
			);
			for ( const decision of DECISIONS ) {
				const { failures } = compareOutlines(
					outlineOf( source, decision ),
					outlineOfContent(
						resolveAll( imported, decision ),
						imported.footnotes
					)
				);
				const unexplained = failures.filter(
					( { category } ) =>
						! ( skipsLevels && category === 'list level' )
				);
				if ( unexplained.length ) {
					failed.push( `${ file } ${ decision }` );
				}
			}
		}
		assert.deepEqual( failed, [] );
	} );
} );
