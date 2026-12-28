/**
 * Marks that come in pairs, when a decision takes one of them away: the ends of
 * a range, and the parts of a field.
 */
import { attr, child, childElements, descendants, textContent } from './xml.ts';
import type { XmlElement, XmlNode } from './xml.ts';
import { applySplices, rootOf } from './write-package.ts';
import type { Splice } from './write-package.ts';
import type { Decision } from './write-resolve.ts';

export interface PairPlan {
	/** Elements to leave out. */
	dropped: Set< XmlNode >;
	/** Field parts to write before and after a run. */
	before: Map< XmlNode, string >;
	after: Map< XmlNode, string >;
	/** Fields whose result is ordinary text from now on. */
	fieldsLost: number;
}

const INSERTIONS = new Set( [ 'w:ins', 'w:moveTo' ] );
const DELETIONS = new Set( [ 'w:del', 'w:moveFrom' ] );
const isChange = ( tag: string ) =>
	INSERTIONS.has( tag ) || DELETIONS.has( tag );
const EMPTY_CONTENT = new Set( [
	'w:rPr',
	'w:fldChar',
	'w:instrText',
	'w:delInstrText',
	'w:lastRenderedPageBreak',
] );

/** One field, or the ranges, of a part. */
interface Field {
	parts: Partial< Record< 'begin' | 'separate' | 'end', XmlElement > >;
	/** What stands between the parts, by run. */
	code: XmlElement[];
	result: XmlElement[];
}

/**
 * Finds out which marks lose their other half, and what to do about it.
 *
 * @param root        Root element of a part.
 * @param decisions   What was decided for each change element of the part.
 * @param goneRows    Rows that go, because all in them was moved away.
 * @param brokenMoves Moves that become insertions and deletions.
 */
export function planPairs(
	root: XmlElement,
	decisions: Map< XmlElement, Decision >,
	goneRows: Set< XmlElement >,
	brokenMoves: Set< XmlNode >
): PairPlan {
	const plan: PairPlan = {
		dropped: new Set(),
		before: new Map(),
		after: new Map(),
		fieldsLost: 0,
	};
	const removes = ( element: XmlElement ) => {
		const decision = decisions.get( element );
		return (
			( decision === 'rejected' && INSERTIONS.has( element.tag ) ) ||
			( decision === 'accepted' && DELETIONS.has( element.tag ) )
		);
	};
	const isCellGone = ( cell: XmlElement ) =>
		childElements( child( cell, 'w:tcPr' ) ).some(
			( item ) =>
				( item.tag === 'w:cellIns' &&
					decisions.get( item ) === 'rejected' ) ||
				( item.tag === 'w:cellDel' &&
					decisions.get( item ) === 'accepted' )
		);
	const isRowGone = ( row: XmlElement ) => {
		const cells = childElements( row, 'w:tc' );
		return (
			goneRows.has( row ) ||
			childElements( child( row, 'w:trPr' ) ).some( removes ) ||
			( cells.length > 0 && cells.every( isCellGone ) )
		);
	};
	// Whether an element goes with a row or cell, or with a change around it.
	const inTable = new Map< XmlElement, boolean >();
	const isInGoneRow = ( element: XmlElement ): boolean => {
		let gone = inTable.get( element );
		if ( gone === undefined ) {
			gone =
				( element.tag === 'w:tr' && isRowGone( element ) ) ||
				( element.tag === 'w:tc' && isCellGone( element ) ) ||
				( element.parent !== undefined &&
					isInGoneRow( element.parent as XmlElement ) );
			inTable.set( element, gone );
		}
		return gone;
	};
	const cache = new Map< XmlElement, boolean >();
	const isGone = ( element: XmlElement ): boolean => {
		let gone = cache.get( element );
		if ( gone === undefined ) {
			gone =
				isInGoneRow( element ) ||
				removes( element ) ||
				( element.parent !== undefined &&
					isGone( element.parent as XmlElement ) );
			cache.set( element, gone );
		}
		return gone;
	};
	/** Where text is left, in document order. */
	const left: number[] = [];
	const starts = new Map< string, XmlElement >();
	const ranges: Array< [ XmlElement, XmlElement ] > = [];
	const open: Field[] = [];
	const isLeft = ( item: XmlElement ) =>
		! isGone( item ) && ! plan.dropped.has( item );

	const fieldOf = new Map< XmlElement, Field >();
	/**
	 * Undecided changes around an element, as they will be written.
	 * @param element
	 */
	const changesAround = ( element: XmlElement ) => {
		const tags = new Set< string >();
		for ( let at = element.parent; at; at = at.parent as XmlElement ) {
			const change = at as XmlElement;
			if ( isChange( change.tag ) && ! decisions.has( change ) ) {
				const isBroken = brokenMoves.has( change );
				tags.add(
					{ 'w:moveFrom': 'w:del', 'w:moveTo': 'w:ins' }[
						isBroken ? change.tag : ''
					] ?? change.tag
				);
			}
		}
		return tags;
	};
	/**
	 * Whether a field whose two ends are still proposed would be read as
	 * proposing text that is settled, or never was a proposal.
	 * @param field
	 * @param endTags Elements around its end.
	 */
	const takesOver = ( field: Field, endTags: Set< string > ) => {
		const ends = changesAround( field.parts.end! );
		const common = [ ...changesAround( field.parts.begin! ) ].filter(
			( tag ) => ends.has( tag )
		);
		if ( ! common.length ) {
			return false;
		}
		const wasTaken = [ ...common ].some( ( tag ) => {
			let at = field.parts.begin!.parent as XmlElement | undefined;
			while ( at && at.tag !== tag ) {
				at = at.parent as XmlElement | undefined;
			}
			return at !== undefined && endTags.has( tag );
		} );
		return field.result.some( ( item ) => {
			if ( ! /^w:(t|delText)$/.test( item.tag ) || ! isLeft( item ) ) {
				return false;
			}
			let isSettled = false;
			for ( let at = item.parent; at; at = at.parent as XmlElement ) {
				isSettled ||= decisions.has( at as XmlElement );
			}
			const own = changesAround( item );
			return (
				( isSettled || ! wasTaken ) &&
				common.some( ( tag ) => ! own.has( tag ) )
			);
		} );
	};
	const close = ( field: Field ) => {
		const { begin, separate, end } = field.parts;
		const parts = [ begin!, separate, end! ].filter(
			( part ) => part !== undefined
		);
		parts.forEach( ( part ) => fieldOf.set( part, field ) );
		// A field inside goes as a whole as well.
		const drop = ( items: XmlElement[] ) => {
			for ( const item of items ) {
				if ( plan.dropped.has( item ) ) {
					continue;
				}
				plan.dropped.add( item );
				const inner = fieldOf.get( item );
				if ( inner ) {
					drop( inner.code );
					drop( Object.values( inner.parts ) );
				}
			}
		};
		// A change on both ends of a field is on all of it. Word does not mark
		// the result in between.
		const tags = new Set< string >();
		for ( let at = end!.parent; at; at = at.parent as XmlElement ) {
			tags.add( at.tag );
		}
		const wholes = new Set< string >();
		for ( let at = begin!.parent; at; at = at.parent as XmlElement ) {
			if ( removes( at as XmlElement ) && tags.has( at.tag ) ) {
				wholes.add( at.tag );
			}
		}
		const isWhole = wholes.size > 0;
		const isPending = ( item: XmlElement ) => {
			let at = item.parent as XmlElement | undefined;
			while ( at && at.tag !== 'w:p' && ! wholes.has( at.tag ) ) {
				at = at.parent as XmlElement | undefined;
			}
			return at !== undefined && at.tag !== 'w:p';
		};
		const gone = parts.filter( ( part ) => ! isLeft( part ) );
		if ( ! gone.length ) {
			if ( takesOver( field, tags ) ) {
				drop( parts );
				drop( field.code );
				plan.fieldsLost++;
			}
			return;
		}
		const name = field.code
			.filter( ( { tag } ) => /nstrText$/.test( tag ) )
			.map( textContent )
			.join( '' )
			.trim()
			.split( /\s/ )[ 0 ]
			.toUpperCase();
		const isHidden = name === 'SET' || name === 'ASK';
		const result = isWhole ? [] : field.result.filter( isLeft );
		const isShown =
			! isHidden &&
			result.some(
				( { tag, innerStart, innerEnd } ) =>
					! EMPTY_CONTENT.has( tag ) &&
					( ! /^w:(t|delText)$/.test( tag ) || innerEnd > innerStart )
			);
		if (
			isShown &&
			isLeft( begin! ) &&
			field.code.some( isLeft ) &&
			gone.length < parts.length
		) {
			// Its start and its text are left, so the field goes on.
			const colon = begin!.name.slice(
				0,
				begin!.name.indexOf( ':' ) + 1
			);
			const part = ( type: string ) =>
				`<${ colon }r><${ colon }fldChar ${ colon }fldCharType="${ type }"/></${ colon }r>`;
			const add = (
				map: Map< XmlNode, string >,
				{ parent }: XmlElement,
				xml: string
			) => map.set( parent!, ( map.get( parent! ) ?? '' ) + xml );
			if ( ! isLeft( separate! ) ) {
				add( plan.before, result[ 0 ], part( 'separate' ) );
			}
			if ( ! isLeft( end! ) ) {
				add( plan.after, result[ result.length - 1 ], part( 'end' ) );
			}
			return;
		}
		drop( parts );
		drop( field.code );
		if ( isWhole || isHidden ) {
			// Text with a change of its own is not decided with the field.
			drop(
				isHidden
					? field.result
					: field.result.filter( ( item ) => ! isPending( item ) )
			);
		} else if ( isShown && gone.length < parts.length ) {
			plan.fieldsLost++;
		}
	};

	for ( const element of descendants( root ) ) {
		const { tag } = element;
		if ( tag === 'w:r' ) {
			for ( const item of childElements( element ) ) {
				if ( item.tag === 'w:rPr' ) {
					continue;
				}
				const type =
					item.tag === 'w:fldChar'
						? attr( item, 'w:fldCharType' )
						: undefined;
				const own = open[ open.length - 1 ];
				if ( type === 'end' ) {
					open.pop();
				}
				for ( const field of open ) {
					if ( field !== own || type !== 'separate' ) {
						field[ field.parts.separate ? 'result' : 'code' ].push(
							item
						);
					}
				}
				if ( type === 'begin' ) {
					open.push( {
						parts: { begin: item },
						code: [],
						result: [],
					} );
				} else if ( type === 'separate' && own ) {
					own.parts.separate ??= item;
				} else if ( type === 'end' && own ) {
					own.parts.end = item;
					close( own );
				}
				if ( ! EMPTY_CONTENT.has( item.tag ) && ! isGone( item ) ) {
					left.push( item.start );
				}
			}
			continue;
		}
		const [ , name, side ] = /^w:(\w+)(Start|End)$/.exec( tag ) ?? [];
		if ( side ) {
			const key = `${ name } ${ attr( element, 'w:id' ) }`;
			const start = starts.get( key );
			if ( side === 'Start' ) {
				starts.set( key, element );
			} else if ( start ) {
				ranges.push( [ start, element ] );
				starts.delete( key );
			}
		}
	}

	for ( const [ start, end ] of ranges ) {
		const isStartGone = isInGoneRow( start );
		const isEndGone = isInGoneRow( end );
		if ( ! isStartGone && ! isEndGone ) {
			continue;
		}
		// A comment outlives the text it was attached to.
		if (
			isStartGone !== isEndGone &&
			start.tag.startsWith( 'w:comment' )
		) {
			continue;
		}
		let low = 0;
		let high = left.length;
		while ( low < high ) {
			const middle = Math.floor( ( low + high ) / 2 );
			if ( left[ middle ] < start.start ) {
				low = middle + 1;
			} else {
				high = middle;
			}
		}
		if ( low === left.length || left[ low ] > end.start ) {
			plan.dropped.add( start );
			plan.dropped.add( end );
		}
	}

	// Runs that have nothing left.
	for ( const item of [ ...plan.dropped ] ) {
		const run = item.parent;
		if (
			run?.tag === 'w:r' &&
			childElements( run ).every(
				( other ) => other.tag === 'w:rPr' || plan.dropped.has( other )
			)
		) {
			plan.dropped.add( run );
		}
	}
	return plan;
}

/**
 * The fields of a document that hide text in their code, and what is left of
 * fields without a start or an end.
 * @param root
 */
function badFields( root: XmlElement ) {
	const open: Array< {
		parts: XmlElement[];
		inCode: boolean;
		/** Text in its code. */
		texts: XmlElement[];
	} > = [];
	const visible: XmlElement[] = [];
	const hiding: typeof open = [];
	const broken: typeof open = [];
	for ( const item of descendants( root ) ) {
		if ( item.tag === 'w:fldChar' ) {
			const type = attr( item, 'w:fldCharType' );
			if ( type === 'begin' ) {
				open.push( { parts: [], inCode: true, texts: [] } );
			}
			const own = open[ open.length - 1 ];
			if ( ! own ) {
				broken.push( { parts: [ item ], inCode: false, texts: [] } );
			}
			own?.parts.push( item );
			if ( own && type === 'separate' ) {
				own.inCode = false;
			} else if ( own && type === 'end' ) {
				open.pop();
				if ( own.texts.length ) {
					hiding.push( own );
				}
			}
		} else if ( /^w:(del)?[iI]nstrText$/.test( item.tag ) ) {
			open[ open.length - 1 ]?.parts.push( item );
		} else if ( /^w:(t|delText)$/.test( item.tag ) ) {
			if ( ! open.some( ( { inCode } ) => inCode ) ) {
				visible.push( item );
			}
			for ( const field of open ) {
				if ( field.inCode ) {
					field.texts.push( item );
				}
			}
		}
	}
	broken.push( ...open );
	return { hiding, broken, visible };
}

/**
 * Text a field with a change on both of its ends proposes along, though it has
 * no such change: Word leaves it out on the result.
 * @param root
 */
function textsTaken( root: XmlElement ) {
	const changesOf = ( item: XmlElement ) => {
		const tags = new Set< string >();
		for ( let at = item.parent; at; at = at.parent as XmlElement ) {
			if ( isChange( ( at as XmlElement ).tag ) ) {
				tags.add( ( at as XmlElement ).tag );
			}
		}
		return tags;
	};
	const open: Array< { parts: XmlElement[]; texts: XmlElement[] } > = [];
	const taken: typeof open = [];
	for ( const item of descendants( root ) ) {
		const own = open[ open.length - 1 ];
		if ( item.tag === 'w:fldChar' ) {
			const type = attr( item, 'w:fldCharType' );
			if ( type === 'begin' ) {
				open.push( { parts: [ item ], texts: [] } );
				continue;
			}
			own?.parts.push( item );
			if ( own && type === 'end' ) {
				open.pop();
				const last = changesOf( item );
				const both = [ ...changesOf( own.parts[ 0 ] ) ].filter(
					( tag ) => last.has( tag )
				);
				const texts = own.texts.filter( ( text ) => {
					const tags = changesOf( text );
					return both.some( ( tag ) => ! tags.has( tag ) );
				} );
				if ( texts.length ) {
					taken.push( { parts: own.parts, texts } );
				}
			}
		} else if ( /^w:(del)?[iI]nstrText$/.test( item.tag ) ) {
			own?.parts.push( item );
		} else if ( /^w:(t|delText)$/.test( item.tag ) ) {
			open.forEach( ( { texts } ) => texts.push( item ) );
		}
	}
	return taken;
}

/**
 * Removes what is left of fields that lost their other parts to a decision.
 * @param source
 * @param original
 * @param onLost
 */
export function dropBrokenFields(
	source: string,
	original: XmlElement,
	onLost: ( count: number ) => void
): string {
	if ( ! source.includes( 'fldChar' ) ) {
		return source;
	}
	const { broken } = badFields( rootOf( source ) );
	if ( ! broken.length || badFields( original ).broken.length ) {
		return source;
	}
	onLost( broken.length );
	return applySplices(
		source,
		[ ...new Set( broken.flatMap( ( { parts } ) => parts ) ) ].map(
			( { start, end } ) => ( { start, end, text: '' } )
		)
	);
}

/**
 * Takes out the fields that lost a part, or whose code would hide text the
 * original showed, because a paragraph was moved or removed.
 *
 * @param source   The new document.
 * @param original The document it was made from.
 * @param isShown  Whether a text is in the post.
 * @param onLost   Called with the number of fields.
 */
export function repairFields(
	source: string,
	original: string,
	isShown: ( text: string ) => boolean,
	onLost: ( count: number ) => void
): string {
	if ( source === original || ! original.includes( 'fldChar' ) ) {
		return source;
	}
	const now = badFields( rootOf( source ) );
	const before = badFields( rootOf( original ) );
	const hidden = before.hiding.flatMap( ( { texts } ) =>
		texts.map( textContent )
	);
	const allHidden = hidden.join( '\n' );
	const bad = now.hiding.filter( ( { texts } ) =>
		texts.some( ( text ) => ! allHidden.includes( textContent( text ) ) )
	);
	if ( ! before.broken.length ) {
		bad.push( ...now.broken );
	}
	// Text next to a proposed field that is inside of it now would come and go
	// with the field.
	const wasTaken = new Set(
		textsTaken( rootOf( original ) ).flatMap( ( { texts } ) =>
			texts.map( textContent )
		)
	);
	for ( const { parts, texts } of textsTaken( rootOf( source ) ) ) {
		if (
			! texts.every( ( text ) => wasTaken.has( textContent( text ) ) ) &&
			! bad.some( ( { parts: other } ) => other.includes( parts[ 0 ] ) )
		) {
			bad.push( { parts, inCode: false, texts: [] } );
		}
	}
	// What the original hid stays out of sight.
	const seen = new Set( before.visible.map( textContent ) );
	const unseen = new Set(
		hidden.filter( ( text ) => ! seen.has( text ) && ! isShown( text ) )
	);
	const gone = new Set(
		[ ...now.visible, ...bad.flatMap( ( { texts } ) => texts ) ].filter(
			( text ) => unseen.has( textContent( text ) )
		)
	);
	bad.forEach( ( { parts } ) =>
		parts.forEach( ( part ) => gone.add( part ) )
	);
	if ( bad.length ) {
		onLost( bad.length );
	}
	// Nothing is left of a run or a change that had only parts of a field.
	for ( const item of gone ) {
		const around = item.parent as XmlElement | undefined;
		if (
			around &&
			( around.tag === 'w:r' || isChange( around.tag ) ) &&
			childElements( around ).every(
				( other ) => other.tag === 'w:rPr' || gone.has( other )
			)
		) {
			childElements( around ).forEach( ( other ) =>
				gone.delete( other )
			);
			gone.add( around );
		}
	}
	return applySplices(
		source,
		[ ...gone ].map( ( { start, end } ) => ( { start, end, text: '' } ) )
	);
}

/** Fields whose text only changes when somebody asks for all of it anew. */
const LISTING =
	/^(?:TOC|TOA|INDEX|BIBLIOGRAPHY|CITATION|ADDIN|DATABASE|INCLUDETEXT)$/i;
/** Fields that keep the text they have. */
const LASTING =
	/^(?:HYPERLINK|FORM\w*|EQ|SYMBOL|MACROBUTTON|GOTOBUTTON|XE|TC)$/i;

interface Result {
	name: string;
	code: string;
	text: string;
	/** What makes it a field. */
	parts: XmlElement[];
	simple?: XmlElement;
	isResult: boolean;
}

/**
 * All complete fields and the text they show.
 * @param root
 */
function resultsOf( root: XmlElement ): Result[] {
	const open: Result[] = [];
	const done: Result[] = [];
	const add = ( text: string ) =>
		open.forEach( ( field ) => {
			field.text += field.isResult ? text : '';
		} );
	const finish = ( field: Result ) => {
		field.code = field.code.trim().replace( /\s+/g, ' ' );
		field.name = field.code.split( ' ' )[ 0 ];
		field.text = field.text.replace( /\s+/g, '' );
		done.push( field );
	};
	const visit = ( parent: XmlElement ) => {
		for ( const item of childElements( parent ) ) {
			const own = open[ open.length - 1 ];
			if ( item.tag === 'w:fldSimple' ) {
				const field: Result = {
					name: '',
					code: attr( item, 'w:instr' ) ?? '',
					text: '',
					parts: [],
					simple: item,
					isResult: true,
				};
				open.push( field );
				visit( item );
				if ( open[ open.length - 1 ] === field ) {
					open.pop();
					finish( field );
				}
			} else if ( item.tag === 'w:fldChar' ) {
				const type = attr( item, 'w:fldCharType' );
				if ( type === 'begin' ) {
					open.push( {
						name: '',
						code: '',
						text: '',
						parts: [ item ],
						isResult: false,
					} );
				} else if ( own ) {
					own.parts.push( item );
					own.isResult = true;
					if ( type === 'end' ) {
						open.pop();
						finish( own );
					}
				}
			} else if ( /^w:(?:i|delI)nstrText$/.test( item.tag ) ) {
				if ( own ) {
					own.parts.push( item );
					own.code += textContent( item );
				}
			} else if ( /^w:(?:t|delText)$/.test( item.tag ) ) {
				add( textContent( item ) );
			} else if ( item.tag !== 'mc:Fallback' ) {
				visit( item );
			}
		}
	};
	visit( root );
	return done;
}

/**
 * Word writes the text of most fields again by itself. Where somebody changed
 * that text, it becomes ordinary text, or the change would not last.
 * @param source   The new document.
 * @param original The document it was made from.
 * @param onText   Called with the number of fields that are text now.
 * @param onListed Called with the number of lists, such as a table of contents,
 *                 that stay fields.
 */
export function freeEditedFields(
	source: string,
	original: string,
	onText: ( count: number ) => void,
	onListed: ( count: number ) => void
): string {
	if ( source === original || ! /fldChar|fldSimple/.test( source ) ) {
		return source;
	}
	const keyOf = ( { code, text }: Result ) => `${ code }\n${ text }`;
	const was = resultsOf( rootOf( original ) );
	const known = new Set( was.map( keyOf ) );
	const codes = new Set( was.map( ( { code } ) => code ) );
	const edited = resultsOf( rootOf( source ) ).filter(
		( field ) =>
			field.text &&
			codes.has( field.code ) &&
			! known.has( keyOf( field ) ) &&
			! LASTING.test( field.name )
	);
	const listed = edited.filter( ( { name } ) => LISTING.test( name ) );
	const freed = edited.filter( ( field ) => ! listed.includes( field ) );
	if ( listed.length ) {
		onListed( listed.length );
	}
	if ( ! freed.length ) {
		return source;
	}
	onText( freed.length );
	const cut = ( start: number, end: number ) => ( { start, end, text: '' } );
	return applySplices(
		source,
		freed.flatMap( ( { parts, simple } ) =>
			simple
				? [
						cut( simple.start, simple.innerStart ),
						cut( simple.innerEnd, simple.end ),
					]
				: parts.map( ( { start, end } ) => cut( start, end ) )
		)
	);
}

const FRAGMENT = /<!--docx-field-->([^]*?)<!--\/docx-field-->/g;

/**
 * Parts of a field without a paragraph, for `placeFragments()`.
 * @param runs
 */
export const asFragment = ( runs: string ) =>
	`<!--docx-field-->${ runs }<!--/docx-field-->`;

/**
 * Puts what is left of fields in removed paragraphs into the next paragraph, or
 * the last one: a paragraph of their own would be a blank one.
 * @param source
 */
export function placeFragments( source: string ): string {
	const fragments = [ ...source.matchAll( FRAGMENT ) ];
	if ( ! fragments.length ) {
		return source;
	}
	const paragraphs = [ ...descendants( rootOf( source ), 'w:p' ) ];
	const splices: Splice[] = [];
	const moved = new Map< XmlElement, string >();
	let alone = '';
	let next = 0;
	for ( const { 0: whole, 1: runs, index } of fragments ) {
		while ( next < paragraphs.length && paragraphs[ next ].start < index ) {
			next++;
		}
		const following = paragraphs[ next ];
		const paragraph = following ?? paragraphs[ next - 1 ];
		if ( ! paragraph ) {
			// One paragraph for all of them.
			alone += runs;
			splices.push( {
				start: index,
				end: index + whole.length,
				text:
					index === fragments[ fragments.length - 1 ].index
						? alone.replace( /^<([\w.-]+:)?[^]*$/, '<$1p>$&</$1p>' )
						: '',
			} );
			continue;
		}
		splices.push( { start: index, end: index + whole.length, text: '' } );
		moved.set( paragraph, ( moved.get( paragraph ) ?? '' ) + runs );
	}
	for ( const [ paragraph, runs ] of moved ) {
		if ( paragraph.innerEnd === paragraph.end ) {
			splices.push( {
				start: paragraph.start,
				end: paragraph.end,
				text: `${ source
					.slice( paragraph.start, paragraph.end )
					.replace(
						/\s*\/>$/,
						'>'
					) }${ runs }</${ paragraph.name }>`,
			} );
			continue;
		}
		const isLast =
			paragraph.start < fragments[ fragments.length - 1 ].index;
		const at = isLast
			? paragraph.innerEnd
			: ( child( paragraph, 'w:pPr' )?.end ?? paragraph.innerStart );
		splices.push( { start: at, end: at, text: runs } );
	}
	return applySplices( source, splices );
}
