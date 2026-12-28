/**
 * Strict comparison of post content: every tag, text and block attribute, in
 * a form that is the same for the same markup. Attribute order does not count.
 * Left out on purpose: `metadata` (note links and import hashes, which decided
 * notes leave behind), and image addresses and ids, which the import replaces.
 */
import { parseBlocks } from '../../src/core/blocks.ts';

const sorted = ( value ) => {
	if ( Array.isArray( value ) ) {
		return value.map( sorted );
	}
	if ( value && typeof value === 'object' ) {
		return Object.fromEntries(
			Object.keys( value )
				.sort()
				.map( ( key ) => [ key, sorted( value[ key ] ) ] )
		);
	}
	return typeof value === 'string' ? canonical( value ) : value;
};

const attributeOf = ( name, value ) => {
	switch ( name ) {
		case 'src':
			return 'src';
		case 'data-id':
			// A comment's anchor: the import gives the note its real id.
			return 'data-id';
		case 'class':
			value = value
				.split( /\s+/ )
				.filter( ( item ) => item && ! /^wp-image-/.test( item ) )
				.sort()
				.join( ' ' );
			return value && `class="${ value }"`;
		case 'style':
			value = value.replace( /\s*([:;,])\s*/g, '$1' ).replace( /;$/, '' );
	}
	return `${ name }="${ value }"`;
};

function canonical( html ) {
	return html
		.replace(
			/<([a-z][\w-]*)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>/gi,
			( _, tag, attributes ) => {
				const list = [
					...attributes.matchAll( /([^\s=>/]+)(?:="([^"]*)")?/g ),
				]
					.map( ( [ , name, value = '' ] ) =>
						attributeOf( name, value )
					)
					.filter( Boolean )
					.sort();
				return `<${ [ tag, ...list ].join( ' ' ) }>`;
			}
		)
		.replaceAll( '&nbsp;', '\u00A0' )
		.trim();
}

const blockOf = ( block ) => {
	const { metadata, id, ...attrs } = block.attrs ?? {};
	return [
		block.name,
		sorted( attrs ),
		block.innerContent
			.map( ( piece ) =>
				typeof piece === 'string' ? canonical( piece ) : '\uFFFC'
			)
			.filter( Boolean ),
		block.innerBlocks.map( blockOf ),
	];
};

const markupOf = ( content ) =>
	parseBlocks( content )
		.filter( ( block ) => block.name )
		.map( ( block ) => JSON.stringify( blockOf( block ) ) );

export function compareMarkup( expected, actual ) {
	const a = markupOf( expected );
	const b = markupOf( actual );
	let at = 0;
	while ( at < a.length && a[ at ] === b[ at ] ) {
		at++;
	}
	if ( at === a.length && a.length === b.length ) {
		return { pass: true, failures: [] };
	}
	const [ x, y ] = [ a[ at ] ?? '(nothing)', b[ at ] ?? '(nothing)' ];
	let from = 0;
	while ( from < x.length && x[ from ] === y[ from ] ) {
		from++;
	}
	from = Math.max( 0, from - 60 );
	return {
		pass: false,
		failures: [
			{
				category: 'markup',
				where: `block ${ at + 1 }`,
				expected: x.slice( from, from + 300 ),
				actual: y.slice( from, from + 300 ),
			},
		],
	};
}
