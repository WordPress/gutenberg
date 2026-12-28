import { strict as assert } from 'node:assert';
// The core has no build step, so its tests run in Node alone.
import { describe, it } from 'node:test';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { outlineOf } from '../../src/core/outline.ts';
import { readDocx } from '../../src/core/read.ts';
import { resolve } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import type { Decision as ResolveDecision } from '../../src/core/resolve.ts';
import { flatten } from '../../src/core/write-leaves.ts';
import { newProblems } from '../../src/core/write-validate.ts';
import { compareExport } from '../../src/core/write-verify.ts';
import { openPackage } from '../../src/core/zip.ts';
import {
	buildDocx,
	BY,
	field,
	fieldChar,
	paragraph,
	revision,
	run,
} from '../read/build.ts';
import { chainCase } from './chains.ts';
import { overlapCase, randomOf, unpaired } from './overlap.ts';

type Decide = ( id: number ) => ResolveDecision | undefined;

/**
 * Decides, exports and checks that every mark still has its other half.
 * @param source
 * @param decide
 * @param isKnown Whether the export is told what was decided.
 */
function decided( source: Uint8Array, decide: Decide, isKnown = true ) {
	const post = toWordPress( readDocx( source ) );
	const decisions: Record< number, ResolveDecision > = {};
	for ( const { id, kind } of post.notes ) {
		const decision = kind === 'suggestion' && decide( id );
		if ( decision ) {
			decisions[ id ] = decision;
		}
	}
	const now = resolve( post, decisions );
	const left = new Set( now.notes.map( ( { id } ) => id ) );
	const { bytes, losses } = fromWordPress( {
		...now,
		notes: isKnown
			? post.notes.map( ( note ) =>
					left.has( note.id ) || ! decisions[ note.id ]
						? note
						: {
								...note,
								decision:
									decisions[ note.id ] === 'accept'
										? ( 'accepted' as const )
										: ( 'rejected' as const ),
							}
				)
			: now.notes,
		source,
		media: post.media,
	} );
	assert.deepEqual( newProblems( source, bytes ), [] );
	assert.deepEqual( unpaired( bytes ), [] );
	return {
		bytes,
		messages: losses.map( ( { message } ) => message ),
		codes: losses.map( ( { code } ) => code ),
		/** What reads back in another way than the post shows. */
		differences: compareExport(
			flatten( now.content ).leaves,
			now.footnotes,
			toWordPress( readDocx( bytes ) )
		).map( ( { detail } ) => detail ),
		xml: openPackage( bytes ).text( 'word/document.xml' )!,
		losses: losses
			.filter( ( { severity } ) => severity === 'lost' )
			.map( ( { code } ) => code ),
	};
}

/**
 * Word needs a paragraph where a document has nothing left.
 * @param bytes
 * @param how
 */
const outline = ( bytes: Uint8Array, how: ResolveDecision ) => {
	const { nodes } = outlineOf( readDocx( bytes ), how );
	return nodes.length
		? nodes
		: [ { type: 'paragraph', kind: 'p', text: '' } ];
};

/**
 * The decisions the seeds below were found with.
 * @param seed
 */
const mixOf = ( seed: number ): Decide => {
	const pick = randomOf( seed * 31 + 7 );
	return () => ( [ undefined, 'accept', 'reject' ] as const )[ pick( 3 ) ];
};

const textOf = ( bytes: Uint8Array, how: ResolveDecision ) =>
	JSON.stringify( outlineOf( readDocx( bytes ), how ).nodes )
		.match( /"text":"[^"]+"/g )
		?.join();

describe( 'tracked changes over marks that come in pairs', () => {
	it( 'writes a sound file for every overlap and decision', () => {
		for ( let seed = 0; seed < 250; seed++ ) {
			const { name, bytes } = overlapCase( seed );
			assert.deepEqual( unpaired( bytes ), [], name );
			const pick = randomOf( seed );
			for ( const how of [ 'accept', 'reject', undefined ] as const ) {
				let result;
				try {
					result = decided(
						bytes,
						() =>
							how ??
							( [ 'accept', 'reject', undefined ] as const )[
								pick( 3 )
							],
						seed % 2 === 0
					);
				} catch ( error ) {
					throw new Error( `${ name } ${ how }`, { cause: error } );
				}
				if ( how ) {
					assert.equal(
						textOf( result.bytes, how ),
						textOf( bytes, how ),
						`${ name } ${ how }`
					);
				}
			}
		}
	} );

	it( 'puts text and blank paragraphs where the post has them', () => {
		// Each of these once lost or moved text, or a blank paragraph.
		const seeds = [
			6098, 6148, 6537, 6579, 6667, 6749, 6998, 7068, 7267, 7369, 7419,
			7439, 7448, 7598, 7797, 7898, 7899, 8066, 8077, 8197, 8462, 8597,
			8746, 8789, 8893, 8936, 8937, 8938, 8967, 9097, 9169, 9218, 9229,
			9268, 9449, 9466, 9469, 9619, 9669, 9867, 9968, 10029, 10041, 10047,
			10069, 10098, 10199, 10368, 10519, 10699, 10797, 10818, 10989,
			10998, 20255, 20257, 20354, 20518, 20555, 20569, 20954, 21059,
			21311, 21347, 21348, 21368, 21457, 21552, 21553, 21704, 21709,
			21802, 21959, 22102, 22251, 22252, 22559, 22611, 22850, 22863,
			304218, 22877, 30009, 30154, 30155, 30318, 30428, 30508, 30669,
			30753, 30818, 30859, 30958, 30964, 31119, 31208, 31216, 31300,
			31349, 31515, 31601, 31613, 31669, 31808, 32051, 32062, 32157,
			32208, 32211, 32361, 32404, 32516, 32531, 32555, 32704, 32708,
			32759, 32953, 40297, 40577, 41193, 41197, 52549, 52729, 61799,
			62349, 63147, 63411, 63949, 65462, 66539, 71219, 80249, 81568,
			81579, 81614, 82616, 85699, 87463, 87764,
		];
		for ( const seed of seeds ) {
			const { name, bytes } = overlapCase( seed );
			for ( const how of [ 'accept', 'reject' ] as const ) {
				assert.deepEqual(
					outline( decided( bytes, () => how ).bytes, how ),
					outline( bytes, how ),
					`${ name } ${ how }`
				);
			}
			assert.deepEqual(
				decided( bytes, mixOf( seed ) ).differences,
				[],
				name
			);
		}
	} );

	it( 'keeps text with a change of its own in a field that is removed', () => {
		const [ start, end ] = field( 'REF here', '|' ).split( '|' );
		const other = BY.replace( 'Ann', 'Ben' );
		const { xml, differences } = decided(
			buildDocx( {
				body: paragraph(
					run( 'Before' ) +
						revision( 'del', start ) +
						run( 'whole' ) +
						revision( 'del', run( 'own' ), other ) +
						revision( 'del', end )
				),
			} ),
			( id ) => ( id === 1 ? 'accept' : undefined )
		);
		assert.match( xml, /Before/ );
		assert.match( xml, /<w:del [^>]*Ben[^>]*>.*own/ );
		assert.doesNotMatch( xml, /whole|fldChar/ );
		assert.deepEqual( differences, [] );
	} );

	it( 'names the paragraph that reads in another way', () => {
		const post = toWordPress(
			readDocx(
				buildDocx( {
					body:
						paragraph( run( 'One' ) ) +
						paragraph( run( 'Two three' ) ),
				} )
			)
		);
		const [ difference ] = compareExport(
			flatten( post.content.replace( 'Two three', 'Two' ) ).leaves,
			post.footnotes,
			post
		);
		assert.equal( difference.code, 'export-differs' );
		assert.match( difference.message, /“Two”/ );
		assert.doesNotMatch( difference.message, /“One”/ );
	} );

	it( 'says when only one side of a move was decided', () => {
		const range = ( side: string, id: number, content: string ) =>
			`<w:move${ side }RangeStart w:id="${ id }" w:name="m" ${ BY }/>${ revision(
				`move${ side }`,
				run( content )
			) }<w:move${ side }RangeEnd w:id="${ id }"/>`;
		const source = buildDocx( {
			body:
				paragraph( run( 'One ' ) + range( 'From', 80, 'away' ) ) +
				paragraph( run( 'Two ' ) + range( 'To', 81, 'away' ) ),
		} );
		const first = decided( source, ( id ) =>
			id === 1 ? 'accept' : undefined
		);
		assert.deepEqual( first.losses, [ 'move-split' ] );
		assert.match( first.xml, /<w:ins [^>]*>.*away/ );
		assert.doesNotMatch( first.xml, /w:move/ );
		assert.deepEqual( decided( source, () => 'accept' ).losses, [] );
		assert.deepEqual( decided( source, () => undefined ).losses, [] );
	} );

	it( 'keeps chains of split and merged paragraphs as the post has them', () => {
		for ( let seed = 0; seed < 400; seed++ ) {
			const { name, bytes } = chainCase( seed );
			const { differences, codes } = decided( bytes, mixOf( seed ) );
			assert.ok(
				! differences.length ||
					codes.some( ( code ) =>
						/^(export-differs|blank-paragraph)$/.test( code )
					),
				name
			);
		}
	} );

	it( 'says when only blank paragraphs differ', () => {
		const leaves = ( ...texts: string[] ) =>
			texts
				.map(
					( text ) =>
						`<!-- wp:paragraph -->\n<p>${ text }</p>\n<!-- /wp:paragraph -->`
				)
				.join( '\n' );
		const post = toWordPress(
			readDocx( buildDocx( { body: paragraph( run( 'One' ) ) } ) )
		);
		const [ difference ] = compareExport(
			flatten( leaves( 'One', '' ) ).leaves,
			post.footnotes,
			post
		);
		assert.equal( difference.code, 'blank-paragraph' );
		assert.match( difference.message, /“One”/ );
	} );

	it( 'moves the end of a range out of a removed row', () => {
		const row = ( content: string, mark = '' ) =>
			`<w:tr><w:trPr>${ mark }</w:trPr><w:tc><w:tcPr/>${ paragraph(
				content
			) }</w:tc></w:tr>`;
		const table = ( content: string ) =>
			`<w:tbl><w:tblPr/><w:tblGrid/>${ content }</w:tbl>${ paragraph(
				run( 'After' )
			) }`;
		const start = '<w:bookmarkStart w:id="70" w:name="here"/>';
		const end = '<w:bookmarkEnd w:id="70"/>';
		const mark = `<w:ins w:id="71" ${ BY }/>`;
		const wide = decided(
			buildDocx( {
				body: table(
					row( start + run( 'One' ) ) +
						row( revision( 'ins', run( 'Two' ) ) + end, mark )
				),
			} ),
			() => 'reject'
		);
		assert.match( wide.xml, /One.*<\/w:tr><w:bookmarkEnd w:id="70"\/>/ );
		const narrow = decided(
			buildDocx( {
				body: table(
					row( run( 'One' ) + start ) +
						row( revision( 'ins', run( 'Two' ) ) + end, mark )
				),
			} ),
			() => 'reject'
		);
		assert.doesNotMatch( narrow.xml, /bookmark/ );
	} );

	it( 'keeps a field whose start and text are left', () => {
		const begin = field( 'TOC', run( 'One' ) ).replace(
			fieldChar( 'end' ),
			''
		);
		const { xml, losses } = decided(
			buildDocx( {
				body:
					paragraph( begin ) +
					paragraph(
						revision( 'ins', run( 'Two' ) + fieldChar( 'end' ) )
					),
			} ),
			() => 'reject'
		);
		assert.match(
			xml,
			/One<\/w:t><\/w:r><w:r><w:fldChar w:fldCharType="end"\/>/
		);
		assert.deepEqual( losses, [] );
	} );

	it( 'leaves the text of a field that lost its start, and says so', () => {
		const code = field( 'REF here', '' ).replace( fieldChar( 'end' ), '' );
		const { xml, losses } = decided(
			buildDocx( {
				body: paragraph(
					revision( 'ins', run( 'new' ) + code ) +
						run( 'Shown' ) +
						fieldChar( 'end' )
				),
			} ),
			() => 'reject'
		);
		assert.match( xml, /Shown/ );
		assert.doesNotMatch( xml, /fldChar|instrText/ );
		assert.deepEqual( losses, [ 'field-text' ] );
	} );
} );
