/**
 * Compares a finished file with the original, for what the post cannot show:
 * fields, styles, direction, floating pictures, changes nobody saw. It reads
 * both files and knows nothing about how the second one was written, so it also
 * finds what the writer lost without noticing.
 */

import { addTo } from './write-lists.ts';
import { diff } from './diff.ts';
import type { Match } from './diff.ts';
import type { SourceIndex } from './read.ts';
import type { Loss } from './types.ts';
import type { Decision } from './write-resolve.ts';
import { quoted } from './write-verify.ts';
import { attr, child, childElements, descendants, textContent } from './xml.ts';
import type { XmlElement } from './xml.ts';

/** Something of the original that is not in the new file. */
export interface Miss {
	kind: MissKind;
	count: number;
	/** Text of the first paragraph with it, '' if it has none. */
	near: string;
}

export type MissKind =
	| 'field'
	| 'link'
	| 'character-style'
	| 'paragraph-style'
	| 'direction'
	| 'floating'
	| 'drawing'
	/** Text that got a change it did not have. */
	| 'spread'
	| 'change'
	| 'move'
	| 'paragraph-format'
	| 'text-format'
	| 'section'
	| 'table'
	| 'comment'
	/** A difference in what the post still has as it was. */
	| 'unedited'
	/** Styles, lists, headers and settings of the document. */
	| 'setup'
	| 'bookmark'
	| 'control';

export interface CensusInput {
	before: SourceIndex;
	after: SourceIndex;
	/** Changes of the original that somebody decided. */
	decided: Map< XmlElement, Decision >;
	/** Whether the post did not show a change of the original. */
	isHidden: ( change: XmlElement ) => boolean;
	/** Whether the post still shows a change of the original. */
	isShown: ( change: XmlElement ) => boolean;
	/** Whether another notice says that a change of the original is gone. */
	isTold: ( change: XmlElement ) => boolean;
	/** Embedded files whose text is in the document now, by relationship. */
	opened: Set< string | undefined >;
	/** Settings of text that another notice says are gone, as XML. */
	formats: Set< string >;
	/** Whether the post gives a paragraph of the original another look. */
	isReshaped: ( paragraph: XmlElement ) => boolean;
	/** Whether nothing is proposed any more for the block an element is in. */
	isSettled: ( node: XmlElement ) => boolean;
	/** Whether the post still has the block of an element as it was. */
	isUnedited: ( element: XmlElement ) => boolean;
	/** Whether the post no longer has the block or row an element is in. */
	isRemoved: ( element: XmlElement ) => boolean;
	/** Whether a row in the post has the same cells, whatever their text. */
	isShaped: ( row: XmlElement ) => boolean;
	/** Ids of comments that nobody changed. */
	comments: Set< string >;
	/** Whether the lists that are left count in the same way. */
	hasSameLists: boolean;
	/** Whether the post still has all pictures and labels as they were. */
	hasSameObjects: boolean;
	/** How many the post has fewer than the import had. */
	removed: Record<
		'links' | 'images' | 'tables' | 'spans' | 'labels',
		number
	>;
}

const CHANGE = /^w:(?:ins|del|moveFrom|moveTo)$/;
const NOTE = /^w:(?:footnote|endnote|comment)$/;
const PROPERTY_CHANGE =
	/^w:(?:rPr|pPr|tblPr|tblGrid|trPr|tcPr|tblPrEx|sectPr|numbering)Change$|^w:cell(?:Ins|Del|Merge)$/;
/** What the writer sets itself, or that shows nothing. */
const PLAIN_PART = /^w:(?:lang|noProof|rPrChange|b|bCs|i|iCs|szCs|webHidden)$/;
/** Of words in a change of the original. */
const TRACKED = 'tracked\t';
const OBJECT = /^(?:w:(?:drawing|pict|object)|m:oMath|m:oMathPara)$/;

interface Word {
	text: string;
	/** `kind` and what it is, with a tab between them. */
	looks: Set< string >;
	/** What a decision left of it is for that decision to say. */
	isFree: boolean;
	paragraph: number;
}

/** Changes of one kind by one person at one time. */
interface Changes {
	/** How many of the original the post still shows. */
	shown: number;
	/** The others, or all of the new file. */
	others: XmlElement[];
}

interface Field {
	code: string;
	isResult: boolean;
	isShown: boolean;
}

interface Paragraph {
	element: XmlElement;
	/** Fields that began before it. */
	fields: Field[];
	/** Its look depends on a decision. */
	isFree: boolean;
	words: Word[];
	props: Set< string >;
	text: string;
}

const sliceOf = ( { src, start, end }: XmlElement ) => src.slice( start, end );

const valueOf = ( element: XmlElement ): string =>
	element.tag +
	element.attributes
		.filter( ( { name } ) => ! /(?:^xmlns|:rsid|:hint$)/.test( name ) )
		.map( ( { name, value } ) => ` ${ name }=${ value }` )
		.sort()
		.join( '' ) +
	childElements( element ).map( valueOf ).join( ';' );

/** What the writer can put elsewhere, number anew or leave out. */
const LOOSE =
	/^(?:w:(?:proofErr|lastRenderedPageBreak|fldChar|instrText|delInstrText|bookmark\w+|comment\w+|perm\w+|(?:moveFrom|moveTo)Range\w+))$/;

/** Whether text was moved is held against the original on its own. */
const WRITTEN: Record< string, string > = {
	'w:moveFrom': 'w:del',
	'w:moveTo': 'w:ins',
	'w:delText': 'w:t',
};

/**
 * All that an element says, whatever the numbers in it are.
 * @param element
 * @param targetOf Where a relationship leads.
 * @param isOver   Elements that count as empty.
 */
function meaningOf(
	element: XmlElement,
	targetOf: ( id: string ) => string,
	isOver: ( element: XmlElement ) => boolean = () => false
): string {
	const { tag, parent } = element;
	if (
		LOOSE.test( tag ) ||
		// The mark of a paragraph is looked at on its own.
		( CHANGE.test( tag ) && parent?.tag === 'w:rPr' ) ||
		( tag === 'w:numPr' && isOver( element ) )
	) {
		return '';
	}
	// A run that held the number of a comment says nothing without it.
	if (
		tag === 'w:r' &&
		childElements( element ).length &&
		childElements( element ).every( ( item ) =>
			/^w:(?:rPr|commentReference)$/.test( item.tag )
		)
	) {
		return '';
	}
	const inner = isOver( element )
		? ''
		: childElements( element )
				.map( ( item ) => meaningOf( item, targetOf, isOver ) )
				.join( '' );
	const own = element.attributes
		.filter(
			( { name } ) =>
				! /^xmlns|:(?:rsid\w*|hint|paraId|textId|anchorId|editId|spid)$|^relativeHeight$/.test(
					name
				) &&
				! (
					/:c?NvPr$|:docPr$|^v:/.test( tag ) &&
					/^(?:id|name)$/.test( name )
				) &&
				! (
					name === 'w:id' &&
					( CHANGE.test( tag ) ||
						/Change$|^w:bookmarkStart$|^w:cell/.test( tag ) )
				)
		)
		.map(
			( { name, value } ) =>
				` ${ name }=${ /^r:/.test( name ) ? targetOf( value ) : value }`
		)
		.sort()
		.join( '' );
	const text = childElements( element ).length ? '' : textContent( element );
	// Properties without anything in them say nothing.
	return /Pr$|^w:r(?:Fonts)?$/.test( tag ) && ! own && ! inner
		? ''
		: `<${ WRITTEN[ tag ] ?? tag }${ own }>${ text }${ inner }</>`;
}

/**
 * The paragraph an element is in, or else the one it begins before.
 * @param element
 */
const paragraphAt = ( element: XmlElement ): XmlElement => {
	if ( element.tag !== 'w:sdtPr' && isInside( element, /^w:p$/ ) ) {
		return element;
	}
	const beside = childElements( element.parent );
	for ( const next of beside.slice( beside.indexOf( element ) ) ) {
		const paragraph =
			next.tag === 'w:p' ? next : [ ...descendants( next, 'w:p' ) ][ 0 ];
		if ( paragraph ) {
			return paragraph;
		}
	}
	return element;
};

const isInside = ( element: XmlElement, tags: RegExp ) => {
	let at = element.parent;
	while ( at && ! tags.test( at.tag ) ) {
		at = at.parent;
	}
	return !! at;
};

const madeBy = ( change: XmlElement ) =>
	`${ change.tag }|${ attr( change, 'w:author' ) ?? '' }|${
		attr( change, 'w:date' ) ?? ''
	}`;

/**
 * Without what kind of change it is.
 * @param change
 */
const authorOf = ( change: string ) => change.replace( /^[^|]*/, '' );

const isOn = ( element: XmlElement | undefined ) =>
	!! element && ! /^(?:0|false|off)$/.test( attr( element, 'w:val' ) ?? '' );

/** One XML part of a file, with its paragraphs. */
class Story {
	paragraphs: Paragraph[] = [];
	private input: CensusInput;
	private isOriginal: boolean;
	private index: SourceIndex;
	private part: string;
	private vanishing = new Map< XmlElement, boolean >();

	constructor(
		input: CensusInput,
		part: string,
		isOriginal: boolean,
		now = part
	) {
		this.input = input;
		this.part = part;
		this.isOriginal = isOriginal;
		this.index = isOriginal ? input.before : input.after;
		const fields: Field[] = [];
		let isJoined = false;
		// A note that is gone went with what it belongs to.
		const others = isOriginal && input.after.parts[ now ];
		const left = new Set(
			others
				? childElements( others.root ).map( ( note ) =>
						attr( note, 'w:id' )
					)
				: []
		);
		const visit = ( parent: XmlElement ) => {
			for ( const element of childElements( parent ) ) {
				if (
					isOriginal &&
					NOTE.test( element.tag ) &&
					! left.has( attr( element, 'w:id' ) )
				) {
					this.vanishing.set( element, true );
					continue;
				}
				if ( element.tag !== 'w:p' ) {
					visit( element );
					continue;
				}
				if ( this.vanishes( element ) ) {
					continue;
				}
				const mark = this.decisionOnMark( element );
				this.paragraphs.push( {
					element,
					fields: fields.map( ( field ) => ( { ...field } ) ),
					isFree: isJoined || mark,
					words: [],
					props: new Set(),
					text: '',
				} );
				isJoined = mark;
				if ( sliceOf( element ).includes( 'fldChar' ) ) {
					this.walk( element, fields );
				}
			}
		};
		visit( this.index.parts[ part ].root );
	}

	/**
	 * Whether a decision takes an element out of the file.
	 * @param element
	 */
	vanishes( element: XmlElement ): boolean {
		if ( ! this.isOriginal ) {
			return false;
		}
		const known = this.vanishing.get( element );
		if ( known !== undefined ) {
			return known;
		}
		const goes = ( change: XmlElement ) => {
			const decision = this.input.decided.get( change );
			return (
				!! decision &&
				/(?:[dD]el|moveFrom)$/.test( change.tag ) ===
					( decision === 'accepted' )
			);
		};
		const properties = { 'w:tr': 'w:trPr', 'w:tc': 'w:tcPr' }[
			element.tag
		];
		const own = childElements(
			properties ? child( element, properties ) : undefined
		).filter( ( { tag } ) =>
			/^w:(?:ins|del|cellIns|cellDel)$/.test( tag )
		);
		if ( CHANGE.test( element.tag ) ) {
			own.push( element );
		}
		const rows =
			element.tag === 'w:tbl' &&
			this.input.decided.size > 0 &&
			! childElements( element ).some( ( { tag } ) =>
				/^w:(?:sdt|customXml|ins|del)$/.test( tag )
			)
				? childElements( element, 'w:tr' )
				: [];
		const result =
			own.some( goes ) ||
			( !! element.parent && this.vanishes( element.parent ) ) ||
			( rows.length > 0 &&
				rows.every( ( row ) =>
					childElements( child( row, 'w:trPr' ) ).some( goes )
				) );
		this.vanishing.set( element, result );
		return result;
	}

	/**
	 * Whether a decision joins the paragraph to the next one, so that what is
	 * said about it goes.
	 * @param change
	 */
	private goesWithMark( change: XmlElement ): boolean {
		let at: XmlElement | undefined = change;
		while ( at && at.tag !== 'w:pPr' ) {
			at = at.parent;
		}
		return childElements( child( at, 'w:rPr' ) ).some( ( item ) => {
			const decision = this.input.decided.get( item );
			return (
				!! decision &&
				/^w:(?:del|moveFrom)$/.test( item.tag ) ===
					( decision === 'accepted' )
			);
		} );
	}

	private targets?: Map< string, { target: string } >;

	/**
	 * What a paragraph, or a table without its paragraphs, says in the XML.
	 * @param element
	 */
	meaning( element: XmlElement ): string {
		if ( ! this.targets ) {
			try {
				this.targets = this.index.package.relationships( this.part );
			} catch {
				// A damaged list of them is copied as it is.
				this.targets = new Map();
			}
		}
		const { targets } = this;
		return meaningOf(
			element,
			( id ) => targets.get( id )?.target ?? id,
			( { tag } ) =>
				( /^w:(?:tbl|tr)$/.test( element.tag ) && tag === 'w:p' ) ||
				( tag === 'w:numPr' && ! this.input.hasSameLists )
		);
	}

	/**
	 * Whether a decision is about anything in an element.
	 * @param element
	 */
	isDecided( element: XmlElement ): boolean {
		return (
			this.input.decided.size > 0 &&
			[ ...descendants( element ) ].some( ( item ) =>
				this.input.decided.has( item )
			)
		);
	}

	/** What is somewhere in the text and can move with what is around it. */
	scattered(): Map< string, XmlElement[] > {
		const result = new Map< string, XmlElement[] >();
		for ( const element of descendants(
			this.index.parts[ this.part ].root
		) ) {
			const { tag } = element;
			let key: string | undefined;
			if ( tag === 'w:bookmarkStart' ) {
				key = `bookmark\t${ attr( element, 'w:name' ) }`;
			} else if ( /^w:move(?:From|To)RangeStart$/.test( tag ) ) {
				key = `move\t${ tag } ${ attr( element, 'w:name' ) }`;
			} else if ( /^w:(?:i|delI)nstrText$/.test( tag ) ) {
				key = `field\t${ textContent( element ) }`;
			} else if ( tag === 'w:sdtPr' ) {
				key = `control\t${ this.meaning( element ) }`;
			} else if (
				this.input.hasSameObjects &&
				/^(?:w:(?:drawing|pict|object)|m:oMath)$/.test( tag ) &&
				! isInside( element, OBJECT )
			) {
				key = `drawing\t${ this.meaning( element ) }`;
			}
			if ( key && ! this.vanishes( element ) ) {
				addTo( result, key, element );
			}
		}
		return result;
	}

	tables(): XmlElement[] {
		return [
			...descendants( this.index.parts[ this.part ].root, 'w:tbl' ),
		];
	}

	/**
	 * Changes on the mark of a paragraph.
	 * @param place
	 */
	marks( place: number ): string[] {
		const { element } = this.paragraphs[ place ];
		return childElements( child( child( element, 'w:pPr' ), 'w:rPr' ) )
			.filter( ( { tag } ) => CHANGE.test( tag ) )
			.map( madeBy );
	}

	private decisionOnMark( paragraph: XmlElement ): boolean {
		const pPr = child( paragraph, 'w:pPr' );
		return (
			this.isOriginal &&
			this.input.decided.size > 0 &&
			[
				...childElements( child( pPr, 'w:rPr' ) ),
				...childElements( pPr, 'w:pPrChange' ),
			].some( ( element ) => this.input.decided.has( element ) )
		);
	}

	/**
	 * Goes through what a paragraph shows, and follows the fields.
	 * @param paragraph
	 * @param fields
	 * @param add
	 */
	private walk(
		paragraph: XmlElement,
		fields: Field[],
		add: (
			text: string,
			looks: string[],
			isFree?: boolean
		) => void = () => {}
	) {
		const { input, isOriginal, index, part } = this;
		const inFields = () =>
			fields
				.filter( ( { isResult } ) => isResult )
				.map( ( { code } ) => `field\t${ code }` );
		const show = ( text: string, looks: string[], isFree = false ) => {
			if ( /\S/.test( text ) ) {
				for ( const field of fields ) {
					field.isShown ||= field.isResult;
				}
			}
			add( text, [ ...looks, ...inFields() ], isFree );
		};
		const visit = ( parent: XmlElement, around: string[] ) => {
			for ( const element of childElements( parent ) ) {
				const { tag } = element;
				if (
					tag === 'w:pPr' ||
					tag === 'mc:Fallback' ||
					this.vanishes( element )
				) {
					continue;
				}
				if ( tag === 'w:hyperlink' ) {
					const id = attr( element, 'r:id' );
					const target =
						( id &&
							index.package.relationships( part ).get( id )
								?.target ) ||
						'';
					visit( element, [
						...around,
						`link\t${ target }#${
							attr( element, 'w:anchor' ) ?? ''
						}`,
					] );
				} else if ( tag === 'w:fldSimple' ) {
					const field = {
						code: codeOf( attr( element, 'w:instr' ) ?? '' ),
						isResult: true,
						isShown: false,
					};
					fields.push( field );
					visit( element, around );
					fields.splice( fields.indexOf( field ), 1 );
					if ( ! field.isShown ) {
						show( '\u0001', [ `field\t${ field.code }` ] );
					}
				} else if ( CHANGE.test( tag ) ) {
					const isDecided =
						isOriginal && input.decided.has( element );
					const isMove = /move/.test( tag );
					const own = isOriginal ? [ TRACKED ] : [];
					const isTold = isOriginal && input.isTold( element );
					if (
						! isOriginal ||
						( input.isHidden( element ) && ! isTold )
					) {
						own.push( `change\t${ madeBy( element ) }` );
					}
					if (
						! isOriginal ||
						( input.isShown( element ) && ! isTold )
					) {
						own.push( `proposal\t${ proposedBy( element ) }` );
					}
					if ( isMove ) {
						own.push( `move\t${ madeBy( element ) }` );
					}
					visit(
						element,
						isDecided ? around : [ ...around, ...own ]
					);
				} else if ( tag === 'w:r' ) {
					this.run( element, fields, around, show );
				} else if ( OBJECT.test( tag ) ) {
					show( ...objectOf( element ), false );
				} else {
					visit( element, around );
				}
			}
		};
		visit( paragraph, [] );
	}

	private run(
		run: XmlElement,
		fields: Field[],
		around: string[],
		show: ( text: string, looks: string[], isFree?: boolean ) => void
	) {
		const rPr = child( run, 'w:rPr' );
		const looks = [ ...around ];
		const change = child( rPr, 'w:rPrChange' );
		const isFree =
			!! change &&
			this.isOriginal &&
			( this.input.decided.has( change ) || this.input.isTold( change ) );
		if (
			change &&
			! isFree &&
			( ! this.isOriginal || this.input.isHidden( change ) )
		) {
			looks.push( `change\t${ madeBy( change ) }` );
		}
		if (
			change &&
			! isFree &&
			( ! this.isOriginal || this.input.isShown( change ) )
		) {
			looks.push( `proposal\t${ madeBy( change ) }` );
		}
		for ( const item of childElements( rPr ) ) {
			if ( item.tag === 'w:rStyle' ) {
				// That of the words an empty control shows, or of an anchor.
				const style = attr( item, 'w:val' ) ?? '';
				if (
					! /placeholder|(?:note|comment)reference/i.test( style )
				) {
					looks.push( `character-style\t${ style }` );
				}
			} else if ( item.tag === 'w:rtl' ) {
				if ( isOn( item ) ) {
					looks.push( 'direction\trtl' );
				}
			} else if (
				! PLAIN_PART.test( item.tag ) &&
				// One that only had a hint for the choice of a font.
				valueOf( item ) !== 'w:rFonts' &&
				! (
					this.isOriginal && this.input.formats.has( sliceOf( item ) )
				)
			) {
				looks.push( `text-format\t${ valueOf( item ) }` );
			}
		}
		const visit = ( parent: XmlElement ) => {
			for ( const item of childElements( parent ) ) {
				const last = fields[ fields.length - 1 ];
				if ( item.tag === 'w:fldChar' ) {
					const type = attr( item, 'w:fldCharType' );
					if ( type === 'begin' ) {
						fields.push( {
							code: '',
							isResult: false,
							isShown: false,
						} );
					} else if ( last && type === 'separate' ) {
						last.code = codeOf( last.code );
						last.isResult = true;
					} else if ( last && type === 'end' ) {
						fields.pop();
						if ( ! last.isShown ) {
							show( '\u0001', [
								`field\t${ codeOf( last.code ) }`,
							] );
						}
					}
				} else if (
					/^w:(?:instrText|delInstrText)$/.test( item.tag )
				) {
					if ( last ) {
						last.code += textContent( item );
					}
				} else if ( /^w:(?:t|delText)$/.test( item.tag ) ) {
					show( textContent( item ), looks, isFree );
				} else if ( item.tag === 'w:sym' ) {
					show(
						'\u0002',
						[ ...looks, `text-format\t${ valueOf( item ) }` ],
						isFree
					);
				} else if ( OBJECT.test( item.tag ) ) {
					const [ text, own ] = objectOf( item );
					show(
						text,
						[
							...around.filter( ( look ) =>
								/^(?:change|move|tracked|proposal)/.test( look )
							),
							...own,
						],
						isFree
					);
				} else if ( ! /^(?:w:rPr|mc:Fallback)$/.test( item.tag ) ) {
					visit( item );
				}
			}
		};
		visit( run );
	}

	/**
	 * Reads what a paragraph shows, which only those that changed need.
	 * @param at Place among the paragraphs.
	 */
	read( at: number ) {
		const paragraph = this.paragraphs[ at ];
		const { element, fields } = paragraph;
		let isOpen = false;
		this.walk(
			element,
			fields.map( ( field ) => ( { ...field } ) ),
			( text, looks, isFree = false ) => {
				for ( const [ piece ] of text.matchAll(
					/[\p{L}\p{N}\p{M}_]+|\s+|[^]/gu
				) ) {
					if ( ! piece.trim() ) {
						isOpen = false;
						continue;
					}
					const last = paragraph.words[ paragraph.words.length - 1 ];
					const isWord = /^[\p{L}\p{N}]/u.test( piece );
					if ( isWord && isOpen && last ) {
						// A word can have several runs, with a look each.
						last.text += piece;
						looks.forEach( ( look ) => last.looks.add( look ) );
						last.isFree ||= isFree;
					} else {
						paragraph.words.push( {
							text: piece,
							looks: new Set( looks ),
							isFree,
							paragraph: at,
						} );
					}
					isOpen = isWord;
				}
			}
		);
		paragraph.text = paragraph.words
			.map( ( { text } ) => text )
			.join( ' ' );
		const pPr = child( element, 'w:pPr' );
		for ( const item of childElements( pPr ) ) {
			const local = item.tag.slice( 2 );
			if ( local === 'pStyle' ) {
				paragraph.props.add(
					`paragraph-style\t${ attr( item, 'w:val' ) }`
				);
			} else if ( local === 'bidi' ) {
				if ( isOn( item ) ) {
					paragraph.props.add( 'direction\tbidi' );
				}
			} else if ( local === 'sectPr' ) {
				paragraph.props.add( `section\t${ this.meaning( item ) }` );
			} else if ( ! /^(?:rPr|pPrChange|numPr|ind|jc)$/.test( local ) ) {
				paragraph.props.add( `paragraph-format\t${ valueOf( item ) }` );
			}
		}
		if ( ! paragraph.words.length ) {
			for ( const item of childElements( child( pPr, 'w:rPr' ) ) ) {
				if (
					! PLAIN_PART.test( item.tag ) &&
					! CHANGE.test( item.tag )
				) {
					paragraph.props.add( `text-format\t${ valueOf( item ) }` );
				}
			}
		}
	}

	everyChange(): XmlElement[] {
		return [ ...descendants( this.index.parts[ this.part ].root ) ].filter(
			( { tag } ) => CHANGE.test( tag ) || PROPERTY_CHANGE.test( tag )
		);
	}

	/** All changes of the document that the post still shows. */
	proposals(): XmlElement[] {
		return this.everyChange().filter(
			( element ) =>
				( CHANGE.test( element.tag ) ||
					/^w:[rp]PrChange$/.test( element.tag ) ) &&
				// What a formatting change says was there before.
				! PROPERTY_CHANGE.test( element.parent?.parent?.tag ?? '' ) &&
				( ! this.isOriginal ||
					( this.input.isShown( element ) &&
						! this.input.decided.has( element ) &&
						! this.input.isTold( element ) &&
						! this.vanishes( element.parent! ) ) )
		);
	}

	/** Changes that are no text: on marks, rows, cells and formatting. */
	changes(): Map< string, Changes > {
		const result = new Map< string, Changes >();
		for ( const element of descendants(
			this.index.parts[ this.part ].root
		) ) {
			const isMark =
				CHANGE.test( element.tag ) &&
				/^w:(?:rPr|trPr)$/.test( element.parent?.tag ?? '' );
			const isFormat = PROPERTY_CHANGE.test( element.tag );
			if (
				! ( isMark || isFormat ) ||
				// Those of text are looks of its words.
				( element.tag === 'w:rPrChange' &&
					element.parent?.parent?.tag === 'w:r' ) ||
				// What a formatting change says was there before.
				PROPERTY_CHANGE.test( element.parent?.parent?.tag ?? '' ) ||
				( this.isOriginal &&
					( this.input.decided.has( element ) ||
						this.input.isTold( element ) ||
						this.vanishes( element.parent! ) ||
						this.goesWithMark( element ) ||
						this.input.isRemoved( element ) ||
						// Only some paragraphs of a move can be decided.
						( /move/.test( element.tag ) &&
							this.input.isSettled( element ) ) ) )
			) {
				continue;
			}
			const key = madeBy( element );
			const own = result.get( key ) ?? { shown: 0, others: [] };
			result.set( key, own );
			if (
				this.isOriginal &&
				! this.input.isHidden( element ) &&
				! /move/.test( element.tag )
			) {
				own.shown += Number( this.input.isShown( element ) );
			} else {
				own.others.push( element );
			}
		}
		return result;
	}
}

/**
 * The name of a field, and for a reference what it refers to.
 * @param code
 */
function codeOf( code: string ): string {
	const [ name = '', target = '' ] = code.trim().split( /\s+/ );
	return /REF$|^HYPERLINK$/i.test( name ) ? `${ name } ${ target }` : name;
}

/**
 * What stands for a drawing among the words.
 * @param element
 */
function objectOf( element: XmlElement ): [ string, string[] ] {
	if ( element.tag.startsWith( 'm:' ) ) {
		return [ '\u0003', [ 'drawing\tequation' ] ];
	}
	const box = [ ...descendants( element, 'w:txbxContent' ) ][ 0 ];
	const isFloating = [ ...descendants( element, 'wp:anchor' ) ].length > 0;
	return [
		box ? '\u0004' : '\u0005',
		[
			...( isFloating ? [ 'floating\t' ] : [] ),
			...( box ? [ `drawing\t${ textContent( box ) }` ] : [] ),
		],
	];
}

const textOf = ( element: XmlElement | undefined ): string => {
	let at = element;
	while ( at && ! /^w:(?:p|tr|tbl)$/.test( at.tag ) ) {
		at = at.parent;
	}
	return at
		? [ ...descendants( at ) ]
				.filter( ( { tag } ) => /^w:(?:t|delText)$/.test( tag ) )
				.map( textContent )
				.join( '' )
		: '';
};

/**
 * Who proposed what and when; whether a text was moved is told elsewhere.
 * @param element
 */
const proposedBy = ( element: XmlElement ) => asText( madeBy( element ) );

const asText = ( change: string ) =>
	change
		.replace( /^w:moveFrom\b/, 'w:del' )
		.replace( /^w:moveTo\b/, 'w:ins' );

/**
 * What the original has that neither the new file has, nor an edit or a
 * decision in the post explains.
 * @param input
 */
export function census( input: CensusInput ): Miss[] {
	const { before, after } = input;
	const found = new Map< MissKind, Miss & { seen: Set< string > } >();
	const missing = (
		look: string,
		near: string,
		place: unknown,
		count = 1
	) => {
		const kind = look.split( '\t' )[ 0 ] as MissKind;
		const known = found.get( kind );
		// A look is missed once in a paragraph, however many words have it.
		const key = `${ look }\n${ place }`;
		if ( known?.seen.has( key ) ) {
			return;
		}
		if ( known ) {
			known.count += count;
			known.near ||= near;
			known.seen.add( key );
		} else {
			found.set( kind, { kind, count, near, seen: new Set( [ key ] ) } );
		}
	};
	compareSetup( input, missing );
	const stories = Object.entries( before.partOf ).filter( ( [ kind ] ) =>
		/^(?:footnotes|endnotes|comments)$/.test( kind )
	);
	for ( const [ part, now ] of [
		[ before.documentPart, after.documentPart ],
		...stories.map( ( [ kind, name ] ) => [ name, after.partOf[ kind ] ] ),
	] ) {
		const [ a, b ] = [ before.parts[ part ], after.parts[ now ] ];
		if ( a && b && a.source !== b.source ) {
			compareStories(
				input,
				new Story( input, part, true, now ),
				new Story( input, now, false ),
				missing
			);
		}
	}
	return [ ...found.values() ]
		.filter( ( { kind } ) => ! ( kind === 'link' && input.removed.links ) )
		.map( ( { kind, count, near } ) => ( { kind, count, near } ) );
}

type Report = (
	look: string,
	near: string,
	place: unknown,
	count?: number
) => void;

function compareStories(
	input: CensusInput,
	before: Story,
	after: Story,
	report: Report
) {
	// Paragraphs that are the same in both files need no reading.
	const keyOf = ( { element, fields }: Paragraph ) =>
		`${ fields
			.map( ( { code, isResult } ) => codeOf( code ) + isResult )
			.join() }\n${ sliceOf( element ) }`;
	const twins = new Map< string, number >();
	for ( const paragraph of after.paragraphs ) {
		const key = keyOf( paragraph );
		twins.set( key, ( twins.get( key ) ?? 0 ) + 1 );
	}
	const pick = ( story: Story, counts: Map< string, number > ) =>
		story.paragraphs.flatMap( ( paragraph, i ) => {
			const key = keyOf( paragraph );
			const left = counts.get( key ) ?? 0;
			counts.set( key, left - 1 );
			if ( left > 0 ) {
				return [];
			}
			story.read( i );
			return i;
		} );
	const kept = new Map< string, number >();
	for ( const paragraph of before.paragraphs ) {
		const key = keyOf( paragraph );
		kept.set( key, ( kept.get( key ) ?? 0 ) + 1 );
	}
	const left = pick( before, twins );
	const right = pick( after, kept );
	const nearOf = ( i: number ) => textOf( before.paragraphs[ i ].element );

	/** Changes of text the original has. */
	const people = new Set(
		before
			.everyChange()
			.filter( ( { tag } ) => CHANGE.test( tag ) )
			.flatMap( ( change ) => [
				madeBy( change ),
				proposedBy( change ),
				// What joined or split a paragraph can be written as either.
				madeBy( change ).replace( /^[^|]*/, 'w:ins' ),
				madeBy( change ).replace( /^[^|]*/, 'w:del' ),
			] )
	);
	const isUnmoved = ( look: string, now: Word ) =>
		now.looks.has(
			look
				.replace( /^move\tw:moveFrom/, 'change\tw:del' )
				.replace( /^move\tw:moveTo/, 'change\tw:ins' )
		);
	/** How often the file has a style or setting, more than before or not. */
	const totals = new Map< string, number >();
	const tally = ( story: Story, places: number[], sign: number ) =>
		places.forEach( ( place ) => {
			const { words, props } = story.paragraphs[ place ];
			const add = ( look: string, size: number ) =>
				/^(?:character-style|text-format|paragraph)/.test( look ) &&
				totals.set( look, ( totals.get( look ) ?? 0 ) + sign * size );
			for ( const { text, looks } of words ) {
				looks.forEach( ( look ) => {
					add( look, text.trim().length );
					if ( /^(?:change|proposal|move)/.test( look ) ) {
						const key = `${ look }\n${ text }`;
						totals.set( key, ( totals.get( key ) ?? 0 ) + sign );
					}
				} );
			}
			props.forEach( ( prop ) => add( prop, 1 ) );
		} );
	tally( after, right, 1 );
	tally( before, left, -1 );
	/** Paragraphs of which something is missing. */
	const faulty = new Set< unknown >();
	const missing: Report = ( look, near, place, size ) => {
		// It is still there, on text that was matched with other text.
		if ( totals.has( look ) && totals.get( look )! >= 0 ) {
			return;
		}
		// Each of those is held against one like it.
		if ( input.hasSameObjects && /^(?:drawing|floating)/.test( look ) ) {
			return;
		}
		faulty.add( place );
		report( look, near, place, size );
	};
	/** Whose changes the text of a paragraph got when it was written anew. */
	const rewritten = new Map< number, Set< string > >();
	const lookFor = ( word: Word, now: Word ) => {
		if ( word.isFree ) {
			return;
		}
		for ( const look of now.looks ) {
			const [ kind, key ] = look.split( '\t' );
			if (
				kind !== 'change' ||
				! people.has( key ) ||
				word.looks.has( look ) ||
				word.looks.has( `proposal\t${ asText( key ) }` ) ||
				word.looks.has( `move\t${ key }` )
			) {
				continue;
			}
			rewritten.set(
				word.paragraph,
				( rewritten.get( word.paragraph ) ?? new Set() ).add(
					authorOf( key )
				)
			);
			if ( ! word.looks.has( TRACKED ) ) {
				missing(
					`spread\t${ key }`,
					nearOf( word.paragraph ),
					word.paragraph
				);
			}
		}
		for ( const look of word.looks ) {
			if ( look === TRACKED || now.looks.has( look ) ) {
				continue;
			}
			if (
				look.startsWith( 'proposal' ) &&
				! now.looks.has( TRACKED ) &&
				! input.isUnedited(
					before.paragraphs[ word.paragraph ].element
				)
			) {
				// That is so in the post too, or it is told of there.
				continue;
			}
			if ( look.startsWith( 'move\t' ) ) {
				// A move that somebody undid is no longer marked at all.
				if ( ! isUnmoved( look, now ) ) {
					continue;
				}
			}
			// Of text that is there twice, once deleted and once inserted, only
			// one can have the change.
			if ( ( totals.get( `${ look }\n${ word.text }` ) ?? -1 ) >= 0 ) {
				continue;
			}
			missing(
				look.replace( /^proposal/, 'change' ),
				nearOf( word.paragraph ),
				word.paragraph
			);
		}
	};
	const compareProps = ( i: number, j: number ) => {
		const { element, props, isFree } = before.paragraphs[ i ];
		if ( isFree || input.isReshaped( element ) ) {
			return;
		}
		for ( const prop of props ) {
			if ( ! after.paragraphs[ j ].props.has( prop ) ) {
				missing( prop, nearOf( i ), i );
			}
		}
	};
	/**
	 * Whether the mark lost changes, though the next paragraph, which they are
	 * about, is the same too.
	 * @param i
	 * @param j
	 */
	const hasLostMark = ( i: number, j: number ) => {
		const [ next, following ] = [
			before.paragraphs[ i + 1 ]?.element,
			after.paragraphs[ j + 1 ]?.element,
		];
		return (
			!! next === !! following &&
			( ! next ||
				( input.isUnedited( next ) &&
					! before.isDecided( next ) &&
					textContent( next ) === textContent( following ) ) ) &&
			before
				.marks( i )
				.some( ( mark ) => ! after.marks( j ).includes( mark ) )
		);
	};
	const isSame = ( element: XmlElement ) =>
		input.isUnedited( element ) && ! before.isDecided( element );
	const alike = new Map< string, boolean >();
	/**
	 * Whether the new file has as many paragraphs like this one as before.
	 * @param element
	 */
	const isElsewhere = ( element: XmlElement ) => {
		if ( ! isSame( element ) ) {
			return false;
		}
		const key = before.meaning( element );
		const text = textContent( element );
		const count = ( story: Story, isOwn = isSame ) =>
			story.paragraphs.filter(
				( item ) =>
					textContent( item.element ) === text &&
					isOwn( item.element ) &&
					story.meaning( item.element ) === key
			).length;
		let result = alike.get( key );
		if ( result === undefined ) {
			result = count( after, () => true ) >= count( before );
			alike.set( key, result );
		}
		return result;
	};
	/**
	 * Looks at all of a paragraph, after what was looked for one by one.
	 * @param i
	 * @param j
	 * @param isOnly Whether no other paragraph has this text.
	 */
	const compareAll = ( i: number, j: number, isOnly: boolean ) => {
		const { element, isFree } = before.paragraphs[ i ];
		if (
			! faulty.has( i ) &&
			! isFree &&
			before.paragraphs[ i ].text === after.paragraphs[ j ].text &&
			input.isUnedited( element ) &&
			! before.isDecided( element ) &&
			( ( before.meaning( element ) !==
				after.meaning( after.paragraphs[ j ].element ) &&
				! isElsewhere( element ) ) ||
				( isOnly && hasLostMark( i, j ) ) )
		) {
			const bare = ( meaning: string ) =>
				meaning
					.replace( /<w:(?:ins|del) [^>]*>/g, '' )
					.replace( /<\/>/g, '' );
			const now = after.meaning( after.paragraphs[ j ].element );
			missing(
				rewritten.has( i ) &&
					bare( before.meaning( element ) ) === bare( now )
					? 'spread\t'
					: 'unedited\t',
				nearOf( i ),
				i
			);
		}
	};

	// First those with the same text, wherever they are now.
	const byText = new Map< string, number[] >();
	for ( const j of right ) {
		const { text } = after.paragraphs[ j ];
		byText.set( text, [ ...( byText.get( text ) ?? [] ), j ] );
	}
	const nearest = ( words: Word[], places: number[] ) => {
		let best: number | undefined;
		let least = Infinity;
		for ( const place of places.slice( 0, 20 ) ) {
			const now = after.paragraphs[ place ].words;
			let count = 0;
			words.forEach( ( { looks }, k ) =>
				looks.forEach( ( look ) => {
					count += Number( ! now[ k ]?.looks.has( look ) );
				} )
			);
			if ( count < least ) {
				[ best, least ] = [ place, count ];
			}
		}
		return best;
	};
	let all: string | undefined;
	const allText = () =>
		( all ??= right
			.map( ( j ) => after.paragraphs[ j ].text )
			.join( ' ' ) );
	const paired = new Set< number >();
	const rest: number[] = [];
	const blanks: number[] = [];
	for ( const i of left ) {
		const { text, words } = before.paragraphs[ i ];
		if ( ! text ) {
			blanks.push( i );
			continue;
		}
		const same = byText.get( text );
		// Which of several is the same one is not always clear.
		const isOnly = same?.length === 1;
		const j = same && nearest( words, same );
		if ( j === undefined ) {
			rest.push( i );
			const { element, isFree } = before.paragraphs[ i ];
			if (
				! isFree &&
				input.isUnedited( element ) &&
				! before.isDecided( element ) &&
				! isElsewhere( element ) &&
				// Text can be in another paragraph, if changes on their marks
				// come to the same.
				! allText().includes( text )
			) {
				missing( 'unedited\t', nearOf( i ), i );
			}
			continue;
		}
		same!.splice( same!.indexOf( j ), 1 );
		paired.add( j );
		words.forEach( ( word, k ) =>
			lookFor( word, after.paragraphs[ j ].words[ k ] )
		);
		compareProps( i, j );
		compareAll( i, j, isOnly );
	}

	// Then word by word.
	const x = rest.flatMap( ( i ) => before.paragraphs[ i ].words );
	const y = right
		.filter( ( j ) => ! paired.has( j ) )
		.flatMap( ( j ) => after.paragraphs[ j ].words );
	const matches: Match[] = diff(
		x.map( ( { text } ) => text ),
		y.map( ( { text } ) => text )
	);
	const partners = new Map< number, number >();
	const taken = new Set< number >();
	for ( const [ i, j ] of matches ) {
		lookFor( x[ i ], y[ j ] );
		const [ from, to ] = [ x[ i ].paragraph, y[ j ].paragraph ];
		if ( ! partners.has( from ) && ! taken.has( to ) ) {
			partners.set( from, to );
			taken.add( to );
			compareProps( from, to );
		}
	}
	let [ i, j ] = [ 0, 0 ];
	for ( const [ nextI, nextJ ] of [
		...matches,
		[ x.length, y.length ] as Match,
	] ) {
		const gone = x.slice( i, nextI );
		const made = y.slice( j, nextJ );
		i = nextI + 1;
		j = nextJ + 1;
		for ( const at of new Set(
			gone.map( ( { paragraph } ) => paragraph )
		) ) {
			const old = gone.filter( ( { paragraph } ) => paragraph === at );
			const own = made.filter(
				( { paragraph } ) => paragraph === partners.get( at )
			);
			// Text that took the place of other text looks as that did.
			const isObject = ( { text }: Word ) =>
				/^[\u0001-\u0005]$/.test( text );
			if ( own.length && ! old.some( isObject ) ) {
				for ( const look of old[ 0 ].looks ) {
					if (
						! /^(?:tracked|proposal)/.test( look ) &&
						! look.startsWith( 'link' ) &&
						( ! look.startsWith( 'move' ) ||
							own.every( ( word ) =>
								isUnmoved( look, word )
							) ) &&
						old.every(
							( { looks, isFree } ) =>
								! isFree && looks.has( look )
						) &&
						! own.some( ( { looks } ) => looks.has( look ) )
					) {
						missing( look, nearOf( at ), at );
					}
				}
			}
			for ( const { text, looks } of old ) {
				if (
					/^[\u0003-\u0005]$/.test( text ) &&
					partners.has( at ) &&
					! input.removed[ text === '\u0005' ? 'images' : 'labels' ]
				) {
					missing(
						[ ...looks ].find( ( look ) =>
							/^(?:floating|drawing)/.test( look )
						) ?? 'drawing\t',
						nearOf( at ),
						at
					);
				}
			}
		}
	}

	compareBlanks(
		input,
		before,
		after,
		blanks,
		byText.get( '' ) ?? [],
		isElsewhere,
		missing,
		( place ) => faulty.has( place ) || missing( 'unedited\t', '', place )
	);
	const places = new Map(
		before.paragraphs.map( ( { element }, place ) => [ element, place ] )
	);
	compareChanges( before, after, missing, ( change ) => {
		let at: XmlElement | undefined = change;
		while ( at && ! places.has( at ) ) {
			at = at.parent;
		}
		const place = places.get( at! );
		// The mark that splits two paragraphs is in one of them.
		return (
			place !== undefined &&
			[ -1, 0, 1 ].some( ( next ) =>
				rewritten
					.get( place + next )
					?.has( authorOf( madeBy( change ) ) )
			)
		);
	} );
	compareUnedited( input, before, after, report );
}

/**
 * Tables that the post still has as they were, without their text.
 * @param input
 * @param before
 * @param after
 * @param missing
 */
function compareUnedited(
	input: CensusInput,
	before: Story,
	after: Story,
	missing: Report
) {
	const places = after.scattered();
	for ( const [ key, elements ] of before.scattered() ) {
		const own = elements.filter(
			( element ) =>
				! before.isDecided( element ) &&
				( key.startsWith( 'drawing' ) ||
					input.isUnedited( paragraphAt( element ) ) )
		);
		const gone = own.length - ( places.get( key )?.length ?? 0 );
		if ( gone > 0 && ! /\t_GoBack$/.test( key ) ) {
			missing( key, textOf( own[ 0 ] ), key, gone );
		}
	}
	compareRows( input, before, after, missing );
}

/** A table with what it says besides its text. */
interface Shape {
	table: XmlElement;
	rows: XmlElement[];
	/** Of the table and all rows. */
	meaning: string;
	text: string;
	place: number;
}

/**
 * The rows of a table, but not those of tables in it.
 * @param table
 */
const rowsIn = ( table: XmlElement ): XmlElement[] =>
	childElements( table ).flatMap( ( item ) => {
		if ( item.tag === 'w:tr' ) {
			return [ item ];
		}
		return /^w:(?:sdt|sdtContent|customXml|ins|del|moveFrom|moveTo)$/.test(
			item.tag
		)
			? rowsIn( item )
			: [];
	} );

/**
 * Finds the tables of the first list in the second: the same ones first, then
 * those with the same text, then those with most words in common.
 * @param old
 * @param now
 */
function pairTables( old: Shape[], now: Shape[] ): Map< Shape, Shape > {
	const pairs = new Map< Shape, Shape >();
	const free = new Set( now );
	const take = ( shape: Shape, own?: Shape ) => {
		if ( own ) {
			pairs.set( shape, own );
			free.delete( own );
		}
	};
	const nearest = ( place: number, list: Shape[] ) =>
		list.sort(
			( a, b ) =>
				Math.abs( a.place - place ) - Math.abs( b.place - place )
		)[ 0 ];
	for ( const isSame of [
		( a: Shape, b: Shape ) => a.text === b.text && a.meaning === b.meaning,
		( a: Shape, b: Shape ) => a.text === b.text,
	] ) {
		for ( const shape of old ) {
			if ( ! pairs.has( shape ) ) {
				take(
					shape,
					nearest(
						shape.place,
						[ ...free ].filter( ( other ) =>
							isSame( shape, other )
						)
					)
				);
			}
		}
	}
	const wordsOf = ( { text }: Shape ) =>
		new Set( text.match( /[\p{L}\p{N}]+/gu )?.slice( 0, 500 ) );
	const words = new Map(
		[ ...free ].map( ( item ) => [ item, wordsOf( item ) ] )
	);
	for ( const shape of old ) {
		if ( pairs.has( shape ) || ! free.size ) {
			continue;
		}
		const own = [ ...wordsOf( shape ) ];
		const shared = ( item: Shape ) =>
			own.filter( ( word ) => words.get( item )!.has( word ) ).length;
		const best = Math.max( ...[ ...free ].map( shared ) );
		take(
			shape,
			nearest(
				shape.place,
				[ ...free ].filter( ( item ) => shared( item ) === best )
			)
		);
	}
	return pairs;
}

/**
 * Tables, and of those that were edited the rows and cells, without what is
 * in the cells.
 * @param input
 * @param before
 * @param after
 * @param missing
 */
function compareRows(
	input: CensusInput,
	before: Story,
	after: Story,
	missing: Report
) {
	const shapesOf = ( story: Story ) =>
		story.tables().map( ( table, place ): Shape => ( {
			table,
			place,
			rows: rowsIn( table ),
			meaning: story.meaning( table ),
			text: textContent( table ),
		} ) );
	const old = shapesOf( before ).filter(
		( { table } ) =>
			! before.vanishes( table ) && ! input.isRemoved( table )
	);
	const pairs = pairTables( old, shapesOf( after ) );
	for ( const shape of old ) {
		const { table, rows, meaning, place } = shape;
		const now = pairs.get( shape );
		if ( meaning === now?.meaning ) {
			continue;
		}
		if ( input.isUnedited( table ) ) {
			if ( ! before.isDecided( table ) ) {
				missing( 'unedited\t', textOf( table ), `table ${ place }` );
			}
			continue;
		}
		// The table itself, then its rows.
		const shellOf = ( story: Story, element: XmlElement ) =>
			element.tag === 'w:tr' ? story.meaning( element ) : '';
		const kept = rows.filter(
			( row ) => ! before.vanishes( row ) && ! input.isRemoved( row )
		);
		const others = now?.rows ?? [];
		const found = new Set(
			diff(
				kept.map( ( row ) => shellOf( before, row ) ),
				others.map( ( row ) => shellOf( after, row ) )
			).map( ( [ x ] ) => x )
		);
		kept.forEach( ( row, x ) => {
			if (
				! found.has( x ) &&
				input.isShaped( row ) &&
				! before.isDecided( row )
			) {
				missing(
					'table\t',
					textOf( row ),
					`row ${ place } ${ rows.indexOf( row ) }`
				);
			}
		} );
		for ( const tag of [ 'w:tblPr', 'w:tblGrid' ] ) {
			const [ a, b ] = [ table, now?.table ].map( ( item ) =>
				child( item, tag )
			);
			if (
				a &&
				! before.isDecided( a ) &&
				( tag === 'w:tblPr' || kept.every( input.isShaped ) ) &&
				before.meaning( a ) !== ( b ? after.meaning( b ) : '' )
			) {
				missing( 'table\t', textOf( table ), `${ tag } ${ place }` );
			}
		}
	}
}

/**
 * Parts that say which others there are.
 * @param name
 */
const isPlumbing = ( name: string ) =>
	/\.rels$|^\[Content_Types\]\.xml$|comments\w+\.xml$|people\.xml$/.test(
		name
	);

/**
 * The elements of a list of parts, with their attributes in one order.
 * @param xml
 */
const entriesOf = ( xml: string ) =>
	(
		xml.match( /<(?:\w+:)?(?:Relationship|Default|Override)\s[^>]*>/g ) ??
		[]
	).map( ( entry ) =>
		( entry.match( /\w+="[^"]*"/g ) ?? [] ).sort().join( ' ' )
	);

const isSame = ( a: Uint8Array | undefined, b: Uint8Array | undefined ) =>
	a?.length === b?.length && !! a?.every( ( byte, i ) => byte === b![ i ] );

/**
 * What the rest of the file says: comments, styles, lists and settings.
 * @param input
 * @param input.before
 * @param input.after
 * @param input.decided
 * @param input.comments
 * @param input.hasSameLists
 * @param input.isUnedited
 * @param input.opened
 * @param missing
 */
function compareSetup(
	{
		before,
		after,
		decided,
		comments,
		hasSameLists,
		isUnedited,
		opened,
	}: CensusInput,
	missing: Report
) {
	const embedded = new Set< string | undefined >();
	if ( opened.size ) {
		for ( const [ id, { target } ] of before.package.relationships(
			before.documentPart
		) ) {
			if ( opened.has( id ) ) {
				embedded.add( target );
			}
		}
	}
	const free = new Set( [ ...decided.keys() ].map( ( { src } ) => src ) );
	const { partOf } = before;
	const names = new Set( after.package.names() );
	for ( const name of before.package.names() ) {
		if ( embedded.has( name ) ) {
			continue;
		}
		const old = before.parts[ name ]?.root;
		const now = after.parts[ name ]?.root;
		if ( ! old || ! now ) {
			if (
				! names.has( name ) ||
				( ! isPlumbing( name ) &&
					! isSame(
						before.package.get( name ),
						after.package.get( name )
					) )
			) {
				missing( 'setup\t', '', name );
			}
			continue;
		}
		if ( free.has( old.src ) || old.src === now.src ) {
			continue;
		}
		if (
			[ partOf.styles, partOf.settings ].includes( name ) ||
			( name === partOf.numbering && hasSameLists )
		) {
			const left = new Set(
				childElements( now ).map( ( item ) => valueOf( item ) )
			);
			childElements( old ).forEach( ( item, i ) => {
				if ( ! left.has( valueOf( item ) ) ) {
					missing( 'setup\t', '', `${ name } ${ i }` );
				}
			} );
		} else if ( /(?:header|footer)\d*\.xml$/.test( name ) ) {
			missing( 'setup\t', '', name );
		}
	}
	compareComments( before, after, comments, isUnedited, missing );
	// Where links, pictures and other parts are.
	for ( const name of names ) {
		if ( ! /\.rels$|^\[Content_Types\]\.xml$/.test( name ) ) {
			continue;
		}
		const [ old, now ] = [ before, after ].map(
			( index ) => index.package.text( name ) ?? ''
		);
		if ( old === now ) {
			continue;
		}
		const left = new Set( entriesOf( now ) );
		// What says where the embedded files are and of what kind goes with them.
		const isOpened = ( entry: string ) =>
			opened.size > 0 &&
			( opened.has( /\bId="([^"]*)"/.exec( entry )?.[ 1 ] ) ||
				[ ...embedded ].some(
					( part ) =>
						entry.includes( `PartName="/${ part }"` ) ||
						( entry.includes( 'Extension="' ) &&
							part
								?.toLowerCase()
								.endsWith(
									`.${ /\bExtension="([^"]*)"/
										.exec( entry )?.[ 1 ]
										.toLowerCase() }`
								) )
				) );
		if (
			entriesOf( old ).some(
				( entry ) => ! left.has( entry ) && ! isOpened( entry )
			)
		) {
			missing( 'setup\t', '', name );
		}
	}
	// Lines between footnotes and the text, and what goes on on the next page.
	const linesOf = ( { parts, partOf: own }: SourceIndex ) =>
		[ own.footnotes, own.endnotes ].flatMap( ( name ) =>
			childElements( parts[ name ]?.root )
				.filter( ( item ) => attr( item, 'w:type' ) )
				.map( ( item ) => meaningOf( item, () => '' ) )
		);
	const lines = linesOf( after );
	linesOf( before ).forEach( ( line, i ) => {
		if ( ! lines.includes( line ) ) {
			missing( 'setup\t', '', `line ${ i }` );
		}
	} );
	// The page setup at the end of the document.
	const [ old, now ] = [ before, after ].map( ( { parts, documentPart } ) =>
		child( child( parts[ documentPart ].root, 'w:body' ), 'w:sectPr' )
	);
	const pageOf = ( index: SourceIndex, element: XmlElement ) =>
		meaningOf(
			element,
			( id ) =>
				index.package.relationships( index.documentPart ).get( id )
					?.target ?? ''
		);
	if (
		old &&
		! [ ...descendants( old ) ].some( ( item ) => decided.has( item ) ) &&
		( ! now || pageOf( before, old ) !== pageOf( after, now ) )
	) {
		missing( 'setup\t', '', 'page' );
	}
}

interface Range {
	/** Its text in the first and the last paragraph it is in. */
	start: string;
	end: string;
	marks: XmlElement[];
}

/**
 * The text each comment is about.
 * @param index
 */
function rangesOf( index: SourceIndex ): Map< string, Range > {
	const ranges = new Map< string, Range >();
	const open = new Map< string, string[] >();
	const { root } = index.parts[ index.documentPart ];
	for ( const element of descendants( root ) ) {
		const id = attr( element, 'w:id' ) ?? '';
		if ( element.tag === 'w:commentRangeStart' ) {
			ranges.set( id, { start: '', end: '', marks: [ element ] } );
			open.set( id, [ '' ] );
		} else if ( element.tag === 'w:commentRangeEnd' ) {
			const range = ranges.get( id );
			const texts = open.get( id );
			if ( range && texts ) {
				range.marks.push( element );
				[ range.start, range.end ] = [ texts[ 0 ], texts.at( -1 )! ];
				open.delete( id );
			}
		} else if ( element.tag === 'w:p' ) {
			open.forEach( ( texts ) => texts.push( '' ) );
		} else if ( /^w:(?:t|delText)$/.test( element.tag ) ) {
			for ( const texts of open.values() ) {
				texts.push( texts.pop() + textContent( element ) );
			}
		}
	}
	return ranges;
}

function compareComments(
	before: SourceIndex,
	after: SourceIndex,
	comments: Set< string >,
	isUnedited: CensusInput[ 'isUnedited' ],
	missing: Report
) {
	const wordsOf = ( node: XmlElement ) =>
		[ 'w:author', 'w:date', 'w:initials' ]
			.map( ( name ) => attr( node, name ) ?? '' )
			.join( '|' ) +
		childElements( node )
			.map( ( item ) => meaningOf( item, () => '' ) )
			.join( '' );
	const threadsOf = ( { parts, partOf }: SourceIndex ) =>
		new Map(
			childElements( parts[ partOf.commentsExtended ]?.root ).map(
				( item ) => [ attr( item, 'w15:paraId' ), valueOf( item ) ]
			)
		);
	const [ was, is ] = [ before, after ].map( threadsOf );
	const [ from, to ] = [ before, after ].map( rangesOf );
	const [ had, has ] = [ before, after ].map(
		( { parts, documentPart } ) =>
			new Set(
				[
					...descendants(
						parts[ documentPart ].root,
						'w:commentReference'
					),
				].map( ( item ) => attr( item, 'w:id' ) )
			)
	);
	const hasOtherRange = ( range?: Range, other?: Range ) =>
		!! range &&
		// One without an end goes on over whatever was added.
		( other?.marks.length !== range.marks.length ||
			( range.marks.every( isUnedited ) &&
				( range.start !== other.start || range.end !== other.end ) ) );
	for ( const [ id, node ] of before.commentNodes ) {
		if ( ! comments.has( id ) ) {
			continue;
		}
		const now = after.commentNodes.get( id );
		if (
			! now ||
			( had.has( id ) && ! has.has( id ) ) ||
			wordsOf( node ) !== wordsOf( now ) ||
			hasOtherRange( from.get( id ), to.get( id ) ) ||
			// Replies and what is resolved are kept by paragraph.
			childElements( node, 'w:p' ).some( ( item ) => {
				const key = attr( item, 'w14:paraId' );
				return key && was.get( key ) !== is.get( key );
			} )
		) {
			missing( 'comment\t', '', id );
		}
	}
}

/**
 * Paragraphs without text: each is held against the one most like it.
 * @param input
 * @param before
 * @param after
 * @param left
 * @param right
 * @param isElsewhere Whether the new file has as many like it.
 * @param missing
 * @param onUnedited  Called for one that nobody edited and that is not there.
 */
function compareBlanks(
	input: CensusInput,
	before: Story,
	after: Story,
	left: number[],
	right: number[],
	isElsewhere: ( element: XmlElement ) => boolean,
	missing: Report,
	onUnedited: ( place: number ) => void
) {
	const free = [ ...right ];
	const open = left
		.filter( ( i ) => {
			const { element, isFree } = before.paragraphs[ i ];
			return ! isFree && ! input.isReshaped( element );
		} )
		.flatMap( ( i ) => {
			let best: { j: number; lost: string[] } | undefined;
			const { element } = before.paragraphs[ i ];
			if ( isElsewhere( element ) ) {
				const same = free.find(
					( j ) =>
						after.meaning( after.paragraphs[ j ].element ) ===
						before.meaning( element )
				);
				if ( same !== undefined ) {
					free.splice( free.indexOf( same ), 1 );
				}
				return [];
			}
			for ( const j of free ) {
				const lost = [ ...before.paragraphs[ i ].props ].filter(
					( prop ) => ! after.paragraphs[ j ].props.has( prop )
				);
				if ( ! best || lost.length < best.lost.length ) {
					best = { j, lost };
				}
				if ( ! lost.length ) {
					break;
				}
			}
			if ( best ) {
				free.splice( free.indexOf( best.j ), 1 );
			}
			return { i, lost: best?.lost ?? [] };
		} );
	for ( const { i, lost } of open ) {
		lost.forEach( ( prop ) => missing( prop, '', i ) );
		const { element } = before.paragraphs[ i ];
		if ( input.isUnedited( element ) && ! before.isDecided( element ) ) {
			onUnedited( i );
		}
	}
}

/**
 * Changes that are not about words.
 * @param before
 * @param after
 * @param missing
 * @param isRewritten Whether a change is a deletion and an insertion now, by the
 *                    same author.
 */
function compareChanges(
	before: Story,
	after: Story,
	missing: Report,
	isRewritten: ( change: XmlElement ) => boolean
) {
	const now = after.changes();
	const people = new Set( after.proposals().map( proposedBy ) );
	for ( const element of before.proposals() ) {
		const key = proposedBy( element );
		if ( ! people.has( key ) && ! isRewritten( element ) ) {
			missing( `change\t${ key }`, textOf( element ), key );
		}
	}
	for ( const [ key, { shown, others } ] of before.changes() ) {
		const left = now.get( key )?.others ?? [];
		const ids = new Set( left.map( ( item ) => attr( item, 'w:id' ) ) );
		const lost = others.filter(
			( item ) => ! ids.has( attr( item, 'w:id' ) )
		);
		// One that the post shows can be written in another way, but does not
		// stand in for one that it does not show.
		const told = lost.filter( isRewritten ).length;
		const gone =
			Math.max(
				others.length - left.length,
				Math.min( lost.length, others.length + shown - left.length )
			) - told;
		if ( gone <= 0 ) {
			continue;
		}
		const at =
			lost.find( ( item ) => ! isRewritten( item ) ) ?? others[ 0 ];
		const isMove = key.includes( 'move' );
		if (
			isMove &&
			! now.has(
				key
					.replace( 'w:moveFrom', 'w:del' )
					.replace( 'w:moveTo', 'w:ins' )
			)
		) {
			continue;
		}
		missing(
			`${ isMove ? 'move' : 'change' }\t${ key }`,
			textOf( at ),
			'',
			gone
		);
	}
}

const NAMES: Record< MissKind, [ string, string ] > = {
	field: [ 'field', 'fields' ],
	link: [ 'link', 'links' ],
	'character-style': [ 'character style', 'character styles' ],
	'paragraph-style': [ 'paragraph style', 'paragraph styles' ],
	direction: [ 'right-to-left setting', 'right-to-left settings' ],
	floating: [
		'picture that text flows around',
		'pictures that text flows around',
	],
	drawing: [ 'drawing or equation', 'drawings or equations' ],
	change: [ 'tracked change', 'tracked changes' ],
	move: [ 'tracked move', 'tracked moves' ],
	'paragraph-format': [ 'paragraph setting', 'paragraph settings' ],
	'text-format': [ 'text setting', 'text settings' ],
	spread: [ 'text without a change', 'texts without a change' ],
	section: [ 'section break', 'section breaks' ],
	table: [ 'table setting', 'table settings' ],
	comment: [ 'comment as it was', 'comments as they were' ],
	unedited: [
		'paragraph or table that you did not edit as it was',
		'paragraphs or tables that you did not edit as they were',
	],
	bookmark: [ 'bookmark', 'bookmarks' ],
	control: [ 'content control', 'content controls' ],
	setup: [
		'style, list, page or document setting',
		'styles, lists, pages or document settings',
	],
};

/** Notices that already say it, by what is missing. */
const TOLD: Partial< Record< MissKind, string[] > > = {
	bookmark: [ 'link-target' ],
	field: [ 'field-text', 'hidden-content', 'label-edit', 'embedded-file' ],
	link: [ 'field-text', 'link-address', 'link-target' ],
	floating: [ 'image-edit', 'image' ],
	drawing: [ 'hidden-content', 'label-edit', 'embedded-file' ],
	move: [ 'move-split' ],
	table: [ 'table-rebuilt', 'table-edited', 'table-format-lost' ],
	comment: [ 'comment-anchor' ],
};

/**
 * Says that the file proposes more than the post does.
 * @param names
 * @param size
 */
export function rewrittenNotice( names: string[], size: number ): Loss {
	const others = size > 5 ? ` and ${ size - 5 } more` : '';
	return {
		severity: 'lost',
		code: 'change-rewritten',
		message: `A change that joined, split or formatted a paragraph is still undecided. In the Word file it is a deletion of the old text and an insertion of the new text, by the same author: ${ names
			.slice( 0, 5 )
			.join( ', ' ) }${ others }.`,
		count: size,
	};
}

/**
 * One message for all that is missing, but not for what another one says.
 * @param missing
 * @param losses
 */
export function censusNotice( missing: Miss[], losses: Loss[] ): Loss[] {
	const codes = new Set( losses.map( ( { code } ) => code ) );
	/**
	 * Whether other notices speak of as many as are missing.
	 * @param root0
	 * @param root0.kind
	 * @param root0.count
	 */
	const isTold = ( { kind, count }: Miss ) => {
		const told = losses.filter( ( { code } ) =>
			TOLD[ kind ]?.includes( code )
		);
		return (
			told.length > 0 &&
			// Parts of one move, field or table are missed one by one.
			( /^(?:move|field|link|table)$/.test( kind ) ||
				told.reduce( ( sum, item ) => sum + ( item.count ?? 1 ), 0 ) >=
					count )
		);
	};
	const spread = missing.find( ( { kind } ) => kind === 'spread' );
	const notices =
		spread &&
		! codes.has( 'change-rewritten' ) &&
		! codes.has( 'mark-taken-over' )
			? [ rewrittenNotice( [ quoted( spread.near ) ], spread.count ) ]
			: [];
	const list = missing.filter(
		( miss ) => miss.kind !== 'spread' && ! isTold( miss )
	);
	if ( ! list.length ) {
		return notices;
	}
	const parts = list.map( ( { kind, count, near } ) => {
		const name = quoted( near );
		return `${ count } ${ NAMES[ kind ][ count > 1 ? 1 : 0 ] }${
			name.length > 2
				? ` (${ count > 1 ? 'first ' : '' }in ${ name })`
				: ''
		}`;
	} );
	return [
		...notices,
		{
			severity: 'lost',
			code: 'not-kept',
			message: `The Word file has changed more than the post shows. Compared with the original, it no longer has ${ parts.join(
				', '
			) }.`,
			count: list.reduce( ( sum, { count } ) => sum + count, 0 ),
		},
	];
}
