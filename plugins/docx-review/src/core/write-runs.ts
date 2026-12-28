/**
 * Regenerates the content of edited paragraphs from their original XML.
 *
 * Three versions of the text are lined up: the characters of the XML, the
 * characters of the blocks an import makes from it, and the characters of the
 * blocks as they are now. A character that is still there keeps its run, with
 * every property and every element around it; what the blocks never showed
 * (fields, bookmarks, embedded objects) stays where it was; only new text gets
 * new runs, which take the properties of the text beside them.
 */
import { diffWords, words } from './diff.ts';
import { addTo } from './write-lists.ts';
import {
	attributeOf,
	formatOf,
	hasClass,
	OBJECT,
	parseRichText,
	LINKED_PICTURE,
	PLACEHOLDER,
	TAB,
} from './html.ts';
import type { InlineObject, Mark } from './html.ts';
import type { TextFormat } from './types.ts';
import { attr, child, childElements, escapeText } from './xml.ts';
import type { XmlElement } from './xml.ts';
import { symbolFontText, symbolText } from './read-symbols.ts';
import { appendAll } from './append-all.ts';
import {
	applyFormat,
	Properties,
	propertiesXml,
	sameFormat,
} from './write-props.ts';

/** One character of a block's rich text. */
export interface Token {
	text: string;
	marks: Mark[];
	object?: InlineObject;
}

/** Suggestions on a character, each as a string that identifies it. */
export interface Status {
	inserts: string[];
	deletes: string[];
	formats: string[];
}

export interface BaseParagraph {
	source: XmlElement;
	tokens: Token[];
	status: ( token: Token ) => Status;
	/** Whether the block is still there. */
	kept: boolean;
}

export interface NextParagraph {
	tokens: Token[];
	status: ( token: Token ) => Status;
	/** Index of the base paragraph it continues. */
	base?: number;
	/** Extra XML before the token with this index (comment ranges). */
	anchors?: Array< { at: number; xml: string } >;
	/** What the block said when the file was imported. */
	former?: () => Pick< FormerText, 'tokens' | 'places' > | undefined;
	/** Whether it is a heading, which does not show that text is bold. */
	isHeading?: boolean;
}

export interface FormerText {
	tokens: Token[];
	/** For each token there is now, the one it was or that was in its place. */
	places: Array< number | undefined >;
	/** How many are still there. */
	kept: number;
}

/**
 * Lines up what a block says with what it said.
 * @param tokens What it said.
 * @param now
 */
export function formerText( tokens: Token[], now: Token[] ): FormerText {
	const matches = diffWords( tokens.map( keyOf ), now.map( keyOf ) );
	const places: FormerText[ 'places' ] = now.map( () => undefined );
	let [ x, y ] = [ 0, 0 ];
	for ( const [ i, j ] of [ ...matches, [ tokens.length, now.length ] ] ) {
		if ( x < i ) {
			places.fill( x, y, j );
		}
		if ( j < now.length ) {
			places[ j ] = i;
		}
		[ x, y ] = [ i + 1, j + 1 ];
	}
	return { tokens, places, kept: matches.length };
}

export interface PictureChange {
	alt?: string;
	/** In pixels. */
	width?: number;
	height?: number;
}

/**
 * What the post says about a picture.
 * @param object
 */
export function pictureOf( object: InlineObject ) {
	const style = attributeOf( object, 'style' ) ?? '';
	const measure = ( property: string ) => {
		const value = new RegExp(
			`(?:^|;)\\s*${ property }:\\s*([\\d.]+)px`
		).exec( style )?.[ 1 ];
		return value ? Math.round( Number( value ) ) : undefined;
	};
	return {
		src: attributeOf( object, 'src' ) ?? '',
		alt: attributeOf( object, 'alt' ) ?? '',
		width: measure( 'width' ),
		height: measure( 'height' ),
	};
}

export interface RunContext {
	/** Prefix of the WordprocessingML names in the file. */
	prefix: string;
	/** `w:id`, `w:author` and `w:date` for a suggestion. */
	revision: ( status: string ) => string;
	/** The format before a suggested formatting change. */
	formatBefore: ( status: string, format: TextFormat ) => TextFormat;
	/** Paragraphs one block shows as one, by the first of them. */
	joined: Map< XmlElement, XmlElement[] >;
	/** The attribute that makes a `w:hyperlink` point somewhere. */
	/** Attributes of a link, or undefined if Word must not open the address. */
	link: ( href: string ) => string | undefined;
	/** Run content for a new image or footnote anchor, '' for none. */
	object: ( object: InlineObject ) => {
		content: string;
		/** Run properties it always has. */
		properties?: string;
	};
	/**
	 * Run content with a picture, described or sized in another way. Undefined
	 * when that cannot be done.
	 */
	picture: ( xml: string, change: PictureChange ) => string | undefined;
	freshId: () => string;
	/** Whether a suggestion was in the file when it was imported. */
	isFromFile: ( id: string ) => boolean;
	/** The text before what is written anew was taken out. */
	originals: () => Originals;
	/** Changes on paragraph marks of the file that are in the new one. */
	marks: Set< XmlElement >;
	/** Hears of text that is now marked as inserted or deleted. */
	onMark: ( local: 'ins' | 'del', suggestion: string, text: string ) => void;
	/** Called for a field that goes though other text took its place. */
	onField: () => void;
	/**
	 * Whether this is another try, for a file that differed from the post: less
	 * is taken for granted about the paragraphs of the source.
	 */
	isRetry: boolean;
}

const REVISIONS = new Set( [ 'w:ins', 'w:del', 'w:moveFrom', 'w:moveTo' ] );
const isInsertion = ( { tag }: { tag: string } ) =>
	tag === 'w:ins' || tag === 'w:moveTo';
const isDeletion = ( { tag }: { tag: string } ) =>
	tag === 'w:del' || tag === 'w:moveFrom';
const RANGE =
	/^w:(bookmark|commentRange|perm|moveFromRange|moveToRange|customXml\w+Range)(Start|End)$/;

/** An element around runs, from the file or new. */
interface Wrapper {
	tag: string;
	open: string;
	close: string;
	used?: boolean;
}

/** One character of the XML, or one element that shows no text. */
interface Atom {
	/** As it shows; '' when it has none. */
	text: string;
	/** As it is stored, when that differs: symbol fonts. */
	stored?: string;
	/** The `w:r`, unless the element stands outside runs. */
	run?: XmlElement;
	item: XmlElement;
	chain: Wrapper[];
	paragraph: number;
	field?: Field;
	/** The character of the imported block that shows it, and its place. */
	token?: Token;
	at?: number;
	before?: Status;
	/** Suggestions on it now; unset when the text is gone. */
	after?: Status;
	dropped?: boolean;
	/** Whether other text was put in its place. */
	isReplaced?: boolean;
	/** Whether that text is written before it. */
	isCovered?: boolean;
}

interface Field {
	visible: Atom[];
	/** Suggestions that delete everything the field shows. */
	deletes: string[];
}

interface Piece {
	chain: Wrapper[];
	/** XML that stands outside runs. */
	outside?: string;
	run?: XmlElement;
	properties: string;
	/** The element of a run it is, or is a character of. */
	item?: XmlElement;
	text?: string;
	/** Content of a new run. */
	content?: string;
	/** Nothing about the run changed. */
	untouched: boolean;
}

/**
 * The label of something the block cannot show is not text to write.
 * @param mark
 */
const isPlaceholder = ( mark: Mark ) => hasClass( mark, PLACEHOLDER );

/**
 * Splits rich text HTML into characters.
 * @param html
 */
export function tokensOf( html: string ): Token[] {
	const tokens: Token[] = [];
	for ( const { text, marks, object } of parseRichText( html ) ) {
		if ( object ) {
			tokens.push( { text: OBJECT, marks, object } );
			continue;
		}
		for ( const character of text ) {
			tokens.push( { text: character, marks } );
		}
	}
	return tokens;
}

/**
 * Footnotes of the file have several ids, for the text before and after its
 * changes and for each copy of the anchor. This is the part they share.
 * @param id
 */
export function noteKey( id: string ): string;
export function noteKey( id: string | undefined ): string | undefined;
export function noteKey( id: string | undefined ) {
	return id?.replace( /^(docx-fn-[ef]-?\w*?)(?:-[ra])?(?:-\d+)?$/, '$1' );
}

/**
 * What characters are compared by: white space the editor swaps is equal.
 * @param root0
 * @param root0.text
 * @param root0.marks
 * @param root0.object
 */
export function keyOf( { text, marks, object }: Token ): string {
	if ( marks.some( isPlaceholder ) ) {
		return `label ${ text }`;
	}
	if ( object ) {
		return (
			OBJECT +
			( noteKey( attributeOf( object, 'data-fn' ) ) ??
				`${ object.tag } ${ attributeOf( object, 'src' ) ?? '' }` )
		);
	}
	return text === '\u00a0' ? ' ' : text;
}

/**
 * Whether a character starts the label of a picture from another site.
 * @param token
 * @param previous
 */
export function startsPicture( token: Token, previous?: Token ): boolean {
	const label = token.marks.find( ( mark ) =>
		hasClass( mark, LINKED_PICTURE )
	);
	// The labels of pictures side by side are one element.
	return (
		!! label &&
		token.text === '[' &&
		( previous?.text === ']' || ! previous?.marks.includes( label ) )
	);
}

/**
 * What the characters of a block are compared by. The first of the label of a
 * linked picture stands for the picture.
 * @param tokens
 */
function keysOf( tokens: Token[] ): string[] {
	const keys = tokens.map( keyOf );
	for ( const { at, text } of labelsOf( tokens ) ) {
		keys[ at ] = `label ${ text }`;
	}
	return keys;
}

/**
 * The labels of pictures from another site.
 * @param tokens
 */
function labelsOf( tokens: Token[] ) {
	const labels: Array< { at: number; text: string } > = [];
	tokens.forEach( ( token, i ) => {
		if ( startsPicture( token, tokens[ i - 1 ] ) ) {
			labels.push( { at: i, text: token.text } );
		} else if (
			labels.length &&
			token.marks.some( ( mark ) => hasClass( mark, LINKED_PICTURE ) )
		) {
			labels[ labels.length - 1 ].text += token.text;
		}
	} );
	return labels;
}

const slice = ( element: XmlElement ) =>
	element.src.slice( element.start, element.end );

function wrapperOf( element: XmlElement ): Wrapper {
	const inner = child( element, 'w:sdtContent' ) ?? element;
	return {
		tag: element.tag,
		open: element.src.slice( element.start, inner.innerStart ),
		close: element.src.slice( inner.innerEnd, element.end ),
	};
}

const CONTAINERS = new Set( [
	...REVISIONS,
	'w:hyperlink',
	'w:smartTag',
	'w:sdt',
	'w:fldSimple',
	'w:customXml',
	'w:dir',
	'w:bdo',
] );

const isText = ( item: XmlElement ) =>
	item.tag === 'w:t' || item.tag === 'w:delText';

function valueOf( item: XmlElement ): string {
	let value = '';
	for ( const node of item.children ) {
		value += node.type === 'text' ? node.value : '';
	}
	return value;
}

/**
 * Letters are compared in one case: capitals may be a style of the file.
 * @param text
 */
const letter = ( text: string ) => {
	if ( text === '\u00a0' ) {
		return ' ';
	}
	// Which i is the capital of which depends on the language of the text.
	return /^[Iiİı]$/.test( text ) ? 'i' : text.toLowerCase();
};

/**
 * Splits the characters of a block over the paragraphs they come from.
 *
 * @param sources Paragraphs of the file.
 * @param tokens  Characters that show them, with a line break between
 *                paragraphs when `isLines`.
 * @param isLines Whether the block has the paragraphs as lines.
 * @return For each token the index of its paragraph, or -1 for the line break
 *         that ends one.
 */
export function assignTokens(
	sources: XmlElement[],
	tokens: Token[],
	isLines: boolean
): number[] {
	const letters: string[] = [];
	const owners: number[] = [];
	sources.forEach( ( source, index ) => {
		if ( index && isLines ) {
			letters.push( '\n' );
			owners.push( -1 );
		}
		for ( const { text } of readAtoms( source, index ) ) {
			if ( text ) {
				letters.push( letter( text ) );
				owners.push( index );
			}
		}
	} );
	const result: number[] = tokens.map( () => -2 );
	for ( const [ x, y ] of diffWords(
		letters,
		tokens.map( ( { text } ) => letter( text ) )
	) ) {
		result[ y ] = owners[ x ];
	}
	let current = 0;
	return result.map( ( owner ) => {
		if ( owner >= 0 ) {
			current = owner;
		} else if ( owner === -1 ) {
			current++;
			return -1;
		}
		return current;
	} );
}

/**
 * Reads the characters and other elements of a paragraph.
 * @param run
 */
function fontOf( run?: XmlElement ): string {
	const fonts = child( child( run, 'w:rPr' ), 'w:rFonts' );
	return attr( fonts, 'w:ascii' ) ?? attr( fonts, 'w:hAnsi' ) ?? '';
}

/**
 * Whether letters in this run show as symbols.
 * @param run
 */
function hasSymbolFont( run?: XmlElement ): boolean {
	return symbolFontText( fontOf( run ), 'a' ) !== 'a';
}

function readAtoms( source: XmlElement, paragraph: number ): Atom[] {
	const atoms: Atom[] = [];
	const visit = ( parent: XmlElement, chain: Wrapper[] ) => {
		for ( const element of childElements( parent ) ) {
			const { tag } = element;
			if ( tag === 'w:pPr' || tag === 'w:fldData' ) {
				continue;
			}
			if ( tag === 'w:r' ) {
				const font = fontOf( element );
				for ( const item of childElements( element ) ) {
					if ( item.tag === 'w:rPr' ) {
						continue;
					}
					const base = { run: element, item, chain, paragraph };
					if ( ! isText( item ) ) {
						atoms.push( { text: textOf( item ), ...base } );
						continue;
					}
					const characters = [ ...valueOf( item ) ];
					for ( const stored of characters.length
						? characters
						: [ '' ] ) {
						atoms.push( {
							text: symbolFontText( font, stored ),
							stored,
							...base,
						} );
					}
				}
			} else if ( CONTAINERS.has( tag ) ) {
				visit( child( element, 'w:sdtContent' ) ?? element, [
					...chain,
					wrapperOf( element ),
				] );
			} else {
				atoms.push( { text: '', item: element, chain, paragraph } );
			}
		}
	};
	visit( source, [] );
	readFields( atoms );
	return atoms;
}

function textOf( item: XmlElement ): string {
	switch ( item.tag ) {
		case 'w:tab':
		case 'w:ptab':
			return TAB;
		case 'w:br':
			return /^(page|column)$/.test( attr( item, 'w:type' ) ?? '' )
				? '\f'
				: '\n';
		case 'w:cr':
			return '\n';
		case 'w:noBreakHyphen':
			return '\u2011';
		case 'w:softHyphen':
			return '\u00ad';
		case 'w:sym':
			return symbolText( attr( item, 'w:font' ), attr( item, 'w:char' ) );
		case 'w:drawing':
		case 'w:pict':
		case 'w:object':
		case 'mc:AlternateContent':
		case 'w:footnoteReference':
		case 'w:endnoteReference':
			return OBJECT;
	}
	return '';
}

function readFields( atoms: Atom[] ) {
	const open: Field[] = [];
	for ( const atom of atoms ) {
		const type =
			atom.item.tag === 'w:fldChar'
				? attr( atom.item, 'w:fldCharType' )
				: undefined;
		if ( type === 'begin' ) {
			open.push( { visible: [], deletes: [] } );
		}
		atom.field = open[ open.length - 1 ];
		if ( atom.text ) {
			for ( const field of open ) {
				field.visible.push( atom );
			}
		}
		if ( type === 'end' ) {
			open.pop();
		}
	}
}

/**
 * A field goes, or is proposed to go, with everything it shows.
 * @param atoms
 * @param onField
 */
function decideFields( atoms: Atom[], onField: () => void ) {
	const seen = new Set< Field >();
	for ( const { field } of atoms ) {
		if ( ! field || seen.has( field ) ) {
			continue;
		}
		seen.add( field );
		const shown = field.visible.filter( ( item ) => item.token );
		if (
			shown.length &&
			! shown.some( ( item ) => item.after || item.isReplaced )
		) {
			if ( shown.some( ( item ) => item.isCovered ) ) {
				onField();
			}
			for ( const atom of atoms ) {
				if ( atom.field === field && ! RANGE.test( atom.item.tag ) ) {
					atom.dropped = true;
				}
			}
		} else if (
			shown.some(
				( { before, after } ) =>
					after && ! sameList( before?.deletes ?? [], after.deletes )
			) &&
			shown.every( ( item ) => ! item.after || item.after.deletes.length )
		) {
			field.deletes = shown.find(
				( item ) => item.after
			)!.after!.deletes;
		}
	}
}

/**
 * Reads a paragraph, and finds the characters that its block shows.
 * @param paragraph
 * @param index
 */
function alignAtoms( paragraph: BaseParagraph, index: number ): Atom[] {
	const own = readAtoms( paragraph.source, index );
	const visible = own.filter( ( atom ) => atom.text );
	for ( const [ x, y ] of diffWords(
		visible.map( ( atom ) => letter( atom.text ) ),
		paragraph.tokens.map( ( token, i, tokens ) => {
			if ( startsPicture( token, tokens[ i - 1 ] ) ) {
				return OBJECT;
			}
			return token.marks.some( isPlaceholder )
				? ''
				: letter( token.text );
		} )
	) ) {
		const atom = visible[ x ];
		atom.at = y;
		atom.token = paragraph.tokens[ y ];
		atom.before = paragraph.status( atom.token );
	}
	return own;
}

const isSpace = ( token?: Token ) =>
	!! token && ! token.object && /^\s$/.test( token.text );

/**
 * The text of a file before anything of it was taken out to be written anew.
 * Text that is written again looks as it did there.
 */
export class Originals {
	private paragraphs: BaseParagraph[];
	private words: Array< { text: string; at: number; paragraph: number } > =
		[];
	private places = new Map< string, number[] >();
	private atoms = new Map< number, Map< number, Atom > >();

	private readEarlier?: () => BaseParagraph[];
	private earlier?: Originals;

	/**
	 * @param paragraphs
	 * @param readEarlier Where to look for text that is not there.
	 */
	constructor(
		paragraphs: BaseParagraph[],
		readEarlier?: () => BaseParagraph[]
	) {
		this.paragraphs = paragraphs;
		this.readEarlier = readEarlier;
		paragraphs.forEach( ( { tokens }, paragraph ) => {
			for ( const { text, start } of words( keysOf( tokens ) ) ) {
				addTo( this.places, text, this.words.length );
				this.words.push( { text, at: start, paragraph } );
			}
		} );
	}

	/**
	 * Finds the same text in the file.
	 * @param tokens
	 * @param among  Places of the characters to look for.
	 */
	find(
		tokens: Token[],
		among: Set< number | undefined >
	): Map< number, Atom > {
		const result = new Map< number, Atom >();
		const copies = words( keysOf( tokens ) ).filter(
			( { start, length } ) =>
				Array.from( { length }, ( _, t ) => start + t ).some( ( t ) =>
					among.has( t )
				)
		);
		const isThere = ( i: number ) => {
			const word = this.words[ i ];
			return !! word && this.atomsOf( word.paragraph ).has( word.at );
		};
		const lengthOf = ( i: number, k: number ) => {
			let size = 0;
			while (
				size < 12 &&
				copies[ k + size ] &&
				this.words[ i + size ]?.text === copies[ k + size ].text &&
				isThere( i + size )
			) {
				size++;
			}
			return size;
		};
		let last = -1;
		copies.forEach( ( { start, length, text }, k ) => {
			if (
				last < 0 ||
				this.words[ last + 1 ]?.text !== text ||
				! isThere( last + 1 )
			) {
				let most = 0;
				for ( const i of this.places.get( text )?.slice( 0, 50 ) ??
					[] ) {
					const size = lengthOf( i, k );
					if ( size > most ) {
						most = size;
						last = i;
					}
				}
				if ( ! most ) {
					last = -1;
					return;
				}
			} else {
				last++;
			}
			const { at, paragraph } = this.words[ last ];
			const atoms = this.atomsOf( paragraph );
			for (
				let t = 0;
				t < length || isSpace( tokens[ start + t ] );
				t++
			) {
				const atom = atoms.get( at + t );
				if ( t >= length && ! isSpace( atom?.token ) ) {
					break;
				}
				if ( atom ) {
					result.set( start + t, atom );
				}
			}
		} );
		const missing = new Set( among );
		for ( const at of result.keys() ) {
			missing.delete( at );
		}
		if ( missing.size && this.readEarlier ) {
			this.earlier ??= new Originals( this.readEarlier() );
			for ( const [ at, atom ] of this.earlier.find( tokens, missing ) ) {
				if ( ! result.has( at ) ) {
					result.set( at, atom );
				}
			}
		}
		return result;
	}

	private atomsOf( paragraph: number ): Map< number, Atom > {
		let atoms = this.atoms.get( paragraph );
		if ( ! atoms ) {
			atoms = new Map();
			for ( const atom of alignAtoms(
				this.paragraphs[ paragraph ],
				paragraph
			) ) {
				if ( atom.at !== undefined ) {
					atoms.set( atom.at, atom );
				}
			}
			this.atoms.set( paragraph, atoms );
		}
		return atoms;
	}
}

/**
 * The character of a heading as a paragraph would show it.
 * @param atom
 * @param atom.run
 * @param atom.token
 */
function withBold( { run, token }: Atom ): Token {
	const bold = child( child( run, 'w:rPr' ), 'w:b' );
	const isOn =
		!! bold &&
		! formatOf( token!.marks ).bold &&
		! /^(?:0|false|off)$/.test( attr( bold, 'w:val' ) ?? '' );
	return isOn
		? {
				...token!,
				marks: [ { tag: 'strong', attrs: [] }, ...token!.marks ],
			}
		: token!;
}

/** Marks a position whose character is new. */
const NEW = -1;
/** Marks a character the import made up; the file has no text for it. */
const VIRTUAL = -2;

const MARK: Token = { text: '¶', marks: [] };

/**
 * Writes the content of paragraphs, without their `w:pPr`.
 *
 * @param base    Paragraphs of the file, with the text an import shows.
 * @param next    Paragraphs wanted, in order.
 * @param context What the package provides.
 * @return The XML inside each wanted paragraph.
 */
export function writeRuns(
	base: BaseParagraph[],
	next: NextParagraph[],
	context: RunContext
): string[] {
	const atoms: Atom[] = [];
	const paragraphEnd: number[] = [];
	const baseTokens: Token[] = [];
	const paragraphOf: number[] = [];
	/** Index of the atom that shows each base token. */
	const atomOf: number[] = [];
	base.forEach( ( paragraph, index ) => {
		const own = alignAtoms( paragraph, index );
		own.forEach( ( { at }, i ) => {
			if ( at !== undefined ) {
				atomOf[ baseTokens.length + at ] = atoms.length + i;
			}
		} );
		appendAll( atoms, own );
		paragraphEnd.push( atoms.length );
		appendAll( baseTokens, paragraph.tokens );
		baseTokens.push( MARK );
		appendAll(
			paragraphOf,
			paragraph.tokens.map( () => index ).concat( index )
		);
	} );

	const nextTokens: Token[] = [];
	const owners: NextParagraph[] = [];
	const starts: number[] = [];
	for ( const paragraph of next ) {
		starts.push( nextTokens.length );
		appendAll( nextTokens, paragraph.tokens );
		nextTokens.push( MARK );
		for ( let i = 0; i <= paragraph.tokens.length; i++ ) {
			owners.push( paragraph );
		}
	}
	const source: number[] = nextTokens.map( () => NEW );
	const nextKeys = keysOf( nextTokens );
	// A picture whose label was edited is still that picture.
	/** How many characters without a counterpart in the file each has. */
	const virtual = base.map( () => 0 );
	const labels = [ baseTokens, nextTokens ].map( labelsOf );
	const [ lost, changed ] = labels.map( ( own, side ) =>
		own.filter(
			( { text } ) =>
				! labels[ 1 - side ].some( ( other ) => other.text === text )
		)
	);
	changed.slice( 0, lost.length ).forEach( ( { at }, i ) => {
		nextKeys[ at ] = `label ${ lost[ i ].text }`;
	} );
	for ( const [ x, y ] of diffWords( keysOf( baseTokens ), nextKeys ) ) {
		if ( nextTokens[ y ] === MARK ) {
			continue;
		}
		const at = atomOf[ x ];
		source[ y ] =
			at ??
			( context.isRetry && ! nextTokens[ y ].marks.some( isPlaceholder )
				? NEW
				: VIRTUAL );
		if ( at !== undefined ) {
			atoms[ at ].after = owners[ y ].status( nextTokens[ y ] );
		} else if ( source[ y ] === VIRTUAL ) {
			virtual[ paragraphOf[ x ] ]++;
		}
	}
	/** For new characters, the first one of those they replace. */
	const replaced: Array< number | undefined > = [];
	next.forEach( ( { base: own, tokens }, index ) => {
		const from = starts[ index ];
		const end = own === undefined ? undefined : paragraphEnd[ own ];
		let at = own ? paragraphEnd[ own - 1 ] : 0;
		if ( end === undefined ) {
			at = Infinity;
		}
		for ( let i = 0; i < tokens.length; i++ ) {
			if ( source[ from + i ] >= 0 ) {
				at = source[ from + i ] + 1;
			} else if ( source[ from + i ] === NEW ) {
				let last = i;
				while (
					last < tokens.length &&
					! ( source[ from + last ] >= 0 )
				) {
					last++;
				}
				const until =
					last < tokens.length
						? source[ from + last ]
						: ( end ??
							paragraphEnd.find(
								( position ) => position >= at
							) ??
							0 );
				let gone: number | undefined;
				for ( let j = at; j < until; j++ ) {
					if ( atoms[ j ].token && ! atoms[ j ].after ) {
						if ( gone === undefined ) {
							gone = j;
							atoms[ j ].isReplaced = true;
						}
						atoms[ j ].isCovered = gone !== j;
					}
				}
				for ( ; i < last; i++ ) {
					replaced[ from + i ] = gone;
				}
				i--;
			}
		}
	} );
	// Text that a block took over from another brings along what is hidden.
	const absorbed = base.map( ( { kept }, index ) => {
		const own = atoms.filter(
			( atom ) => atom.paragraph === index && atom.token
		);
		return (
			kept ||
			own.filter( ( { after } ) => after ).length * 2 > own.length ||
			( ! own.length && virtual[ index ] > 0 )
		);
	} );
	decideFields( atoms, context.onField );
	/** The characters of the file that new ones are copies of, or replace. */
	const twins = new Map< number, Atom >();
	next.forEach( ( { former, tokens, status, isHeading }, index ) => {
		const from = starts[ index ];
		const isOpen = ( i: number ) =>
			source[ from + i ] === NEW && ! twins.has( from + i );
		const search = ( old: Token[], places: FormerText[ 'places' ] ) => {
			const wanted = new Set(
				places.filter( ( _place, i ) => isOpen( i ) )
			);
			wanted.delete( undefined );
			const found = wanted.size
				? context.originals().find( old, wanted )
				: new Map< number, Atom >();
			places.forEach( ( place, i ) => {
				const atom = found.get( place ?? -1 );
				if ( atom && isOpen( i ) ) {
					twins.set(
						from + i,
						isHeading ? atom : { ...atom, token: withBold( atom ) }
					);
				}
			} );
		};
		if ( ! tokens.some( ( _token, i ) => isOpen( i ) ) ) {
			return;
		}
		const old = former?.();
		if ( old ) {
			search( old.tokens, old.places );
		}
		// Text with a change of the file was taken out to be written anew.
		search(
			tokens,
			tokens.map( ( token, i ) => {
				const { inserts, deletes, formats } = status( token );
				return isOpen( i ) &&
					[ ...inserts, ...deletes, ...formats ].some( ( id ) =>
						context.isFromFile( id )
					)
					? i
					: undefined;
			} )
		);
	} );

	const writer = new RunWriter( context );
	let cursor = 0;
	const flush = ( pieces: Piece[], end: number ) => {
		for ( ; cursor < end; cursor++ ) {
			const atom = atoms[ cursor ];
			// All that outlives a removed paragraph are its range marks.
			if (
				! atom.token &&
				! atom.dropped &&
				( absorbed[ atom.paragraph ] || RANGE.test( atom.item.tag ) )
			) {
				pieces.push( writer.hidden( atom ) );
			}
		}
	};
	const startOf = ( paragraph: number ) =>
		paragraph ? paragraphEnd[ paragraph - 1 ] : 0;

	return next.map( ( paragraph, index ) => {
		const pieces: Piece[] = [];
		const from = starts[ index ];
		const count = paragraph.tokens.length;
		const matched = ( i: number ): Atom | undefined =>
			atoms[ source[ from + i ] ];
		/** Nearest surviving character after each position. */
		const following: Array< Atom | undefined > = [];
		for ( let i = count - 1, seen: Atom | undefined; i >= 0; i-- ) {
			following[ i ] = seen;
			seen = matched( i ) ?? seen;
		}
		if ( paragraph.base !== undefined ) {
			// Text from an earlier paragraph brings the marks before it along.
			const first = source
				.slice( from, from + count )
				.find( ( position ) => position >= 0 );
			flush(
				pieces,
				Math.min( startOf( paragraph.base ), first ?? Infinity )
			);
		}
		writer.begin( base, paragraph );
		const anchor = ( at: number ) => {
			for ( const item of paragraph.anchors ?? [] ) {
				if ( item.at === at ) {
					pieces.push( {
						chain: [],
						outside: item.xml,
						properties: '',
						untouched: false,
					} );
				}
			}
		};
		let previous: Atom | undefined;
		const isBlank = ( { text, object }: Token ) =>
			! object && ! text.trim();
		const first = paragraph.tokens.findIndex(
			( token ) => ! isBlank( token )
		);
		const last = paragraph.tokens.findLastIndex(
			( token ) => ! isBlank( token )
		);
		paragraph.tokens.forEach( ( shown, i ) => {
			anchor( i );
			if ( source[ from + i ] === VIRTUAL ) {
				return;
			}
			const atom = matched( i );
			if ( ! atom && shown.marks.some( isPlaceholder ) ) {
				return;
			}
			if ( ! atom && source[ from + i - 1 ] === VIRTUAL && i ) {
				// New text after a label comes after what the label stands for.
				const place = source
					.slice( from + i, from + count )
					.find( ( position ) => position >= 0 );
				flush(
					pieces,
					place ??
						( paragraph.base === undefined
							? cursor
							: paragraphEnd[ paragraph.base ] )
				);
			}
			const status = paragraph.status( shown );
			// The post has no-break spaces where a browser would drop ordinary
			// ones. One that is in the file is matched, and written as it was.
			const token =
				shown.text === '\u00a0' && ( i < first || i > last )
					? { ...shown, text: ' ' }
					: shown;
			if ( ! atom ) {
				// Text that stays would go with a field that is taken out.
				while (
					status &&
					! status.deletes.length &&
					atoms[ cursor ]?.field?.deletes.length &&
					attr( atoms[ cursor ].item, 'w:fldCharType' ) === 'end'
				) {
					flush( pieces, cursor + 1 );
				}
				const gone = atoms[ replaced[ from + i ] ?? -1 ];
				if ( gone ) {
					flush( pieces, replaced[ from + i ]! );
				} else if ( previous?.field && isNextWord( token ) ) {
					// Behind a page number or the like, not a part of it.
					let past = cursor;
					while (
						atoms[ past ]?.field === previous.field &&
						! atoms[ past ].token
					) {
						past++;
					}
					if (
						past > cursor &&
						attr( atoms[ past - 1 ].item, 'w:fldCharType' ) ===
							'end'
					) {
						flush( pieces, past );
					}
				}
				pieces.push(
					writer.added(
						token,
						status,
						previous,
						following[ i ],
						gone,
						twins.get( from + i )
					)
				);
				return;
			}
			flush( pieces, source[ from + i ] );
			cursor = source[ from + i ] + 1;
			pieces.push( writer.kept( atom, token, status ) );
			previous = atom;
		} );
		let end = atoms.length;
		const later = source
			.slice( from + count + 1 )
			.find( ( position ) => position >= 0 );
		if ( later !== undefined ) {
			end = later;
		}
		const nextBase = next
			.slice( index + 1 )
			.find( ( item ) => item.base !== undefined )?.base;
		if ( nextBase !== undefined ) {
			end = Math.min( end, startOf( nextBase ) );
		}
		flush( pieces, end );
		anchor( count );
		return writer.serialize( pieces );
	} );
}

/**
 * Whether text can not go on a word or number, or a link.
 * @param token
 */
const isNextWord = ( token: Token ) =>
	! /[\p{L}\p{N}]/u.test( token.text ) && ! formatOf( token.marks ).href;

const sameList = ( a: string[], b: string[] ) =>
	a.length === b.length && a.every( ( item, i ) => item === b[ i ] );

class RunWriter {
	private context: RunContext;
	private revisions = new Map< string, Wrapper >();
	private links = new Map< string, Wrapper >();
	private fallback?: XmlElement;
	private tokens: Token[] = [];

	constructor( context: RunContext ) {
		this.context = context;
	}

	begin( base: BaseParagraph[], paragraph: NextParagraph ) {
		this.revisions.clear();
		this.links.clear();
		this.tokens = paragraph.tokens;
		const own = base[ paragraph.base ?? base.length - 1 ]?.source;
		this.fallback = child( child( own, 'w:pPr' ), 'w:rPr' );
	}

	/**
	 * Something the block does not show.
	 * @param atom
	 */
	hidden( atom: Atom ): Piece {
		if ( ! atom.run ) {
			return {
				chain: atom.chain,
				outside: slice( atom.item ),
				properties: '',
				untouched: true,
			};
		}
		const deletes = atom.field?.deletes ?? [];
		const isNew = deletes.length > 0 && ! atom.chain.some( isDeletion );
		return {
			chain: isNew
				? [ ...atom.chain, this.revision( 'del', deletes ) ]
				: atom.chain,
			run: atom.run,
			item: atom.item,
			// One character, or the whole text would be written for each.
			text: isText( atom.item ) ? atom.stored : undefined,
			properties: propertiesOf( atom.run ),
			untouched: ! isNew,
		};
	}

	/**
	 * A character that is still there.
	 * @param atom
	 * @param token
	 * @param status
	 */
	kept( atom: Atom, token: Token, status: Status ): Piece {
		const before = atom.before!;
		const from = formatOf( atom.token!.marks );
		const to = formatOf( token.marks );
		let chain = atom.chain;
		if (
			! sameList( before.inserts, status.inserts ) ||
			! sameList( before.deletes, status.deletes )
		) {
			chain = chain.filter(
				( wrapper ) =>
					! ( isInsertion( wrapper ) && ! status.inserts.length ) &&
					! ( isDeletion( wrapper ) && ! status.deletes.length )
			);
			if ( status.inserts.length && ! chain.some( isInsertion ) ) {
				chain = [ ...chain, this.revision( 'ins', status.inserts ) ];
			}
			if ( status.deletes.length && ! chain.some( isDeletion ) ) {
				chain = [ ...chain, this.revision( 'del', status.deletes ) ];
			}
		}
		if ( from.href !== to.href ) {
			chain = chain.filter( ( { tag } ) => tag !== 'w:hyperlink' );
			if ( to.href ) {
				chain = [ ...this.link( to.href ), ...chain ];
			}
		}
		const formatted =
			! sameFormat( from, to ) ||
			! sameList( before.formats, status.formats );
		const picture = this.editedPicture( atom, token );
		return {
			chain,
			run: atom.run,
			item: atom.item,
			text: isText( atom.item ) ? atom.stored : undefined,
			...( picture !== undefined && { content: picture } ),
			properties: formatted
				? this.formatted(
						child( atom.run, 'w:rPr' ),
						from,
						to,
						status.formats.find(
							( item ) => ! before.formats.includes( item )
						),
						status.formats.length > 0
					)
				: propertiesOf( atom.run ),
			untouched:
				! formatted && chain === atom.chain && picture === undefined,
		};
	}

	/**
	 * A picture with another description or size, undefined when it has the same.
	 * @param atom
	 * @param token
	 */
	private editedPicture( atom: Atom, token: Token ): string | undefined {
		const [ before, now ] = [ atom.token!.object, token.object ];
		if ( now?.tag !== 'img' || ! before ) {
			return undefined;
		}
		const [ from, to ] = [ pictureOf( before ), pictureOf( now ) ];
		const isResized =
			( !! to.width && to.width !== from.width ) ||
			( !! to.height && !! from.height && to.height !== from.height );
		if ( from.alt === to.alt && ! isResized ) {
			return undefined;
		}
		return this.context.picture( slice( atom.item ), {
			...( from.alt !== to.alt && { alt: to.alt } ),
			...( isResized && { width: to.width, height: to.height } ),
		} );
	}

	/**
	 * A new character between two that were there.
	 * @param token
	 * @param status
	 * @param left
	 * @param right
	 * @param replaced A character that was in its place.
	 * @param twin     The character of the file that shows the same text.
	 */
	added(
		token: Token,
		status: Status,
		left: Atom | undefined,
		right: Atom | undefined,
		replaced?: Atom,
		twin?: Atom
	): Piece {
		const format = formatOf( token.marks );
		const same = ( atom?: Atom ) =>
			!! atom?.before &&
			sameList( atom.before.inserts, status.inserts ) &&
			sameList( atom.before.deletes, status.deletes );
		/**
		 * Which elements around a neighbour go around the new text too.
		 * @param atom
		 * @param wrapper
		 */
		const keep = ( atom: Atom, wrapper: Wrapper ) => {
			const isAround =
				atom === replaced ||
				( !! left?.chain.includes( wrapper ) &&
					!! right?.chain.includes( wrapper ) );
			if ( wrapper.tag !== 'w:hyperlink' ) {
				return isAround;
			}
			// A link the block does not show has no address there.
			const { href } = formatOf( atom.token!.marks );
			return href === format.href && ( !! href || isAround );
		};
		let chain: Wrapper[] = [];
		const like = [ replaced, left, right ].find( same );
		if ( like ) {
			chain = like.chain.filter(
				( wrapper ) =>
					REVISIONS.has( wrapper.tag ) || keep( like, wrapper )
			);
		} else {
			const beside = replaced ?? left ?? right;
			if ( beside ) {
				chain = beside.chain.filter(
					( wrapper ) =>
						! REVISIONS.has( wrapper.tag ) &&
						keep( beside, wrapper )
				);
			}
			if ( status.inserts.length ) {
				chain.push( this.revision( 'ins', status.inserts ) );
			}
			if ( status.deletes.length ) {
				chain.push( this.revision( 'del', status.deletes ) );
			}
		}
		const isInField = [ replaced, left ?? right ].some(
			( atom ) =>
				atom?.field &&
				atom.token &&
				formatOf( atom.token.marks ).href === format.href &&
				! atom.chain.some( ( { tag } ) => tag === 'w:hyperlink' )
		);
		if (
			format.href &&
			! isInField &&
			! chain.some( ( { tag } ) => tag === 'w:hyperlink' )
		) {
			chain = [ ...this.link( format.href ), ...chain ];
		}
		const usable = ( atom?: Atom ) => !! atom && ! atom.token!.object;
		const neighbours = [ left, right ].filter( usable ) as Atom[];
		// Letters typed next to a symbol are not symbols.
		const isSameRun =
			!! twin?.run &&
			!! replaced?.run &&
			slice( twin.run ) === slice( replaced.run );
		const own =
			usable( twin ) && isText( twin!.item ) && ! isSameRun
				? twin
				: undefined;
		const former =
			own ??
			( usable( replaced ) && ! hasSymbolFont( replaced!.run )
				? replaced
				: undefined );
		const model =
			former ??
			neighbours.find( ( { run } ) => ! hasSymbolFont( run ) ) ??
			neighbours[ 0 ];
		// A change to the format of what was there is one of the new text too.
		const formats = former?.before?.formats ?? [];
		const isChanged = former
			? ! formats.length || status.formats.length > 0
			: false;
		// The copy of a changed text has another number for the same change.
		const isCopied =
			!! own &&
			formats.length > 0 &&
			status.formats.length > 0 &&
			!! child( child( own.run, 'w:rPr' ), 'w:rPrChange' );
		const object = token.object && this.context.object( token.object );
		const properties =
			object?.properties ??
			this.formatted(
				model ? child( model.run, 'w:rPr' ) : this.fallback,
				model ? formatOf( model.token!.marks ) : {},
				format,
				isCopied
					? undefined
					: status.formats.find(
							( item ) => ! formats.includes( item )
						),
				isChanged,
				[
					'webHidden',
					'specVanish',
					...( hasSymbolFont( model?.run ) ? [ 'rFonts' ] : [] ),
				],
				!! former
			);
		return {
			chain,
			properties: own
				? properties.replace(
						/(rPrChange\b[^>]*?\s[\w.-]*:?id=)(["'])[^"']*\2/,
						( _all, start ) =>
							`${ start }"${ this.context.freshId() }"`
					)
				: properties,
			...( object ? { content: object.content } : { text: token.text } ),
			untouched: false,
		};
	}

	private formatted(
		source: XmlElement | undefined,
		from: TextFormat,
		to: TextFormat,
		suggestion: string | undefined,
		keepChange: boolean,
		unwanted: string[] = [],
		isReplacing = false
	): string {
		const { prefix } = this.context;
		const properties = new Properties( 'rPr', prefix, source );
		properties.remove( 'ins', 'del', 'moveFrom', 'moveTo', ...unwanted );
		if (
			unwanted.length &&
			properties.has( 'vanish' ) &&
			! /^(?:0|false|off)$/.test( properties.value( 'vanish' ) ?? '' )
		) {
			// What somebody types is never hidden.
			properties.setValue( 'vanish', { val: '0' } );
		}
		if ( ! keepChange || suggestion ) {
			properties.remove( 'rPrChange' );
		}
		const style = properties.value( 'rStyle' ) ?? '';
		if (
			/placeholder/i.test( style ) ||
			( /reference/i.test( style ) && ! isReplacing ) ||
			( /link/i.test( style ) &&
				! to.href &&
				( !! from.href || ! isReplacing ) )
		) {
			properties.remove( 'rStyle' );
		}
		const before = suggestion && properties.clone();
		applyFormat( properties, from, to );
		if ( before ) {
			applyFormat(
				before,
				from,
				this.context.formatBefore( suggestion!, to )
			);
			properties.set(
				'rPrChange',
				`<${ prefix }rPrChange ${ this.context.revision(
					suggestion!
				) }><${ prefix }rPr>${ before.inner() }</${ prefix }rPr></${ prefix }rPrChange>`
			);
		}
		return properties.toString();
	}

	/**
	 * Word knows one author per insertion: the innermost suggestion wins.
	 * @param local
	 * @param suggestions
	 */
	private revision( local: 'ins' | 'del', suggestions: string[] ): Wrapper {
		const suggestion = suggestions[ suggestions.length - 1 ];
		const key = `${ local } ${ suggestion }`;
		let wrapper = this.revisions.get( key );
		if ( ! wrapper ) {
			const { prefix } = this.context;
			this.context.onMark(
				local,
				suggestion,
				this.tokens.map( ( { text } ) => text ).join( '' )
			);
			wrapper = {
				tag: `w:${ local }`,
				open: `<${ prefix }${ local } ${ this.context.revision(
					suggestion
				) }>`,
				close: `</${ prefix }${ local }>`,
			};
			this.revisions.set( key, wrapper );
		}
		return wrapper;
	}

	private link( href: string ): Wrapper[] {
		let wrapper = this.links.get( href );
		if ( ! wrapper ) {
			const attributes = this.context.link( href );
			if ( ! attributes ) {
				return [];
			}
			const { prefix } = this.context;
			wrapper = {
				tag: 'w:hyperlink',
				open: `<${ prefix }hyperlink ${ attributes }>`,
				close: `</${ prefix }hyperlink>`,
			};
			this.links.set( href, wrapper );
		}
		return [ wrapper ];
	}

	serialize( pieces: Piece[] ): string {
		let out = '';
		const open: Wrapper[] = [];
		const closeTo = ( depth: number ) => {
			while ( open.length > depth ) {
				out += open.pop()!.close;
			}
		};
		for ( let i = 0; i < pieces.length; ) {
			const piece = pieces[ i ];
			let end = i + 1;
			while (
				piece.outside === undefined &&
				end < pieces.length &&
				pieces[ end ].outside === undefined &&
				pieces[ end ].run === piece.run &&
				sameProperties( pieces[ end ], piece ) &&
				pieces[ end ].untouched === piece.untouched &&
				sameChain( pieces[ end ].chain, piece.chain )
			) {
				end++;
			}
			// Content controls and simple fields cannot open a second time.
			const chain = piece.chain.filter(
				( wrapper ) =>
					! wrapper.used ||
					open.includes( wrapper ) ||
					REVISIONS.has( wrapper.tag ) ||
					wrapper.tag === 'w:hyperlink'
			);
			let shared = 0;
			while (
				shared < open.length &&
				shared < chain.length &&
				open[ shared ] === chain[ shared ]
			) {
				shared++;
			}
			closeTo( shared );
			for ( const wrapper of chain.slice( shared ) ) {
				out +=
					wrapper.used && REVISIONS.has( wrapper.tag )
						? wrapper.open.replace(
								/(\s[\w.-]*:?id=)(["'])[^"']*\2/,
								( _whole, name ) =>
									`${ name }"${ this.context.freshId() }"`
							)
						: wrapper.open;
				wrapper.used = true;
				open.push( wrapper );
			}
			out += piece.outside ?? this.run( pieces.slice( i, end ) );
			i = end;
		}
		closeTo( 0 );
		return out;
	}

	private special( text: string ): string | undefined {
		const { prefix } = this.context;
		return {
			[ TAB ]: `<${ prefix }tab/>`,
			'\n': `<${ prefix }br/>`,
			'\f': `<${ prefix }br ${ prefix }type="page"/>`,
		}[ text ];
	}

	private run( pieces: Piece[] ): string {
		const first = pieces[ 0 ];
		if ( first.run && first.untouched && isWhole( pieces ) ) {
			return slice( first.run );
		}
		const { prefix } = this.context;
		const deleted = first.chain.some( ( { tag } ) => tag === 'w:del' );
		const name = `${ prefix }${ deleted ? 'delText' : 't' }`;
		let content = '';
		let text = '';
		const flush = () => {
			if ( text ) {
				content += `<${ name }${
					/^\s|\s$|\s\s/.test( text ) ? ' xml:space="preserve"' : ''
				}>${ escapeText( text ) }</${ name }>`;
			}
			text = '';
		};
		for ( const piece of pieces ) {
			if ( piece.text !== undefined ) {
				const isNew = ! piece.item;
				const special = isNew && this.special( piece.text );
				if ( special ) {
					flush();
					content += special;
				} else {
					text += piece.text;
				}
				continue;
			}
			flush();
			if ( piece.content !== undefined ) {
				content += piece.content;
			} else if ( piece.item!.tag === 'w:instrText' && deleted ) {
				content += slice( piece.item! )
					.replace( /^<([\w.-]*:)?instrText/, '<$1delInstrText' )
					.replace( /instrText>$/, 'delInstrText>' );
			} else {
				content += slice( piece.item! );
			}
		}
		flush();
		if ( ! content ) {
			return '';
		}
		const attributes = first.run
			? first.run.src
					.slice(
						first.run.start + 1 + first.run.name.length,
						first.run.innerStart
					)
					.replace( /\s*\/?>$/, '' )
			: '';
		return `<${ prefix }r${ attributes }>${ first.properties }${ content }</${ prefix }r>`;
	}
}

function propertiesOf( run?: XmlElement ): string {
	return propertiesXml( child( run, 'w:rPr' ) );
}

/**
 * Whether two pieces look the same. Each has a number of its own for a new
 * formatting change.
 * @param a
 * @param b
 */
function sameProperties( a: Piece, b: Piece ): boolean {
	if ( a.properties === b.properties ) {
		return true;
	}
	if ( a.untouched || b.untouched ) {
		return false;
	}
	const [ x, y ] = [ a, b ].map( ( { properties } ) =>
		properties.replace( /(rPrChange [\w.-]*:?id=)"[^"]*"/, '$1' )
	);
	return x === y;
}

const sameChain = ( a: Wrapper[], b: Wrapper[] ) =>
	a.length === b.length && a.every( ( item, i ) => item === b[ i ] );

/**
 * Whether the pieces are everything there is in their run.
 * @param pieces
 */
function isWhole( pieces: Piece[] ): boolean {
	let at = 0;
	for ( const item of childElements( pieces[ 0 ].run ) ) {
		if ( item.tag === 'w:rPr' ) {
			continue;
		}
		const size = isText( item ) ? [ ...valueOf( item ) ].length || 1 : 1;
		for ( let i = 0; i < size; i++, at++ ) {
			if ( pieces[ at ]?.item !== item ) {
				return false;
			}
		}
	}
	return at === pieces.length;
}
