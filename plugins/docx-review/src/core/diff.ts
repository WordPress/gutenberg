/**
 * Alignment of two token sequences, used to carry the original run properties
 * over to edited text.
 */

import { appendAll } from './append-all.ts';

/** A pair of matching positions: `[ index in a, index in b ]`. */
export type Match = [ number, number ];

const MAX_EDITS = 2000;

/** Once a comparison took this many steps, it looks less far. */
const MAX_STEPS = 6e6;
const FEW_EDITS = 200;

interface Work {
	steps: number;
}

/**
 * Longest common subsequence of two string lists (Myers, greedy).
 *
 * Texts that differ by more than a couple of thousand edits are compared piece
 * by piece, which can miss a match.
 *
 * @param a First list.
 * @param b Second list.
 * @return The matching index pairs, in increasing order.
 */
export function diff( a: string[], b: string[] ): Match[] {
	return compare( a, b, { steps: 0 } );
}

function compare( a: string[], b: string[], work: Work ): Match[] {
	let start = 0;
	let endA = a.length;
	let endB = b.length;
	while ( start < endA && start < endB && a[ start ] === b[ start ] ) {
		start++;
	}
	while ( endA > start && endB > start && a[ endA - 1 ] === b[ endB - 1 ] ) {
		endA--;
		endB--;
	}
	const result: Match[] = [];
	for ( let i = 0; i < start; i++ ) {
		result.push( [ i, i ] );
	}
	for ( const [ x, y ] of myers( a, b, start, endA, start, endB, work ) ) {
		result.push( [ x, y ] );
	}
	for ( let i = endA, j = endB; i < a.length; i++, j++ ) {
		result.push( [ i, j ] );
	}
	return result;
}

function myers(
	a: string[],
	b: string[],
	a0: number,
	a1: number,
	b0: number,
	b1: number,
	work: Work
): Match[] {
	const n = a1 - a0;
	const m = b1 - b0;
	if ( ! n || ! m ) {
		return [];
	}
	const max = Math.min(
		n + m,
		work.steps > MAX_STEPS ? FEW_EDITS : MAX_EDITS
	);
	const offset = max + 1;
	const v = new Int32Array( 2 * max + 3 );
	const trace: Int32Array[] = [];
	let found = -1;
	outer: for ( let d = 0; d <= max; d++ ) {
		work.steps += d;
		trace.push( v.slice( offset - d - 1, offset + d + 2 ) );
		for ( let k = -d; k <= d; k += 2 ) {
			let x =
				k === -d ||
				( k !== d && v[ offset + k - 1 ] < v[ offset + k + 1 ] )
					? v[ offset + k + 1 ]
					: v[ offset + k - 1 ] + 1;
			let y = x - k;
			while ( x < n && y < m && a[ a0 + x ] === b[ b0 + y ] ) {
				x++;
				y++;
			}
			v[ offset + k ] = x;
			if ( x >= n && y >= m ) {
				found = d;
				break outer;
			}
		}
	}
	if ( found < 0 ) {
		return divide( a, b, a0, a1, b0, b1, work );
	}
	const matches: Match[] = [];
	let x = n;
	let y = m;
	for ( let d = found; d >= 0; d-- ) {
		// `trace[ d ]` covers diagonals -d-1 … d+1 before step d.
		const at = ( k: number ) => trace[ d ][ k + d + 1 ];
		const k = x - y;
		const down = k === -d || ( k !== d && at( k - 1 ) < at( k + 1 ) );
		const prevK = down ? k + 1 : k - 1;
		const prevX = d === 0 ? 0 : at( prevK );
		const prevY = d === 0 ? 0 : prevX - prevK;
		while ( x > prevX && y > prevY ) {
			x--;
			y--;
			matches.push( [ a0 + x, b0 + y ] );
		}
		x = prevX;
		y = prevY;
	}
	return matches.reverse();
}

/**
 * Compares texts with a lot of differences piece by piece, between what occurs
 * once in both.
 * @param a
 * @param b
 * @param a0
 * @param a1
 * @param b0
 * @param b1
 * @param work
 */
function divide(
	a: string[],
	b: string[],
	a0: number,
	a1: number,
	b0: number,
	b1: number,
	work: Work
): Match[] {
	// Words that occur once are rare in a long text, sequences are not.
	const [ anchors ] = [ 1, 2, 4, 12 ]
		.map( ( size ) => anchorsOf( a, b, a0, a1, b0, b1, size ) )
		.sort( ( x, y ) => y.length - x.length );
	const result: Match[] = [];
	if ( ! anchors.length ) {
		return result;
	}
	let [ x, y ] = [ a0, b0 ];
	for ( const [ i, j ] of [ ...anchors, [ a1, b1 ] ] ) {
		if ( i < x || j < y ) {
			continue;
		}
		appendAll(
			result,
			compare( a.slice( x, i ), b.slice( y, j ), work ).map(
				( [ p, q ] ): Match => [ x + p, y + q ]
			)
		);
		if ( i < a1 && j < b1 ) {
			result.push( [ i, j ] );
		}
		x = i + 1;
		y = j + 1;
	}
	return result;
}

/**
 * Places of sequences that occur once in both texts, in the same order.
 * @param a
 * @param b
 * @param a0
 * @param a1
 * @param b0
 * @param b1
 * @param size Length of the sequences.
 */
function anchorsOf(
	a: string[],
	b: string[],
	a0: number,
	a1: number,
	b0: number,
	b1: number,
	size: number
): Match[] {
	const placesOf = ( list: string[], from: number, to: number ) => {
		const places = new Map< string, number >();
		for ( let i = from; i + size <= to; i++ ) {
			const key =
				size === 1
					? list[ i ]
					: JSON.stringify( list.slice( i, i + size ) );
			places.set( key, places.has( key ) ? -1 : i );
		}
		return places;
	};
	const inB = placesOf( b, b0, b1 );
	const pairs: Match[] = [];
	for ( const [ key, i ] of placesOf( a, a0, a1 ) ) {
		const j = inB.get( key ) ?? -1;
		if ( i >= 0 && j >= 0 ) {
			pairs.push( [ i, j ] );
		}
	}
	pairs.sort( ( [ x ], [ y ] ) => x - y );
	// The longest run of pairs that go up in both.
	const tails: number[] = [];
	const before: number[] = [];
	pairs.forEach( ( [ , j ], index ) => {
		let [ low, high ] = [ 0, tails.length ];
		while ( low < high ) {
			const middle = Math.floor( ( low + high ) / 2 );
			if ( pairs[ tails[ middle ] ][ 1 ] < j ) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		before[ index ] = low ? tails[ low - 1 ] : -1;
		tails[ low ] = index;
	} );
	const result: Match[] = [];
	for (
		let at = tails[ tails.length - 1 ] ?? -1;
		at >= 0;
		at = before[ at ]
	) {
		result.push( pairs[ at ] );
	}
	return result.reverse();
}

const WORD = /[\p{L}\p{N}_]/u;

/**
 * Aligns two sequences of characters (or other single tokens) by whole words
 * first, so unrelated words never match on a few shared letters, and then by
 * the common ends of what is left.
 *
 * @param a First sequence.
 * @param b Second sequence.
 * @return The matching index pairs, in increasing order.
 */
export function diffWords( a: string[], b: string[] ): Match[] {
	const wordsA = words( a );
	const wordsB = words( b );
	const result: Match[] = [];
	let i = 0;
	let j = 0;
	const gap = ( endA: number, endB: number ) => {
		let x = i;
		let y = j;
		while ( x < endA && y < endB && a[ x ] === b[ y ] ) {
			result.push( [ x++, y++ ] );
		}
		const tail: Match[] = [];
		let p = endA;
		let q = endB;
		while ( p > x && q > y && a[ p - 1 ] === b[ q - 1 ] ) {
			tail.push( [ --p, --q ] );
		}
		appendAll( result, tail.reverse() );
	};
	for ( const [ wa, wb ] of diff(
		wordsA.map( ( w ) => w.text ),
		wordsB.map( ( w ) => w.text )
	) ) {
		const sa = wordsA[ wa ].start;
		const sb = wordsB[ wb ].start;
		gap( sa, sb );
		const length = wordsA[ wa ].length;
		for ( let t = 0; t < length; t++ ) {
			result.push( [ sa + t, sb + t ] );
		}
		i = sa + length;
		j = sb + length;
	}
	gap( a.length, b.length );
	return result;
}

/**
 * Splits characters into words; anything else is one by itself.
 * @param tokens
 */
export function words( tokens: string[] ) {
	const list: Array< { start: number; length: number; text: string } > = [];
	for ( let i = 0; i < tokens.length; ) {
		let end = i + 1;
		if ( WORD.test( tokens[ i ] ) && [ ...tokens[ i ] ].length === 1 ) {
			while (
				end < tokens.length &&
				[ ...tokens[ end ] ].length === 1 &&
				WORD.test( tokens[ end ] )
			) {
				end++;
			}
		}
		list.push( {
			start: i,
			length: end - i,
			text: tokens.slice( i, end ).join( '\u0000' ),
		} );
		i = end;
	}
	return list;
}

/**
 * Longest increasing subsequence: the items that kept their relative order.
 *
 * @param values Numbers.
 * @return The indexes of the items of one longest increasing subsequence.
 */
export function longestIncreasing( values: number[] ): number[] {
	const tails: number[] = [];
	const previous: number[] = [];
	values.forEach( ( value, index ) => {
		let low = 0;
		let high = tails.length;
		while ( low < high ) {
			const mid = Math.floor( ( low + high ) / 2 );
			if ( values[ tails[ mid ] ] < value ) {
				low = mid + 1;
			} else {
				high = mid;
			}
		}
		previous[ index ] = low ? tails[ low - 1 ] : -1;
		tails[ low ] = index;
	} );
	const result: number[] = [];
	let at = tails.length ? tails[ tails.length - 1 ] : -1;
	while ( at >= 0 ) {
		result.push( at );
		at = previous[ at ];
	}
	return result.reverse();
}
