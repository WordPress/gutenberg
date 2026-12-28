/*
 * Broken or hostile HTML takes no longer than other HTML of its size. Counted,
 * not timed: how many characters the engine is asked to look at.
 */
import { strict as assert } from 'node:assert';
import { describe, it } from 'node:test';
import {
	parseBlocks,
	serializeBlocks,
	sourcedAttributes,
} from '../../src/core/blocks.ts';
import {
	disarm,
	parseRichText,
	serializeRichText,
} from '../../src/core/html.ts';

/** A part of a pattern that can read on to the end of the text. */
const READS_ON = /\[(?:\^[^\]]*|\\s\\S)\]\)?\*/;

/**
 * The work of searches and copies, which a count of the converter's own steps
 * would not show: the characters between the start and the end of each.
 *
 * A pattern for a tag also tries every `<` before its match. When it can read
 * on, each of those counts as a search to the end, which is what it is when
 * the tag is not closed.
 *
 * @param run
 */
function workOf( run: () => void ): number {
	let work = 0;
	const { indexOf, lastIndexOf } = String.prototype;
	const { slice, map } = Array.prototype;
	const { exec } = RegExp.prototype;
	String.prototype.indexOf = function ( text, from = 0 ) {
		const at = indexOf.call( this, text, from );
		work += ( at < 0 ? this.length : at ) - from + 1;
		return at;
	};
	String.prototype.lastIndexOf = function ( text, from ) {
		const at = lastIndexOf.call( this, text, from );
		work += this.length - at;
		return at;
	};
	Array.prototype.slice = function ( ...range ) {
		const copy = slice.apply( this, range );
		work += copy.length;
		return copy;
	};
	Array.prototype.map = function ( ...callback ) {
		work += this.length;
		return map.apply( this, callback );
	} as typeof map;
	RegExp.prototype.exec = function ( text ) {
		const from = this.global || this.sticky ? this.lastIndex : 0;
		const match = exec.call( this, text );
		if ( match ) {
			work += match.index + match[ 0 ].length - from + 1;
		} else {
			work += this.sticky ? 1 : text.length - from + 1;
		}
		if (
			this.source.startsWith( '<' ) &&
			exec.call( READS_ON, this.source )
		) {
			const end = match ? match.index : text.length;
			for (
				let at = indexOf.call( text, '<', from );
				at >= 0 && at < end;
				at = indexOf.call( text, '<', at + 1 )
			) {
				work += text.length - at;
			}
		}
		return match;
	};
	try {
		run();
	} finally {
		String.prototype.indexOf = indexOf;
		String.prototype.lastIndexOf = lastIndexOf;
		Array.prototype.slice = slice;
		Array.prototype.map = map;
		RegExp.prototype.exec = exec;
	}
	return work;
}

const PIECES = [
	'<a ',
	'<a "',
	'<a \'"',
	'<!--',
	'<b>x',
	'<b>x</i>',
	'<b></b>x',
	'<sup class="fn">',
	'[a',
	'[a]//',
	'&a',
	'<img ',
	'<tbody ',
	'<tr ',
	'<tr><td>',
	'<!-- wp:a ',
	'<!-- wp:a --><!-- /wp:a -->',
];

const STEPS: Record< string, ( html: string ) => void > = {
	'rich text': ( html ) => void serializeRichText( parseRichText( html ) ),
	'text to disarm': ( html ) => void disarm( `<p>${ html }</p>`, true ),
	blocks: ( html ) => void serializeBlocks( parseBlocks( html ) ),
	table: ( html ) =>
		void sourcedAttributes( {
			name: 'core/table',
			attrs: {},
			innerBlocks: [],
			innerContent: [
				`<table><tbody>${ html }</td></tr></tbody></table>`,
			],
		} ),
	image: ( html ) =>
		void sourcedAttributes( {
			name: 'core/image',
			attrs: {},
			innerBlocks: [],
			innerContent: [ html ],
		} ),
};

describe( 'the work of reading broken HTML', () => {
	it( 'is counted: a search from every tag to the end grows faster', () => {
		const search = ( count: number ) =>
			workOf( () => {
				const html = '<a '.repeat( count );
				for ( let at = 0; at < html.length; at += 3 ) {
					html.indexOf( '>', at );
				}
			} );
		assert.ok( search( 800 ) / search( 200 ) > 12 );
	} );

	for ( const [ name, run ] of Object.entries( STEPS ) ) {
		for ( const piece of PIECES ) {
			it( `grows with its size: ${ name }, ${ piece }`, () => {
				const work = ( count: number ) =>
					workOf( () => run( piece.repeat( count ) ) );
				const small = work( 1000 );
				const large = work( 4000 );
				// Four times the text: 4 when linear, 16 when not.
				assert.ok(
					large / small < 5,
					`${ small } for 1000, ${ large } for 4000`
				);
			} );
		}
	}

	it( 'keeps the text, but not the format, of elements too deep', () => {
		const runs = parseRichText( '<b>x'.repeat( 150 ) );
		assert.equal( runs.map( ( { text } ) => text ).join( '' ).length, 150 );
		assert.ok( runs.every( ( { marks } ) => marks.length <= 100 ) );
	} );
} );
