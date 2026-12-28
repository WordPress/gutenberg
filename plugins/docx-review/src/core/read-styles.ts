/**
 * Styles and numbering: what a paragraph or run looks like once styles,
 * defaults and direct formatting are combined.
 */
import type { ParagraphFormat, TextFormat } from './types.ts';
import { attr, child, childElements, serializeXml } from './xml.ts';
import type { XmlElement } from './xml.ts';

/** Run properties at one level; undefined when that level says nothing. */
interface RunProps {
	bold?: boolean;
	italic?: boolean;
	strike?: boolean;
	dstrike?: boolean;
	caps?: boolean;
	vanish?: boolean;
	underline?: boolean;
	/** Lower-case hex, '' for automatic. */
	color?: string;
	highlight?: string;
	shade?: string;
	vertical?: string;
	code?: boolean;
	/** The character style is a hyperlink style. */
	link?: boolean;
}

interface Style {
	id: string;
	type: string;
	name: string;
	basedOn?: string;
	pPr?: XmlElement;
	run: RunProps;
}

interface Level {
	format: string;
	start: number;
	text?: string;
	paragraphStyle?: string;
	/** Legal numbering: every number in the label is shown as 1, 2, 3. */
	legal?: boolean;
}

/** The number Word shows in front of a paragraph. */
export interface ItemNumber {
	value: number;
	/** As displayed, e.g. `1.2` or `(a)`; '' for a level without a number. */
	label: string;
	/** Whether a plain `1.` list shows the same. */
	plain: boolean;
}

interface AbstractNumbering {
	id: string;
	levels: Map< number, Level >;
	styleLink?: string;
}

interface Numbering {
	id: string;
	abstractId: string;
	starts: Map< number, number >;
	levels: Map< number, Level >;
}

export interface ResolvedText {
	format: TextFormat;
	hidden: boolean;
	/** Shown in capitals whatever the letters in the file. */
	capitals: boolean;
}

const HIGHLIGHTS: Record< string, string > = {
	black: '000000',
	blue: '0000ff',
	cyan: '00ffff',
	darkBlue: '000080',
	darkCyan: '008080',
	darkGray: '808080',
	darkGreen: '008000',
	darkMagenta: '800080',
	darkRed: '800000',
	darkYellow: '808000',
	green: '00ff00',
	lightGray: 'c0c0c0',
	magenta: 'ff00ff',
	red: 'ff0000',
	white: 'ffffff',
	yellow: 'ffff00',
};

/** Colours word processors give links by themselves. */
const LINK_COLORS = new Set( [
	'0563c1',
	'1155cc',
	'0000ff',
	'0000ee',
	'467886',
	'954f72',
	'000080',
	'0066cc',
] );

/**
 * The styles Google Docs knows as headings. The name in the file is English
 * whatever the language of Word is.
 */
const HEADING_NAME = /^heading ([1-9])(?:,|$)/i;
const TITLE_NAME = /^title(?:,|$)/i;
const QUOTE_NAME =
	/^(?:intense quote|quote|quotations|block text|block quote|blockquote|zitat|intensives zitat|citation|citation intense|cita|cita destacada|citazione|citazione intensa|citat|starkt citat)$/i;
const CODE_NAME =
	/^(?:html (?:code|keyboard|sample|typewriter|preformatted)|source text|source code|verbatim char|code|code char|inline code|teletype)$/i;

export function onOff( element: XmlElement | undefined ): boolean | undefined {
	if ( ! element ) {
		return undefined;
	}
	const value = attr( element, 'w:val' );
	return value === undefined || ! /^(?:0|false|off|no|none)$/i.test( value );
}

function integer( value: string | undefined ): number | undefined {
	const number = parseInt( value ?? '', 10 );
	return Number.isFinite( number ) ? number : undefined;
}

function hex( value: string | undefined ): string | undefined {
	if ( value === undefined ) {
		return undefined;
	}
	const match = /^#?([0-9a-f]{6})$/i.exec( value.trim() );
	return match ? match[ 1 ].toLowerCase() : '';
}

export function readRunProps( rPr: XmlElement | undefined ): RunProps {
	const props: RunProps = {};
	for ( const item of childElements( rPr ) ) {
		switch ( item.tag ) {
			case 'w:b':
				props.bold = onOff( item );
				break;
			case 'w:i':
				props.italic = onOff( item );
				break;
			case 'w:strike':
				props.strike = onOff( item );
				break;
			case 'w:dstrike':
				props.dstrike = onOff( item );
				break;
			case 'w:caps':
				props.caps = onOff( item );
				break;
			case 'w:vanish':
				props.vanish = onOff( item );
				break;
			case 'w:u': {
				const value = attr( item, 'w:val' );
				if ( value !== undefined ) {
					props.underline = value !== 'none';
				}
				break;
			}
			case 'w:color':
				props.color = hex( attr( item, 'w:val' ) );
				break;
			case 'w:highlight':
				props.highlight =
					HIGHLIGHTS[ attr( item, 'w:val' ) ?? '' ] ?? '';
				break;
			case 'w:shd':
				props.shade = hex( attr( item, 'w:fill' ) ) ?? '';
				break;
			case 'w:vertAlign':
				props.vertical = attr( item, 'w:val' );
				break;
		}
	}
	return props;
}

function overlay( base: RunProps, top: RunProps ): RunProps {
	const result: Record< string, unknown > = { ...base };
	for ( const [ key, value ] of Object.entries( top ) ) {
		if ( value !== undefined ) {
			result[ key ] = value;
		}
	}
	return result;
}

export class Styles {
	private styles = new Map< string, Style >();
	private defaults: RunProps = {};
	private defaultPPr?: XmlElement;
	private defaultParagraph?: string;
	private runCache = new Map< string, RunProps >();
	private abstracts = new Map< string, AbstractNumbering >();
	private numberings = new Map< string, Numbering >();
	private counters = new Map< string, Array< number | undefined > >();
	private started = new Set< string >();

	constructor( styles?: XmlElement, numbering?: XmlElement ) {
		const defaults = child( styles, 'w:docDefaults' );
		this.defaults = readRunProps(
			child( child( defaults, 'w:rPrDefault' ), 'w:rPr' )
		);
		this.defaultPPr = child( child( defaults, 'w:pPrDefault' ), 'w:pPr' );
		for ( const item of childElements( styles, 'w:style' ) ) {
			const id = attr( item, 'w:styleId' ) ?? '';
			const type = attr( item, 'w:type' ) ?? 'paragraph';
			const name = attr( child( item, 'w:name' ), 'w:val' ) ?? id;
			const run = readRunProps( child( item, 'w:rPr' ) );
			if ( type === 'character' && CODE_NAME.test( name ) ) {
				run.code = true;
			}
			if (
				type === 'character' &&
				/hyperlink|internet link/i.test( name )
			) {
				run.link = true;
			}
			// The first of two styles with the same id wins, as in Word.
			if ( ! this.styles.has( id ) ) {
				this.styles.set( id, {
					id,
					type,
					name,
					basedOn: attr( child( item, 'w:basedOn' ), 'w:val' ),
					pPr: child( item, 'w:pPr' ),
					run,
				} );
			}
			const isDefault = attr( item, 'w:default' );
			if (
				type === 'paragraph' &&
				isDefault &&
				! /^(?:0|false|off)$/i.test( isDefault )
			) {
				this.defaultParagraph = id;
			}
		}
		this.readNumbering( numbering );
	}

	private chain( id: string | undefined ): Style[] {
		const result: Style[] = [];
		const seen = new Set< string >();
		for (
			let at = id;
			at !== undefined && ! seen.has( at );
			at = this.styles.get( at )?.basedOn
		) {
			seen.add( at );
			const style = this.styles.get( at );
			if ( ! style ) {
				break;
			}
			result.push( style );
		}
		return result;
	}

	private styleRun( id: string | undefined ): RunProps {
		if ( id === undefined ) {
			return {};
		}
		let props = this.runCache.get( id );
		if ( ! props ) {
			props = this.chain( id ).reduceRight(
				( base, style ) => overlay( base, style.run ),
				{} as RunProps
			);
			this.runCache.set( id, props );
		}
		return props;
	}

	private combine(
		paragraphStyle: string | undefined,
		characterStyle: string | undefined,
		direct: RunProps
	): RunProps {
		const paragraph = this.styleRun(
			paragraphStyle !== undefined && this.styles.has( paragraphStyle )
				? paragraphStyle
				: this.defaultParagraph
		);
		const character = this.styleRun( characterStyle );
		const result = overlay(
			overlay( overlay( this.defaults, paragraph ), character ),
			direct
		);
		// Toggle properties: a character style switches the paragraph's.
		for ( const key of [
			'bold',
			'italic',
			'strike',
			'dstrike',
			'caps',
			'vanish',
		] as const ) {
			result[ key ] =
				direct[ key ] ??
				( !! this.defaults[ key ] ||
					!! paragraph[ key ] !== !! character[ key ] );
		}
		return result;
	}

	/**
	 * Effective text formatting of a run.
	 *
	 * @param rPr       The run's `w:rPr`, or the old one of a `w:rPrChange`.
	 * @param paragraph Format of the paragraph the run is in.
	 * @param href      Link target, when the run is in a link.
	 */
	text(
		rPr: XmlElement | undefined,
		paragraph: ParagraphFormat,
		href?: string
	): ResolvedText {
		const all = this.combine(
			paragraph.styleId,
			attr( child( rPr, 'w:rStyle' ), 'w:val' ),
			readRunProps( rPr )
		);
		const base = this.combine( paragraph.styleId, undefined, {} );
		// A heading looks like a heading by itself: only differences count.
		const plain = paragraph.heading ? base : {};
		const format: TextFormat = {};
		if ( all.bold && ! plain.bold ) {
			format.bold = true;
		}
		if ( all.italic && ! plain.italic ) {
			format.italic = true;
		}
		if (
			all.underline &&
			! plain.underline &&
			href === undefined &&
			! all.link
		) {
			format.underline = true;
		}
		if ( ( all.strike || all.dstrike ) && ! plain.strike ) {
			format.strike = true;
		}
		if ( all.vertical === 'superscript' ) {
			format.superscript = true;
		} else if ( all.vertical === 'subscript' ) {
			format.subscript = true;
		}
		if ( all.code ) {
			format.code = true;
		}
		const color = all.color === '000000' ? '' : ( all.color ?? '' );
		const baseColor = base.color === '000000' ? '' : ( base.color ?? '' );
		if (
			color !== baseColor &&
			! all.link &&
			! ( href !== undefined && LINK_COLORS.has( color ) )
		) {
			format.color = color || '000000';
		}
		const highlight = all.highlight || all.shade;
		if ( highlight && highlight !== 'ffffff' ) {
			format.highlight = highlight;
		}
		if ( href !== undefined ) {
			format.href = href;
		}
		return { format, hidden: !! all.vanish, capitals: !! all.caps };
	}

	/**
	 * What a paragraph is, from its `w:pPr` or the old one of a `w:pPrChange`.
	 *
	 * @param pPr The properties.
	 */
	paragraph( pPr: XmlElement | undefined ): ParagraphFormat {
		const format: ParagraphFormat = {};
		const written = attr( child( pPr, 'w:pStyle' ), 'w:val' );
		if ( written !== undefined ) {
			format.styleId = written;
		}
		const chain = this.chain(
			written !== undefined && this.styles.has( written )
				? written
				: this.defaultParagraph
		);
		const levels = [ pPr, ...chain.map( ( style ) => style.pPr ) ];
		const heading = this.headingLevel( chain );
		if ( heading ) {
			format.heading = heading;
		}
		if ( chain.some( ( style ) => QUOTE_NAME.test( style.name ) ) ) {
			format.quote = true;
		}
		const find = ( tag: string ) => {
			for ( const level of [ ...levels, this.defaultPPr ] ) {
				const found = child( level, tag );
				if ( found ) {
					return found;
				}
			}
			return undefined;
		};
		const rtl = onOff( find( 'w:bidi' ) );
		switch ( attr( find( 'w:jc' ), 'w:val' ) ) {
			case 'center':
				format.align = 'center';
				break;
			case 'right':
			case 'end':
				format.align = rtl ? 'left' : 'right';
				break;
			case 'both':
			case 'distribute':
			case 'justify':
			case 'lowKashida':
			case 'mediumKashida':
			case 'highKashida':
			case 'thaiDistribute':
				format.align = 'justify';
				break;
			case 'left':
			case 'start':
				if ( rtl ) {
					format.align = 'right';
				}
				break;
		}
		const list = this.list( pPr, chain );
		if ( list ) {
			format[ format.heading ? 'hiddenList' : 'list' ] = list;
		}
		return format;
	}

	/**
	 * The list a paragraph belongs to, headings included.
	 * @param pPr
	 */
	numbering( pPr: XmlElement | undefined ): ParagraphFormat[ 'list' ] {
		const written = attr( child( pPr, 'w:pStyle' ), 'w:val' );
		return this.list(
			pPr,
			this.chain(
				written !== undefined && this.styles.has( written )
					? written
					: this.defaultParagraph
			)
		);
	}

	/**
	 * Only the built-in heading styles count, as in Google Docs: a custom
	 * style based on one, or with an outline level, is a paragraph there.
	 *
	 * @param chain The style and those it is based on.
	 */
	private headingLevel( chain: Style[] ): number | undefined {
		const name = chain[ 0 ]?.name.trim() ?? '';
		const match = HEADING_NAME.exec( name );
		if ( match ) {
			const level = parseInt( match[ 1 ], 10 );
			return level <= 6 ? level : undefined;
		}
		return TITLE_NAME.test( name ) ? 1 : undefined;
	}

	/**
	 * The name of a paragraph's style as Word shows it.
	 *
	 * @param pPr The properties.
	 */
	nameOf( pPr: XmlElement | undefined ): string | undefined {
		const id = attr( child( pPr, 'w:pStyle' ), 'w:val' );
		return this.chain( id )[ 0 ]?.name || id;
	}

	/**
	 * Whether Word treats a paragraph as a heading that is not one here.
	 *
	 * @param pPr The properties.
	 */
	isOtherHeading( pPr: XmlElement | undefined ): boolean {
		const chain = this.chain( attr( child( pPr, 'w:pStyle' ), 'w:val' ) );
		if ( this.headingLevel( chain ) ) {
			return false;
		}
		for ( const level of [ pPr, ...chain.map( ( style ) => style.pPr ) ] ) {
			const outline = integer(
				attr( child( level, 'w:outlineLvl' ), 'w:val' )
			);
			if ( outline !== undefined ) {
				return outline >= 0 && outline < 9;
			}
		}
		return chain.some( ( style ) => HEADING_NAME.test( style.name ) );
	}

	private readNumbering( root: XmlElement | undefined ) {
		const readLevel = ( item: XmlElement ): Level => ( {
			format:
				attr(
					child( item, 'w:numFmt' ) ??
						child(
							child(
								child( item, 'mc:AlternateContent' ),
								'mc:Fallback'
							),
							'w:numFmt'
						),
					'w:val'
				) ?? 'decimal',
			start: integer( attr( child( item, 'w:start' ), 'w:val' ) ) ?? 0,
			text: attr( child( item, 'w:lvlText' ), 'w:val' ),
			paragraphStyle: attr( child( item, 'w:pStyle' ), 'w:val' ),
			legal: onOff( child( item, 'w:isLgl' ) ),
		} );
		for ( const item of childElements( root, 'w:abstractNum' ) ) {
			const levels = new Map< number, Level >();
			for ( const level of childElements( item, 'w:lvl' ) ) {
				levels.set(
					integer( attr( level, 'w:ilvl' ) ) ?? 0,
					readLevel( level )
				);
			}
			const id = attr( item, 'w:abstractNumId' ) ?? '';
			this.abstracts.set( id, {
				id,
				levels,
				styleLink: attr( child( item, 'w:numStyleLink' ), 'w:val' ),
			} );
		}
		for ( const item of childElements( root, 'w:num' ) ) {
			const starts = new Map< number, number >();
			const levels = new Map< number, Level >();
			for ( const override of childElements( item, 'w:lvlOverride' ) ) {
				const at = integer( attr( override, 'w:ilvl' ) ) ?? 0;
				const start = integer(
					attr( child( override, 'w:startOverride' ), 'w:val' )
				);
				if ( start !== undefined ) {
					starts.set( at, start );
				}
				const level = child( override, 'w:lvl' );
				if ( level ) {
					levels.set( at, readLevel( level ) );
				}
			}
			const id = attr( item, 'w:numId' ) ?? '';
			this.numberings.set( id, {
				id,
				abstractId:
					attr( child( item, 'w:abstractNumId' ), 'w:val' ) ?? '',
				starts,
				levels,
			} );
		}
	}

	/**
	 * The definition a `w:num` leads to, through `w:numStyleLink`.
	 * @param numId
	 */
	private abstractOf( numId: string ): AbstractNumbering | undefined {
		const seen = new Set< string >();
		for ( let at: string | undefined = numId; at && ! seen.has( at ); ) {
			seen.add( at );
			const abstract: AbstractNumbering | undefined = this.abstracts.get(
				this.numberings.get( at )?.abstractId ?? ''
			);
			if ( ! abstract || abstract.styleLink === undefined ) {
				return abstract;
			}
			const pPr: XmlElement | undefined = this.styles.get(
				abstract.styleLink
			)?.pPr;
			at = attr( child( child( pPr, 'w:numPr' ), 'w:numId' ), 'w:val' );
		}
		return undefined;
	}

	private list(
		pPr: XmlElement | undefined,
		chain: Style[]
	): ParagraphFormat[ 'list' ] {
		let numId: string | undefined;
		let level: number | undefined;
		let from: Style | undefined;
		for ( const style of [ undefined, ...chain ] ) {
			const numPr = child( style ? style.pPr : pPr, 'w:numPr' );
			level ??= integer( attr( child( numPr, 'w:ilvl' ), 'w:val' ) );
			numId = attr( child( numPr, 'w:numId' ), 'w:val' );
			if ( numId !== undefined ) {
				from = style;
				break;
			}
		}
		if ( numId === undefined || numId === '0' ) {
			return undefined;
		}
		const abstract = this.abstractOf( numId );
		if ( ! abstract ) {
			return undefined;
		}
		if ( level === undefined && from ) {
			for ( const [ at, definition ] of abstract.levels ) {
				if ( definition.paragraphStyle === from.id ) {
					level = at;
				}
			}
		}
		level = Math.max( 0, Math.min( level ?? 0, 8 ) );
		const definition = this.level( numId, abstract, level );
		return {
			ordered:
				!! definition &&
				! /^(?:bullet|none)$/.test( definition.format ),
			level,
			numId,
		};
	}

	private level(
		numId: string,
		abstract: AbstractNumbering,
		level: number
	): Level | undefined {
		return (
			this.numberings.get( numId )?.levels.get( level ) ??
			abstract.levels.get( level )
		);
	}

	/**
	 * Has every list start again. The body and the notes count on their own.
	 */
	restartLists() {
		this.counters.clear();
		this.started.clear();
	}

	/**
	 * Counts one numbered paragraph and returns its number.
	 * @param numId
	 * @param level
	 */
	countItem( numId: string, level: number ): ItemNumber | undefined {
		const abstract = this.abstractOf( numId );
		const numbering = this.numberings.get( numId );
		if ( ! abstract || ! numbering ) {
			return undefined;
		}
		let counters = this.counters.get( abstract.id );
		if ( ! counters ) {
			counters = [];
			this.counters.set( abstract.id, counters );
		}
		const definition = this.level( numId, abstract, level );
		const first = `${ numId }/${ level }`;
		if ( numbering.starts.has( level ) && ! this.started.has( first ) ) {
			counters[ level ] = numbering.starts.get( level );
		} else if ( counters[ level ] === undefined ) {
			counters[ level ] = definition?.start ?? 1;
		} else {
			counters[ level ] = counters[ level ]! + 1;
		}
		this.started.add( first );
		counters.length = level + 1;
		const label = ( definition?.text ?? '' ).replace(
			/%([1-9])/g,
			( _, digit ) => {
				const at = Number( digit ) - 1;
				const other = this.level( numId, abstract, at );
				return numberText(
					counters[ at ] ?? other?.start ?? 1,
					definition?.legal
						? 'decimal'
						: ( other?.format ?? 'decimal' )
				);
			}
		);
		return {
			value: counters[ level ]!,
			label,
			plain: label === `${ counters[ level ] }.`,
		};
	}
}

function numberText( value: number, format: string ): string {
	switch ( format ) {
		case 'none':
			return '';
		case 'decimalZero':
			return value < 10 ? `0${ value }` : `${ value }`;
		case 'lowerLetter':
		case 'upperLetter': {
			if ( value < 1 || value > 780 ) {
				return `${ value }`;
			}
			// After z come aa, bb, cc.
			const letter = String.fromCharCode(
				( format === 'lowerLetter' ? 97 : 65 ) + ( ( value - 1 ) % 26 )
			);
			return letter.repeat( Math.floor( ( value - 1 ) / 26 ) + 1 );
		}
		case 'lowerRoman':
		case 'upperRoman': {
			if ( value < 1 || value > 3999 ) {
				return `${ value }`;
			}
			let rest = value;
			let roman = '';
			for ( const [ digits, amount ] of ROMAN ) {
				while ( rest >= amount ) {
					roman += digits;
					rest -= amount;
				}
			}
			return format === 'lowerRoman' ? roman.toLowerCase() : roman;
		}
		case 'ordinal': {
			const tens = value % 100;
			const ending =
				tens > 10 && tens < 14
					? 'th'
					: ( [ 'th', 'st', 'nd', 'rd' ][ value % 10 ] ?? 'th' );
			return `${ value }${ ending }`;
		}
	}
	return `${ value }`;
}

const ROMAN: Array< [ string, number ] > = [
	[ 'M', 1000 ],
	[ 'CM', 900 ],
	[ 'D', 500 ],
	[ 'CD', 400 ],
	[ 'C', 100 ],
	[ 'XC', 90 ],
	[ 'L', 50 ],
	[ 'XL', 40 ],
	[ 'X', 10 ],
	[ 'IX', 9 ],
	[ 'V', 5 ],
	[ 'IV', 4 ],
	[ 'I', 1 ],
];

const PROPERTY_WORDS: Record< string, string > = {
	rFonts: 'font',
	sz: 'text size',
	color: 'colour',
	lang: 'language',
	spacing: 'spacing',
	ind: 'indentation',
	rStyle: 'text style',
	pStyle: 'paragraph style',
	b: 'bold',
	i: 'italic',
	u: 'underline',
	caps: 'capitals',
	smallCaps: 'small capitals',
	kern: 'kerning',
	shd: 'shading',
	tabs: 'tab stops',
	pBdr: 'borders',
	bdr: 'border',
	numPr: 'numbering',
	jc: 'alignment',
	keepNext: 'keep with next',
	keepLines: 'keep lines together',
	widowControl: 'widow control',
	vanish: 'hidden text',
	outlineLvl: 'outline level',
	noProof: 'spelling check',
	contextualSpacing: 'spacing',
	pageBreakBefore: 'page break before',
	bidi: 'text direction',
	rtl: 'text direction',
};

/**
 * Names in plain words the properties that differ between two lists.
 * @param before
 * @param after
 */
export function changedProperties(
	before: XmlElement | undefined,
	after: XmlElement | undefined
): string {
	const read = ( element: XmlElement | undefined ) => {
		const result = new Map< string, string >();
		for ( const item of childElements( element ) ) {
			const local = item.tag.replace( /^.*[:}]/, '' );
			if (
				/^(?:ins|del|moveFrom|moveTo|rPr|sectPr)$|Change$/.test( local )
			) {
				continue;
			}
			result.set(
				local.replace( /(?:Cs)$/, '' ),
				serializeXml( item ).replace( /\s+/g, ' ' )
			);
		}
		return result;
	};
	const left = read( before );
	const right = read( after );
	const words = new Set< string >();
	for ( const key of new Set( [ ...left.keys(), ...right.keys() ] ) ) {
		if ( left.get( key ) !== right.get( key ) ) {
			words.add( PROPERTY_WORDS[ key ] ?? 'other formatting' );
		}
	}
	return [ ...words ].join( ', ' ) || 'no visible difference';
}
