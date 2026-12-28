/** Settings of blocks that a Word file does not get. */
import { parseBlocks } from './blocks.ts';
import type { Block } from './blocks.ts';
import { attributeOf, formatOf, parseRichText } from './html.ts';

/** What says nothing about the text, or is read from elsewhere. */
const IGNORED = new Set( [
	'metadata',
	'lock',
	'placeholder',
	'id',
	'sizeSlug',
	'linkDestination',
	// A style of numbers has a notice of its own.
	'start',
	'type',
	'ordered',
	'level',
] );

/** Attributes that are written, by block. */
const WRITTEN: Record< string, string[] > = {
	'core/image': [ 'url', 'alt', 'width', 'height', 'href', 'caption' ],
	'core/table': [ 'head', 'body', 'foot', 'caption' ],
};

/** Attributes a suggestion can propose that are written, by block. */
const PROPOSED: Record< string, string[] > = {
	'core/heading': [ 'level' ],
	'core/table': [ 'head', 'body', 'foot' ],
};

/** The first name that fits is used. */
const NAMES: Array< [ RegExp, string ] > = [
	[ /reversed/, 'counting down in a list' ],
	[ /backgroundColor|gradient|color\.background/, 'background color' ],
	[ /color/i, 'color' ],
	[ /fontSize|fitText/, 'text size' ],
	[ /fontFamily/, 'font' ],
	[ /typography|dropCap/, 'typography' ],
	[ /hasFixedLayout/, 'column width' ],
	[ /border/i, 'border' ],
	[ /spacing|minHeight|dimensions|layout/, 'spacing' ],
	[ /align/i, 'alignment' ],
	[ /width|height|scale|aspectRatio/i, 'image size' ],
	[ /start/, 'the number a list starts with' ],
	[ /type/, 'the style of list numbers' ],
	[ /ordered|level/, 'the kind of a list or heading' ],
	[ /className|anchor/, 'CSS class or anchor' ],
	[ /alt|url|caption/, 'image or caption' ],
];

const nameOf = ( path: string ) =>
	NAMES.find( ( [ pattern ] ) => pattern.test( path ) )?.[ 1 ] ??
	'other block settings';

/**
 * Each value in an object, by its path.
 * @param value
 * @param path
 */
function valuesOf( value: unknown, path = '' ): Array< [ string, string ] > {
	return value && typeof value === 'object' && ! Array.isArray( value )
		? Object.entries( value ).flatMap( ( [ name, inner ] ) =>
				valuesOf( inner, path ? `${ path }.${ name }` : name )
			)
		: [ [ path, JSON.stringify( value ?? null ) ] ];
}

/**
 * Settings of a block that are not written.
 * @param block
 * @param block.name
 * @param block.attrs
 * @param withoutSize Whether the file has a size for its picture.
 */
function settingsOf(
	{ name, attrs }: Block,
	withoutSize: ( key: string ) => boolean
): Array< [ string, string ] > {
	const isText = name === 'core/paragraph' || name === 'core/heading';
	const written = WRITTEN[ name! ] ?? [];
	const own: Array< [ string, string ] > = [];
	for ( const [ attribute, value ] of Object.entries( attrs ) ) {
		if (
			IGNORED.has( attribute ) ||
			written.includes( attribute ) ||
			value === undefined
		) {
			continue;
		}
		const isAlignment =
			name === 'core/image' &&
			attribute === 'align' &&
			[ 'left', 'center', 'right' ].includes( value );
		if ( ! isAlignment ) {
			own.push(
				...valuesOf( value, attribute ).filter(
					( [ path ] ) =>
						! ( isText && path === 'style.typography.textAlign' )
				)
			);
		}
	}
	if ( name === 'core/image' ) {
		const { width, height } = attrs;
		const inPixels = [ width, height ].some( ( value ) =>
			/^[\d.]+(?:px)?$/.test( String( value ?? '' ) )
		);
		const key = attrs.metadata?.docx?.k;
		if (
			! inPixels &&
			( width || height || ( key && withoutSize( key ) ) )
		) {
			own.push( [ 'width', JSON.stringify( [ width, height ] ) ] );
		}
	}
	const marker = attrs.metadata?.suggestion;
	for ( const { type, after } of marker && typeof marker === 'object'
		? [ marker, ...( Array.isArray( marker.nested ) ? marker.nested : [] ) ]
		: [] ) {
		if ( type !== 'pending-attributes' || ! after ) {
			continue;
		}
		for ( const [ path, value ] of valuesOf( after ) ) {
			const isWritten =
				PROPOSED[ name! ]?.includes( path ) ||
				( isText &&
					[ 'level', 'style', 'style.typography.textAlign' ].includes(
						path
					) );
			if ( ! isWritten && ! IGNORED_PROPOSALS.has( path ) ) {
				own.push( [ `proposed ${ path }`, value ] );
			}
		}
	}
	return own;
}

const IGNORED_PROPOSALS = new Set( [ 'metadata', 'content' ] );

/**
 * Looks inside text that are not written, with a name for each.
 * @param content
 */
function looksOf( content: string ): string[] {
	const names: string[] = [];
	const { length } = [ ...content.matchAll( /<a\s[^>]*\starget="_blank"/g ) ];
	names.push( ...Array( length ).fill( 'opening links in a new tab' ) );
	for ( const [ tag ] of content.matchAll(
		/<mark\s[^>]*class="[^"]*has-inline-color[^"]*"[^>]*>/g
	) ) {
		const [ run ] = parseRichText( `${ tag }x</mark>` );
		const { color, highlight } = formatOf( run.marks );
		const names_ = attributeOf( run.marks[ 0 ], 'class' ) ?? '';
		if (
			( /has-(?!inline|background)[\w-]+-color/.test( names_ ) &&
				! color ) ||
			( /-background-color/.test( names_ ) && ! highlight )
		) {
			names.push( 'theme colors in text' );
		}
	}
	return names;
}

function* allBlocks( blocks: Block[] ): Generator< Block > {
	for ( const block of blocks ) {
		yield block;
		yield* allBlocks( block.innerBlocks );
	}
}

/**
 * Names of settings made in the post that its Word file does not have.
 *
 * @param content  The post.
 * @param imported The post as it was imported: what it has is in the file.
 * @return How often each is there.
 */
export function unwrittenSettings(
	content: string,
	imported: string
): Map< string, number > {
	const counts = new Map< string, number >();
	const count = ( name: string, by = 1 ) =>
		counts.set( name, ( counts.get( name ) ?? 0 ) + by );
	const known = new Map< string, Set< string > >();
	const sized = new Set< string >();
	const keyOf = ( { name, attrs }: Block ) =>
		attrs.metadata?.docx?.k ?? `${ name }`;
	for ( const block of allBlocks( parseBlocks( imported ) ) ) {
		const key = keyOf( block );
		const values = known.get( key ) ?? new Set();
		known.set( key, values );
		settingsOf( block, () => false ).forEach( ( [ path, value ] ) =>
			values.add( `${ path } ${ value }` )
		);
		if ( block.name === 'core/image' && block.attrs.width ) {
			sized.add( key );
		}
	}
	for ( const block of allBlocks( parseBlocks( content ) ) ) {
		const values = known.get( keyOf( block ) );
		const names = new Set(
			settingsOf( block, ( key ) => sized.has( key ) )
				.filter(
					( [ path, value ] ) =>
						! values?.has( `${ path } ${ value }` )
				)
				.map( ( [ path ] ) => nameOf( path ) )
		);
		names.forEach( ( name ) => count( name ) );
	}
	const before = looksOf( imported );
	for ( const name of new Set( looksOf( content ) ) ) {
		const more =
			looksOf( content ).filter( ( item ) => item === name ).length -
			before.filter( ( item ) => item === name ).length;
		if ( more > 0 ) {
			count( name, more );
		}
	}
	return counts;
}
