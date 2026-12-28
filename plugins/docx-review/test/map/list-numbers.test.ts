import { strict as assert } from 'node:assert';
// The core has no build step, so its tests run in Node alone.
import { describe, it } from 'node:test';
import { parseBlocks } from '../../src/core/blocks.ts';
import { fromWordPress } from '../../src/core/from-wordpress.ts';
import { ListNumbers } from '../../src/core/list-numbers.ts';
import { readDocx } from '../../src/core/read.ts';
import { resolve, resolveAll } from '../../src/core/resolve.ts';
import { toWordPress } from '../../src/core/to-wordpress.ts';
import { buildDocx, mark, paragraph, revision, run } from '../read/build.ts';

const list = ( level: number, start?: number, numId = '1' ) => ( {
	ordered: true,
	level,
	numId,
	start,
} );

/** Numbers items the plain way: one counter for each level. */
function counter() {
	const numbers: number[] = [];
	return ( level: number ) => {
		numbers[ level ] = ( numbers[ level ] ?? 0 ) + 1;
		numbers.length = level + 1;
		return numbers[ level ];
	};
}

describe( 'numbers with every change rejected', () => {
	it( 'are those of a list without the added items', () => {
		// A fixed sequence, so that a failure can be repeated.
		let seed = 1;
		const random = ( below: number ) => {
			seed = ( seed * 48271 ) % 2147483647;
			return seed % below;
		};
		for ( let round = 0; round < 500; round++ ) {
			const numbers = new ListNumbers();
			const accepted = counter();
			const rejected = counter();
			for ( let at = 0; at < 20; at++ ) {
				const level = random( 3 );
				const kind = random( 4 );
				const start = kind === 1 ? undefined : accepted( level );
				const expected = kind === 2 ? undefined : rejected( level );
				const accept = kind === 1 ? undefined : list( level, start );
				const { reject: actual, changes } = numbers.count( {
					read: accept,
					accept,
					reject: kind === 2 ? undefined : list( level, start ),
					ids: [ `r${ at }` ],
				} );
				assert.equal( actual, expected, `round ${ round }, ${ at }` );
				if ( ! kind && ! changes ) {
					assert.equal( actual, start );
				}
			}
		}
	} );

	const counted = (
		numbers: ListNumbers,
		read: ReturnType< typeof list >,
		change?: string
	) =>
		numbers.count( {
			read,
			accept: read,
			reject: change ? undefined : read,
			ids: change ? [ change ] : [],
		} );

	it( 'start again where the document does', () => {
		const numbers = new ListNumbers();
		counted( numbers, list( 0, 1 ), 'r1' );
		assert.equal( counted( numbers, list( 0, 2 ) ).reject, 1 );
		assert.deepEqual( counted( numbers, list( 0, 1 ) ), {
			accept: 1,
			reject: 1,
			changes: undefined,
		} );
	} );

	it( 'start again where the first item was added', () => {
		const numbers = new ListNumbers();
		counted( numbers, list( 0, 1 ) );
		counted( numbers, list( 0, 2 ) );
		counted( numbers, list( 0, 1 ), 'r1' );
		assert.equal( counted( numbers, list( 0, 2 ) ).reject, 1 );
	} );

	it( 'go on from another list', () => {
		const numbers = new ListNumbers();
		counted( numbers, list( 0, 1 ) );
		counted( numbers, list( 0, 2 ), 'r1' );
		const next = counted( numbers, list( 0, 3, '2' ) );
		assert.equal( next.reject, 2 );
		assert.equal( next.changes?.id, 'r1' );
	} );

	it( 'leave out what the reader counted in a removed row', () => {
		const numbers = new ListNumbers();
		numbers.count( {
			read: list( 0, 1 ),
			reject: list( 0, 1 ),
			ids: [ 'r1' ],
		} );
		const next = counted( numbers, list( 0, 2 ) );
		assert.deepEqual( [ next.accept, next.reject ], [ 1, 2 ] );
		assert.equal( next.changes?.id, 'r1' );
	} );
} );

describe( 'a list that goes on after paragraphs that are no list items', () => {
	const NUMBER = '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr>';
	const HEADING = '<w:pStyle w:val="H"/>';
	const HIDDEN = '<w:rPr><w:vanish/></w:rPr>';
	const parts = {
		styles: '<w:style w:type="paragraph" w:styleId="H"><w:name w:val="heading 1"/></w:style>',
		numbering:
			'<w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num>',
	};
	const importOf = ( body: string, more = {} ) => {
		const imported = toWordPress(
			readDocx( buildDocx( { body, parts: { ...parts, ...more } } ) )
		);
		return {
			// Of the last list, with every change rejected and accepted.
			starts: ( [ 'reject', 'accept' ] as const ).map(
				( decision ) =>
					parseBlocks( resolveAll( imported, decision ) )
						.filter( ( { name } ) => name === 'core/list' )
						.at( -1 )!.attrs.start ?? 1
			),
			isOpen: imported.losses.some(
				( { code } ) => code === 'open-list-number'
			),
		};
	};
	const item = paragraph( run( 'item' ), NUMBER );
	const added = ( properties: string ) =>
		paragraph( revision( 'ins', run( 'x' ) ), properties + mark( 'ins' ) );
	const removed = ( properties: string ) =>
		paragraph(
			revision( 'del', '<w:r><w:delText>x</w:delText></w:r>' ),
			properties + mark( 'del' )
		);

	for ( const [ name, between, starts ] of [
		[ 'a heading', paragraph( run( 'x' ), HEADING ), [ 2, 2 ] ],
		[
			'a numbered heading',
			paragraph( run( 'x' ), HEADING + NUMBER ),
			[ 3, 3 ],
		],
		[ 'an added heading', added( HEADING ), [ 2, 2 ] ],
		[ 'an added numbered heading', added( HEADING + NUMBER ), [ 2, 3 ] ],
		[ 'a removed heading', removed( HEADING ), [ 2, 2 ] ],
		[ 'a removed numbered heading', removed( HEADING + NUMBER ), [ 3, 2 ] ],
		[
			'a heading that gets a number, which is not shown',
			paragraph(
				run( 'x' ),
				HEADING +
					NUMBER +
					'<w:pPrChange w:id="900" w:author="Ann"><w:pPr>' +
					HEADING +
					'</w:pPr></w:pPrChange>'
			),
			[ 2, 3 ],
		],
		[
			'a numbered paragraph with a hidden mark',
			paragraph( run( 'x' ), HEADING + NUMBER + HIDDEN ) +
				paragraph( run( 'y' ) ),
			[ 3, 3 ],
		],
		[
			'one that runs on into an added paragraph',
			paragraph( revision( 'ins', run( 'x' ) ), NUMBER + HIDDEN ) +
				added( '' ),
			[ 2, 3 ],
		],
	] as const ) {
		it( `counts ${ name }`, () => {
			assert.deepEqual( importOf( item + between + item ), {
				starts,
				isOpen: false,
			} );
		} );
	}

	it( 'counts items that go with the first one of the list', () => {
		// The last list starts with an added item, and outlives it.
		assert.deepEqual(
			importOf(
				item + added( NUMBER ) + added( '' ) + added( NUMBER ) + item
			),
			{ starts: [ 2, 3 ], isOpen: false }
		);
	} );

	it( 'is written back as it was, and as decided', () => {
		const source = buildDocx( {
			body:
				item +
				added( HEADING + NUMBER ) +
				// Keeps the lists apart in the file without the heading.
				paragraph( run( 'between' ) ) +
				item,
			parts,
		} );
		const imported = toWordPress( readDocx( source ) );
		const { media } = imported;
		assert.deepEqual(
			fromWordPress( { ...imported, source, media } ).bytes,
			source
		);
		for ( const [ decision, start ] of [
			[ 'reject', 2 ],
			[ 'accept', 3 ],
		] as const ) {
			const now = resolve(
				imported,
				Object.fromEntries(
					imported.notes.map( ( { id } ) => [ id, decision ] )
				)
			);
			const { bytes, losses } = fromWordPress( {
				...now,
				notes: imported.notes.map( ( note ) => ( {
					...note,
					decision: `${ decision }ed` as const,
				} ) ),
				source,
				media,
			} );
			assert.deepEqual( losses, [] );
			assert.equal(
				parseBlocks( toWordPress( readDocx( bytes ) ).content )
					.filter( ( { name } ) => name === 'core/list' )
					.at( -1 )!.attrs.start,
				start
			);
		}
	} );

	it( 'does not count text boxes and notes', () => {
		const tracked = added( NUMBER );
		const box = paragraph(
			`<w:r><w:pict><v:rect xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent>${ tracked }</w:txbxContent></v:textbox></v:rect></w:pict></w:r>`
		);
		const note = paragraph( '<w:r><w:footnoteReference w:id="2"/></w:r>' );
		const footnotes = `<w:footnote w:id="2">${ tracked }${ item }</w:footnote>`;
		assert.deepEqual( importOf( item + box + note + item, { footnotes } ), {
			starts: [ 2, 2 ],
			isOpen: false,
		} );
	} );
} );
