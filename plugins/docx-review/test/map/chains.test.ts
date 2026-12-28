/**
 * Chains of split and merged paragraphs, decided in part: the post has to
 * read as the Word document does with the same changes decided.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DocxDocument, Inline, Outline } from '../../src/core/types.ts';
import { parseBlocks, type Block } from '../../src/core/blocks.ts';
import { outlineOf } from '../../src/core/outline.ts';
import {
	outlineOfContent,
	resolve,
	resolveAll,
} from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import {
	cellOf,
	chainOf,
	decideInWord,
	decisionsIn,
	numberedChainOf,
	numbersIn,
	randomFrom,
	type Decision,
	type Decisions,
} from './chains.ts';
import { change, doc, paragraph, text } from './fixtures.ts';

const DECISIONS = [ 'accept', 'reject' ] as const;

// The paragraphs, without blank ones at the end or above a table. Word keeps
// a blank one there, and a post does not need it.
function linesOf( { nodes }: Outline ): string[] {
	const lines: string[] = [];
	for ( const node of [ ...nodes ].reverse() ) {
		if ( node.type === 'table' ) {
			lines.push( 'table' );
			continue;
		}
		const words = node.text.trim().replace( /\s+/g, ' ' );
		const below = lines[ lines.length - 1 ] ?? 'table';
		if ( words || below !== 'table' ) {
			const level = node.kind === 'li' ? node.level : '';
			lines.push( `${ node.kind }${ level }: ${ words }` );
		}
	}
	return lines.reverse();
}

function assertDecided(
	source: DocxDocument,
	notes: Record< number, Decision >,
	changes: Decisions,
	name: string
) {
	const imported = toWordPress( source );
	const next = resolve( imported, notes );
	const word = decideInWord( source, changes );
	assert.doesNotMatch( next.content, /<([ou]l)[^>]*><\/\1>/, name );
	// What is still open can go either way.
	for ( const decision of DECISIONS ) {
		assert.deepEqual(
			linesOf( outlineOfContent( resolveAll( next, decision ) ) ),
			linesOf( outlineOf( word, decision ) ),
			`${ name }, then ${ decision }`
		);
	}
	const inWord = JSON.stringify( word.blocks );
	const open = new Set(
		next.notes.flatMap( ( { word: own } ) => own.changeIds ?? [] )
	);
	const known = imported.notes.flatMap( ( { word: own } ) => own.changeIds! );
	for ( const id of new Set( known ) ) {
		assert.ok(
			changes[ id ] || open.has( id ) || ! inWord.includes( `"${ id }"` ),
			`${ name }: ${ id } is still open`
		);
	}
}

describe( 'chains of split and merged paragraphs', () => {
	it( 'read as in Word when some changes are decided', () => {
		for ( let seed = 0; seed < 600; seed++ ) {
			const source = chainOf( seed );
			const sets = decisionsIn( toWordPress( source ) );
			const random = randomFrom( seed + 7 );
			for ( let run = 0; run < 4; run++ ) {
				const notes: Record< number, Decision > = {};
				const changes: Decisions = {};
				for ( const set of sets ) {
					const decision = [ undefined, ...DECISIONS ][ random( 3 ) ];
					if ( decision ) {
						set.notes.forEach(
							( id ) => ( notes[ id ] = decision )
						);
						set.changes.forEach(
							( id ) => ( changes[ id ] = decision )
						);
					}
				}
				assertDecided(
					source,
					notes,
					changes,
					`chain ${ seed } ${ JSON.stringify( changes ) }`
				);
			}
		}
	} );

	it( 'say when a change has no suggestion or decides others', () => {
		for ( let seed = 0; seed < 600; seed++ ) {
			const source = chainOf( seed );
			const imported = toWordPress( source );
			const codes = imported.losses.map( ( { code } ) => code );
			const sets = decisionsIn( imported );
			const shown = new Set( sets.flatMap( ( { changes } ) => changes ) );
			if (
				Object.keys( source.changes ).some(
					( id ) => ! shown.has( id )
				)
			) {
				assert.ok(
					codes.some( ( code ) =>
						/^(hidden-change|paragraph-format-change)$/.test( code )
					),
					`chain ${ seed }`
				);
			}
			const people = ( ids: string[] ) =>
				new Set( ids.map( ( id ) => source.changes[ id ].author ) )
					.size;
			if ( sets.some( ( { changes } ) => people( changes ) > 1 ) ) {
				assert.ok(
					codes.includes( 'combined-authors' ),
					`chain ${ seed }`
				);
			}
		}
	} );

	it( 'number the lists below them as Word does', () => {
		const words = ( value: string ) =>
			value
				.replace( /<[^>]+>|&nbsp;/g, ' ' )
				.replace( /\s+/g, ' ' )
				.trim();
		const inPost = ( content: string ) => {
			const found: string[] = [];
			const visit = ( blocks: Block[] ) => {
				for ( const { name, attrs, innerBlocks } of blocks ) {
					if ( name !== 'core/list' || attrs.type === 'none' ) {
						visit( innerBlocks );
						continue;
					}
					innerBlocks.forEach( ( item, at ) => {
						const own = words(
							item.innerContent.filter( Boolean ).join( ' ' )
						);
						if ( own ) {
							found.push(
								`${ ( attrs.start ?? 1 ) + at } ${ own }`
							);
						}
						visit( item.innerBlocks );
					} );
				}
			};
			visit( parseBlocks( content ) );
			return found;
		};
		const inWord = ( source: DocxDocument ) =>
			[ ...numbersIn( source ) ].flatMap( ( [ { inlines }, number ] ) => {
				const own = words(
					inlines
						.map( ( inline ) =>
							inline.type === 'text' ? inline.text : ''
						)
						.join( '' )
				);
				return own ? [ `${ number } ${ own }` ] : [];
			} );
		const all = ( source: DocxDocument, decision: Decision ) =>
			decideInWord(
				source,
				Object.fromEntries(
					Object.keys( source.changes ).map( ( id ) => [
						id,
						decision,
					] )
				)
			);
		let open = 0;
		for ( let seed = 0; seed < 600; seed++ ) {
			const source = numberedChainOf( seed );
			// A blank item can be left above a table, and then it counts.
			if ( source.blocks.some( ( { type } ) => type === 'table' ) ) {
				continue;
			}
			const imported = toWordPress( source );
			for ( const decision of DECISIONS ) {
				assert.deepEqual(
					inPost( resolveAll( imported, decision ) ),
					inWord( all( source, decision ) ),
					`chain ${ seed }, ${ decision }`
				);
			}
			if (
				imported.losses.some(
					( { code } ) => code === 'open-list-number'
				)
			) {
				open++;
				continue;
			}
			// Without the notice, any decision gives the right numbers.
			for ( const { notes, changes } of decisionsIn( imported ) ) {
				for ( const first of DECISIONS ) {
					const next = resolve(
						imported,
						Object.fromEntries(
							notes.map( ( id ) => [ id, first ] )
						)
					);
					const word = decideInWord(
						source,
						Object.fromEntries(
							changes.map( ( id ) => [ id, first ] )
						)
					);
					for ( const then of DECISIONS ) {
						assert.deepEqual(
							inPost( resolveAll( next, then ) ),
							inWord( all( word, then ) ),
							`chain ${ seed }, ${ changes } ${ first }, ${ then }`
						);
					}
				}
			}
		}
		assert.ok( open < 60, `${ open } with an open number` );
	} );

	it( 'keep the paragraphs of a cell on lines of their own', () => {
		for ( let seed = 0; seed < 400; seed++ ) {
			const source = cellOf( seed );
			const [ outer ] = source.blocks;
			assert.ok( outer.type === 'table' );
			const imported = toWordPress( source );
			const ids = Object.keys( source.changes );
			// With no line that stays, more than two that come and go cannot
			// each say whether there is a break between those that are left.
			const { blocks } = outer.rows[ 0 ].cells[ 0 ];
			const isTold = imported.losses.some(
				( { code } ) => code === 'cell-lines'
			);
			const isExact =
				blocks.length === 2 ||
				blocks.some(
					( block ) =>
						block.type !== 'paragraph' || ! block.markChanges.length
				);
			let isJoined = false;
			const isAll = ( mix: number ) =>
				mix === 0 || mix === 2 ** ids.length - 1;
			for ( let mix = 0; mix < 2 ** ids.length; mix++ ) {
				const isAccepted = ( id: string ) =>
					Math.floor( mix / 2 ** ids.indexOf( id ) ) % 2 === 1;
				const isLeft = ( { changes }: Inline ) =>
					changes.every(
						( id ) =>
							isAccepted( id ) ===
							( source.changes[ id ].kind === 'insert' )
					);
				const expected = blocks.flatMap( ( block ) =>
					block.type === 'paragraph'
						? block.inlines
								.filter( isLeft )
								.map( ( inline ) =>
									inline.type === 'text' ? inline.text : ''
								)
						: [ 'n1', 'n2' ]
				);
				const { content } = resolve(
					imported,
					Object.fromEntries(
						imported.notes.map( ( { id, word } ) => [
							id,
							isAccepted( word.changeIds![ 0 ] )
								? 'accept'
								: 'reject',
						] )
					)
				);
				const actual = /<td>(.*?)<\/td>/
					.exec( content )![ 1 ]
					.replace( /<br>/g, '|' );
				if ( isExact || isAll( mix ) ) {
					assert.equal(
						actual,
						expected.join( '|' ),
						`cell ${ seed }, ${ mix }`
					);
				}
				// Elsewhere an empty line can be left, which is no harm.
				isJoined ||=
					actual.split( '|' ).filter( Boolean ).join( '|' ) !==
					expected.join( '|' );
			}
			// The notice is there for these cells alone.
			assert.equal( isJoined, isTold, `cell ${ seed }` );
		}
	} );

	it( 'keep neighbours apart that do not depend on each other', () => {
		const added = ( id: string ) =>
			paragraph( [ text( id, [ id ] ) ], { mark: [ id ] } );
		const { notes, losses } = toWordPress(
			doc(
				[
					added( 'r1' ),
					added( 'r2' ),
					added( 'r3' ),
					paragraph( [ 'x' ] ),
				],
				[
					change( 'r1', 'insert' ),
					change( 'r2', 'insert', 'Bob' ),
					change( 'r3', 'delete' ),
				]
			)
		);
		assert.deepEqual(
			notes.map( ( { word } ) => word.changeIds ),
			[ [ 'r1' ], [ 'r2' ], [ 'r3' ] ]
		);
		assert.deepEqual( losses, [] );
	} );

	it( 'grow in line with the number of changes', () => {
		const sizeOf = ( count: number ) => {
			const ids = Array.from(
				{ length: count },
				( _, at ) => `r${ at }`
			);
			const { content, notes } = toWordPress(
				doc(
					[
						...ids.map( ( id ) =>
							paragraph( [ 'some words ' ], { mark: [ id ] } )
						),
						paragraph( [ 'end' ] ),
					],
					ids.map( ( id, at ) =>
						change(
							id,
							at % 2 ? 'insert' : 'delete',
							at % 2 ? 'Ann' : 'Bob'
						)
					)
				)
			);
			return JSON.stringify( [ content, notes ] ).length;
		};
		assert.ok( sizeOf( 800 ) < 2.3 * sizeOf( 400 ) );
	} );
} );
