import { strict as assert } from 'node:assert';
// The core has no build step, so its tests run in Node alone.
import { test } from 'node:test';
import { diff, diffWords, longestIncreasing } from '../../src/core/diff.ts';

function lcs( a: string[], b: string[] ) {
	const t = Array.from( { length: a.length + 1 }, () =>
		new Array( b.length + 1 ).fill( 0 )
	);
	for ( let i = 1; i <= a.length; i++ ) {
		for ( let j = 1; j <= b.length; j++ ) {
			t[ i ][ j ] =
				a[ i - 1 ] === b[ j - 1 ]
					? t[ i - 1 ][ j - 1 ] + 1
					: Math.max( t[ i - 1 ][ j ], t[ i ][ j - 1 ] );
		}
	}
	return t[ a.length ][ b.length ];
}

test( 'still finds what is the same after thousands of edits', () => {
	const words = ( change: boolean ) =>
		Array.from( { length: 3000 }, ( _item, i ) => [
			`word${ i }`,
			' ',
			change ? `new${ i }` : `old${ i }`,
			' ',
		] ).flat();
	const matches = diff( words( false ), words( true ) );
	assert.equal( matches.length, 9000 );
	assert.ok( matches.every( ( [ x, y ] ) => x === y ) );
} );

test( 'diff finds a longest common subsequence', () => {
	let seed = 7;
	const random = () => ( seed = ( seed * 16807 ) % 2147483647 ) / 2147483647;
	const list = () =>
		Array.from( { length: Math.floor( random() * 14 ) }, () =>
			'abcd'.charAt( Math.floor( random() * 4 ) )
		);
	for ( let i = 0; i < 3000; i++ ) {
		const a = list();
		const b = list();
		for ( const matches of [ diff( a, b ), diffWords( a, b ) ] ) {
			let last = [ -1, -1 ];
			for ( const [ x, y ] of matches ) {
				assert.equal( a[ x ], b[ y ] );
				assert.ok( x > last[ 0 ] && y > last[ 1 ] );
				last = [ x, y ];
			}
		}
		assert.equal( diff( a, b ).length, lcs( a, b ) );
	}
} );

test( 'diffWords keeps unrelated words apart', () => {
	const a = [ ...'the quick fox' ];
	const b = [ ...'the slow fox' ];
	assert.deepEqual(
		diffWords( a, b )
			.map( ( [ x ] ) => a[ x ] )
			.join( '' ),
		'the  fox'
	);
} );

test( 'longestIncreasing', () => {
	assert.deepEqual( longestIncreasing( [ 3, 0, 1, 2 ] ), [ 1, 2, 3 ] );
} );
