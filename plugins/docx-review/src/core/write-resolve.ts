/**
 * Applies decided tracked changes straight in the original XML, the way Word
 * does on "Accept" and "Reject". Everything a decision does not touch is
 * copied from the source verbatim.
 */
import { attr, child, childElements, descendants } from './xml.ts';
import type { XmlElement, XmlNode } from './xml.ts';
import { planPairs } from './write-pairs.ts';
import type { PairPlan } from './write-pairs.ts';
import { addTo } from './write-lists.ts';

export type Decision = 'accepted' | 'rejected';

const INSERTIONS = new Set( [ 'w:ins', 'w:moveTo' ] );
const DELETIONS = new Set( [ 'w:del', 'w:moveFrom' ] );
const MOVE_START = new Set( [ 'w:moveFromRangeStart', 'w:moveToRangeStart' ] );
const MOVE_END = new Set( [ 'w:moveFromRangeEnd', 'w:moveToRangeEnd' ] );

/** Zero-width marks that must survive when the text around them goes. */
const ANCHORS = new Set( [
	'w:bookmarkStart',
	'w:bookmarkEnd',
	'w:commentRangeStart',
	'w:commentRangeEnd',
	'w:permStart',
	'w:permEnd',
	'w:customXmlInsRangeStart',
	'w:customXmlInsRangeEnd',
	'w:customXmlDelRangeStart',
	'w:customXmlDelRangeEnd',
	'w:customXmlMoveFromRangeStart',
	'w:customXmlMoveFromRangeEnd',
	'w:customXmlMoveToRangeStart',
	'w:customXmlMoveToRangeEnd',
	...MOVE_START,
	...MOVE_END,
] );

/** Block wrappers a joined paragraph may start or end in. */
const WRAPPERS = new Set( [ 'w:sdt', 'w:sdtContent', 'w:customXml' ] );

/** `w:xPrChange` → the properties of the current element to keep on reject. */
const PROPERTY_CHANGES: Record< string, string[] > = {
	'w:rPrChange': [ 'w:ins', 'w:del', 'w:moveFrom', 'w:moveTo' ],
	'w:pPrChange': [ 'w:rPr', 'w:sectPr' ],
	'w:tblPrChange': [],
	'w:tblPrExChange': [],
	'w:trPrChange': [ 'w:ins', 'w:del' ],
	'w:tcPrChange': [ 'w:cellIns', 'w:cellDel', 'w:cellMerge' ],
	'w:sectPrChange': [ 'w:headerReference', 'w:footerReference' ],
	'w:tblGridChange': [],
};

const BLOCK_PARENTS = new Set( [
	'w:body',
	'w:tc',
	'w:sdtContent',
	'w:footnote',
	'w:endnote',
	'w:comment',
	'w:customXml',
	'w:txbxContent',
	'w:hdr',
	'w:ftr',
] );

/** Content of paragraphs whose mark went, waiting for the next paragraph. */
interface Joiner {
	pending?: {
		sources: XmlElement[];
		content: string;
		/** Its range marks alone, for when nothing else is left. */
		marks: string;
		text: boolean;
		/** Position in `Context.kept` when it started. */
		at: number;
	};
}

interface Context {
	/** Rows whose content was moved away. */
	goneRows: Set< XmlElement >;
	decisions: Map< XmlElement, Decision >;
	/** Elements to walk into: they hold a decided change. */
	touched: Set< XmlNode >;
	/** Move ranges that no longer pair up. */
	brokenMoves: Set< XmlNode >;
	/** What becomes of ranges and fields that lose a part. */
	pairs: PairPlan;
	kept: XmlElement[][];
	/** What a decision took out of the document, with all in it. */
	removed: XmlElement[];
}

/**
 * What becomes of text that is copied: nothing, ordinary text again (true,
 * in a rejected deletion), or deleted text (a move that became a deletion).
 */
type Text = boolean | 'deleted';

const NO_PLAN: PairPlan = {
	dropped: new Set(),
	before: new Map(),
	after: new Map(),
	fieldsLost: 0,
};

const isMove = ( node: XmlNode ): node is XmlElement =>
	node.type === 'element' &&
	( node.tag === 'w:moveFrom' || node.tag === 'w:moveTo' );

/** Elements a caller can find again in the result. */
const TRACED = new Set( [ 'w:p', 'w:tbl', 'w:tr' ] );

/**
 * Resolves the decided changes below one root element.
 *
 * @param root      Root element of a part.
 * @param decisions What was decided for each change element of the part.
 * @return The new XML from the root's start to its end, and for each paragraph,
 *         table and row in it, in document order, the elements it was made of,
 *         the number of fields that became ordinary text, and of moves that
 *         became an insertion or deletion, and the elements that went.
 * @param goneRows  Rows that go, because all in them was moved away.
 */
export function resolveChanges(
	root: XmlElement,
	decisions: Map< XmlElement, Decision >,
	goneRows: Set< XmlElement > = new Set()
): {
	xml: string;
	kept: XmlElement[][];
	fieldsLost: number;
	movesSplit: number;
	removed: XmlElement[];
} {
	const context: Context = {
		decisions,
		goneRows,
		touched: new Set(),
		brokenMoves: new Set(),
		pairs: NO_PLAN,
		kept: [],
		removed: [ ...decisions ]
			.filter( ( [ { tag }, decision ] ) =>
				decision === 'accepted'
					? DELETIONS.has( tag )
					: INSERTIONS.has( tag )
			)
			.map( ( [ element ] ) => element ),
	};
	const touch = ( node: XmlNode ) => {
		for (
			let at: XmlNode | undefined = node;
			at && ! context.touched.has( at );
			at = at.parent
		) {
			context.touched.add( at );
		}
	};
	for ( const element of [ ...decisions.keys(), ...goneRows ] ) {
		touch( element );
	}
	findBrokenMoves( root, context );
	context.pairs = planPairs( root, decisions, goneRows, context.brokenMoves );
	const { dropped, before, after, fieldsLost } = context.pairs;
	for ( const element of [
		...context.brokenMoves,
		...dropped,
		...before.keys(),
		...after.keys(),
	] ) {
		touch( element );
	}
	const xml = write( root, context, false );
	const open = [ ...context.brokenMoves ].filter(
		( element ): element is XmlElement =>
			isMove( element ) && ! decisions.has( element )
	);
	// The mark of a paragraph moves with its text.
	const movesSplit =
		open.filter( ( { parent } ) => parent?.tag !== 'w:rPr' ).length ||
		open.length;
	const { kept, removed } = context;
	return { xml, kept, fieldsLost, movesSplit, removed };
}

/**
 * Copies a node as it is.
 * @param node
 * @param context
 */
function copy( node: XmlNode, context: Context ): string {
	if ( node.type === 'element' ) {
		if ( TRACED.has( node.tag ) ) {
			context.kept.push( [ node ] );
		}
		for ( const element of descendants( node ) ) {
			if ( TRACED.has( element.tag ) ) {
				context.kept.push( [ element ] );
			}
		}
	}
	return slice( node );
}

/**
 * A move with one half decided leaves an ordinary insertion or deletion.
 * @param root
 * @param context
 */
function findBrokenMoves( root: XmlElement, context: Context ) {
	const names = new Map< string, XmlElement[] >();
	const nameOfId = new Map< string, string >();
	const open = { from: new Set< string >(), to: new Set< string >() };
	const decided = new Set< string >();
	for ( const element of descendants( root ) ) {
		const { tag } = element;
		const side = tag.startsWith( 'w:moveFrom' ) ? 'from' : 'to';
		const add = ( name: string ) => {
			addTo( names, name, element );
		};
		if ( MOVE_START.has( tag ) ) {
			const name = attr( element, 'w:name' ) ?? '';
			nameOfId.set( `${ side } ${ attr( element, 'w:id' ) }`, name );
			open[ side ].add( name );
			add( name );
		} else if ( MOVE_END.has( tag ) ) {
			const name = nameOfId.get(
				`${ side } ${ attr( element, 'w:id' ) }`
			);
			if ( name !== undefined ) {
				open[ side ].delete( name );
				add( name );
			}
		} else if ( tag === 'w:moveFrom' || tag === 'w:moveTo' ) {
			for ( const name of open[ side ] ) {
				add( name );
				if ( context.decisions.has( element ) ) {
					decided.add( name );
				}
			}
		}
	}
	for ( const name of decided ) {
		for ( const element of names.get( name ) ?? [] ) {
			context.brokenMoves.add( element );
			const mark = childElements(
				child( child( element.parent, 'w:pPr' ), 'w:rPr' )
			).find( ( { tag } ) => tag === element.tag );
			if ( mark ) {
				context.brokenMoves.add( mark );
			}
		}
	}
}

const slice = ( node: XmlNode ) => node.src.slice( node.start, node.end );

/**
 * Name with the prefix the file uses.
 * @param element
 * @param local
 */
const named = ( element: XmlElement, local: string ) => {
	const colon = element.name.indexOf( ':' );
	return element.name.slice( 0, colon + 1 ) + local;
};

function wrap( element: XmlElement, content: string, name = element.name ) {
	const tag = element.src.slice( element.start, element.innerStart );
	const open =
		'<' +
		name +
		tag
			.slice( 1 + element.name.length )
			.replace( /\s*\/?>$/, content ? '>' : '/>' );
	return content ? `${ open }${ content }</${ name }>` : open;
}

/**
 * @param node     Node to write.
 * @param context  Decisions.
 * @param restored Inside a rejected deletion: its text is ordinary text again.
 */
function write( node: XmlNode, context: Context, restored: Text ): string {
	if (
		node.type !== 'element' ||
		( ! restored && ! context.touched.has( node ) )
	) {
		return copy( node, context );
	}
	const { dropped, before, after } = context.pairs;
	if ( dropped.has( node ) ) {
		return '';
	}
	if ( before.has( node ) || after.has( node ) ) {
		return (
			( before.get( node ) ?? '' ) +
			writeElement( node, context, restored ) +
			( after.get( node ) ?? '' )
		);
	}
	return writeElement( node, context, restored );
}

function writeElement(
	node: XmlElement,
	context: Context,
	restored: Text
): string {
	if ( TRACED.has( node.tag ) ) {
		context.kept.push( [ node ] );
	}
	const { tag } = node;
	const decision = context.decisions.get( node );
	const inner = ( keep = restored ) =>
		node.children
			.map( ( item ) => write( item, context, keep ) )
			.join( '' );

	if ( context.brokenMoves.has( node ) && ! decision ) {
		if ( MOVE_START.has( tag ) || MOVE_END.has( tag ) ) {
			return '';
		}
		return tag === 'w:moveFrom'
			? wrap( node, inner( 'deleted' ), named( node, 'del' ) )
			: wrap( node, inner(), named( node, 'ins' ) );
	}
	if ( INSERTIONS.has( tag ) || DELETIONS.has( tag ) ) {
		if ( ! decision ) {
			return wrap( node, inner( restored && ! DELETIONS.has( tag ) ) );
		}
		const parent = node.parent?.tag;
		if (
			parent === 'w:numPr' ||
			parent === 'w:rPr' ||
			parent === 'w:trPr'
		) {
			return '';
		}
		if ( INSERTIONS.has( tag ) && decision === 'accepted' ) {
			return inner();
		}
		if ( DELETIONS.has( tag ) && decision === 'rejected' ) {
			return inner( restored === 'deleted' ? 'deleted' : true );
		}
		return anchorsOnly( node, context );
	}
	if ( tag in PROPERTY_CHANGES || tag === 'w:numberingChange' ) {
		return decision ? '' : slice( node );
	}
	if ( tag === 'w:cellIns' || tag === 'w:cellDel' || tag === 'w:cellMerge' ) {
		return decision ? '' : slice( node );
	}
	if ( restored === 'deleted' && tag === 'w:t' ) {
		return wrap( node, inner(), named( node, 'delText' ) );
	}
	if ( restored === 'deleted' && tag === 'w:instrText' ) {
		return wrap( node, inner(), named( node, 'delInstrText' ) );
	}
	if ( restored === true && tag === 'w:delText' ) {
		return wrap( node, inner(), named( node, 't' ) );
	}
	if ( restored === true && tag === 'w:delInstrText' ) {
		return wrap( node, inner(), named( node, 'instrText' ) );
	}
	if (
		node.children.some( ( item ) => isRejectedProperty( item, context ) )
	) {
		return writeOldProperties( node, context );
	}
	if (
		tag === 'w:numPr' &&
		childElements( node, 'w:ins' ).some(
			( item ) => context.decisions.get( item ) === 'rejected'
		)
	) {
		return '';
	}
	if ( BLOCK_PARENTS.has( tag ) || holdsParagraphs( node ) ) {
		return wrapBlocks( node, writeBlocks( node, context, restored ) );
	}
	if ( tag === 'w:tcPr' ) {
		return wrapBlocks( node, writeCellProperties( node, context ) );
	}
	const content = inner();
	// Properties a decision emptied; Word writes none of these empty.
	if (
		! content &&
		node.children.length &&
		( tag === 'w:rPr' || tag === 'w:trPr' || tag === 'w:pPr' )
	) {
		return '';
	}
	return wrapBlocks( node, content );
}

function holdsParagraphs( node: XmlElement ) {
	return node.children.some(
		( item ) => item.type === 'element' && item.tag === 'w:p'
	);
}

/**
 * Like `wrap()`, but keeps the tags as the file has them.
 * @param node
 * @param content
 */
function wrapBlocks( node: XmlElement, content: string ) {
	return node.innerEnd === node.end
		? slice( node )
		: node.src.slice( node.start, node.innerStart ) +
				content +
				node.src.slice( node.innerEnd, node.end );
}

function isRejectedProperty( item: XmlNode, context: Context ) {
	return (
		item.type === 'element' &&
		item.tag in PROPERTY_CHANGES &&
		context.decisions.get( item ) === 'rejected'
	);
}

function writeOldProperties( node: XmlElement, context: Context ): string {
	const change = node.children.find( ( item ) =>
		isRejectedProperty( item, context )
	) as XmlElement;
	const keep = PROPERTY_CHANGES[ change.tag ];
	const old = childElements( change )[ 0 ];
	const kept = childElements( node ).filter( ( item ) =>
		keep.includes( item.tag )
	);
	const before = old
		? childElements( old ).filter( ( item ) => ! keep.includes( item.tag ) )
		: [];
	const oldPart = before.map( slice ).join( '' );
	const keptPart = kept
		.map( ( item ) => write( item, context, false ) )
		.join( '' );
	// Revision marks and header references come first, the rest comes last.
	const first =
		change.tag === 'w:rPrChange' || change.tag === 'w:sectPrChange';
	const content = first ? keptPart + oldPart : oldPart + keptPart;
	if ( ! content && node.tag !== 'w:sectPr' && node.tag !== 'w:tblPr' ) {
		return '';
	}
	return wrap( node, content );
}

function writeCellProperties( node: XmlElement, context: Context ): string {
	const merge = childElements( node, 'w:cellMerge' )[ 0 ];
	const decision = merge && context.decisions.get( merge );
	if ( ! decision ) {
		return node.children
			.map( ( item ) => write( item, context, false ) )
			.join( '' );
	}
	const value = attr(
		merge,
		decision === 'accepted' ? 'w:vMerge' : 'w:vMergeOrig'
	);
	const vMerge = value
		? `<${ named( merge, 'vMerge' ) } ${ named( merge, 'val' ) }="${
				value === 'rest' ? 'restart' : 'continue'
			}"/>`
		: '';
	const before = [ 'w:cnfStyle', 'w:tcW', 'w:gridSpan', 'w:hMerge' ];
	let done = false;
	let out = '';
	for ( const item of node.children ) {
		if ( item.type === 'element' ) {
			if ( item.tag === 'w:vMerge' ) {
				continue;
			}
			if ( ! done && ! before.includes( item.tag ) ) {
				out += vMerge;
				done = true;
			}
		}
		out += write( item, context, false );
	}
	return done ? out : out + vMerge;
}

const isKept = ( mark: XmlElement, { brokenMoves, pairs }: Context ) =>
	! brokenMoves.has( mark ) && ! pairs.dropped.has( mark );

/**
 * What is left of removed content: range marks, so that none is unpaired.
 * @param node
 * @param context
 */
function anchorsOnly( node: XmlElement, context: Context ): string {
	let out = '';
	for ( const item of childElements( node ) ) {
		if ( ANCHORS.has( item.tag ) ) {
			if ( isKept( item, context ) ) {
				out += slice( item );
			}
		} else if ( item.tag === 'w:r' ) {
			// A comment outlives the text it was attached to.
			if ( child( item, 'w:commentReference' ) ) {
				out +=
					item.src.slice( item.start, item.innerStart ) +
					childElements( item )
						.filter(
							( { tag } ) =>
								tag === 'w:rPr' || tag === 'w:commentReference'
						)
						.map( slice )
						.join( '' ) +
					item.src.slice( item.innerEnd, item.end );
			}
		} else {
			out += anchorsOnly( item, context );
		}
	}
	return out;
}

function decisionOn(
	properties: XmlElement | undefined,
	tags: Set< string >,
	context: Context
) {
	return childElements( properties )
		.filter( ( item ) => tags.has( item.tag ) )
		.map( ( item ) => context.decisions.get( item ) );
}

/**
 * Whether a decision removes what these properties belong to.
 * @param properties
 * @param context
 */
function isRemoved( properties: XmlElement | undefined, context: Context ) {
	return (
		decisionOn( properties, INSERTIONS, context ).includes( 'rejected' ) ||
		decisionOn( properties, DELETIONS, context ).includes( 'accepted' )
	);
}

const isParagraph = ( node: XmlNode ): node is XmlElement & { tag: 'w:p' } =>
	node.type === 'element' && node.tag === 'w:p';

/**
 * Writes the blocks of a body, cell, note or content control: joins paragraphs
 * whose mark goes, drops rows, cells and tables that go.
 * @param parent
 * @param context
 * @param restored
 * @param outer
 */
function writeBlocks(
	parent: XmlElement,
	context: Context,
	restored: Text,
	outer?: Joiner
): string {
	const out: string[] = [];
	const joiner: Joiner = outer ?? {};
	let needsParagraph = parent.tag === 'w:tc';
	/** What there is since the last table, and what there was in the file. */
	let sinceTable: { isEmpty: boolean; wasEmpty: boolean } | undefined;
	const push = ( text: string ) => {
		out.push( text );
		if ( sinceTable && /[:<](?:p|tbl|sdt|customXml)[ />]/.test( text ) ) {
			sinceTable.isEmpty = false;
		}
	};

	const flush = () => {
		const { pending } = joiner;
		if (
			pending?.text ||
			pending?.content.includes( 'commentReference' )
		) {
			// Nothing to join with: the paragraph stays.
			const [ first ] = pending.sources;
			push( paragraph( first, pending.content, context ) );
			context.kept.splice( pending.at, 0, pending.sources );
			needsParagraph = false;
		} else if ( pending ) {
			out.push( pending.marks );
			context.kept.length = pending.at;
		}
		joiner.pending = undefined;
	};

	for ( const item of parent.children ) {
		const { pending } = joiner;
		if (
			sinceTable &&
			item.type === 'element' &&
			item.tag !== 'w:tbl' &&
			item.tag !== 'w:proofErr' &&
			! ANCHORS.has( item.tag )
		) {
			sinceTable.wasEmpty = false;
		}
		if ( isParagraph( item ) ) {
			const mark = child( child( item, 'w:pPr' ), 'w:rPr' );
			const removed = isRemoved( mark, context );
			if ( removed ) {
				context.removed.push( mark! );
			}
			if ( ! pending && ! removed ) {
				push( write( item, context, restored ) );
				needsParagraph = false;
				continue;
			}
			const at = pending?.at ?? context.kept.length;
			const content = item.children
				.filter(
					( node ) => node.type !== 'element' || node.tag !== 'w:pPr'
				)
				.map( ( node ) => write( node, context, restored ) )
				.join( '' );
			const sources = [ ...( pending?.sources ?? [] ), item ];
			const joined = ( pending?.content ?? '' ) + content;
			joiner.pending = {
				sources,
				at,
				content: joined,
				marks: ( pending?.marks ?? '' ) + rangeMarks( item, context ),
				text: pending?.text || hasContent( item, context ),
			};
			if ( ! removed ) {
				push( paragraph( item, joined, context ) );
				context.kept.splice( at, 0, sources );
				joiner.pending = undefined;
				needsParagraph = false;
			}
			continue;
		}
		if ( item.type !== 'element' ) {
			out.push( slice( item ) );
			continue;
		}
		if ( pending && ANCHORS.has( item.tag ) ) {
			const mark = write( item, context, restored );
			pending.content += mark;
			pending.marks += mark;
			continue;
		}
		if (
			WRAPPERS.has( item.tag ) &&
			( pending || context.touched.has( item ) )
		) {
			const content = writeBlocks( item, context, restored, joiner );
			push( wrapBlocks( item, content ) );
			if ( /[:<]p[ />]/.test( content ) ) {
				needsParagraph = false;
			}
			continue;
		}
		if (
			! ANCHORS.has( item.tag ) &&
			! /^w:sdt(End)?Pr$/.test( item.tag )
		) {
			flush();
		}
		if ( item.tag === 'w:tbl' ) {
			const at = context.kept.length;
			const table = writeTable( item, context );
			const isLeft = /^<(?:[\w.-]+:)?tbl[\s>]/.test( table );
			if ( isLeft && sinceTable?.isEmpty && ! sinceTable.wasEmpty ) {
				// Word makes one table of two that touch.
				out.push( `<${ named( item, 'p' ) }/>` );
				context.kept.splice( at, 0, [] );
			}
			out.push( table );
			if ( isLeft ) {
				sinceTable = { isEmpty: true, wasEmpty: true };
				needsParagraph = true;
			}
		} else {
			push( write( item, context, restored ) );
			if ( item.tag === 'w:sdt' && /[:<]p[ />]/.test( slice( item ) ) ) {
				needsParagraph = false;
			}
		}
	}
	if ( outer ) {
		return out.join( '' );
	}
	const last = joiner.pending;
	flush();
	if ( needsParagraph && parent.tag === 'w:tc' ) {
		const p =
			last?.sources[ 0 ] ??
			( childElements( parent ).filter( isParagraph ).pop() as
				XmlElement | undefined );
		out.push( p ? paragraph( p, '', context ) : '<w:p/>' );
		context.kept.push( p ? [ p ] : [] );
	}
	return out.join( '' );
}

/**
 * Whether a paragraph has anything left once its changes are resolved.
 * @param node
 * @param context
 */
function hasContent( node: XmlElement, context: Context ): boolean {
	return childElements( node ).some( ( item ) => {
		const { tag } = item;
		const decision = context.decisions.get( item );
		if (
			( INSERTIONS.has( tag ) && decision === 'rejected' ) ||
			( DELETIONS.has( tag ) && decision === 'accepted' ) ||
			context.pairs.dropped.has( item ) ||
			tag === 'w:pPr' ||
			tag === 'w:rPr' ||
			tag === 'w:proofErr' ||
			tag === 'w:lastRenderedPageBreak' ||
			ANCHORS.has( tag )
		) {
			return false;
		}
		if (
			tag === 'w:r' ||
			tag === 'w:hyperlink' ||
			tag === 'w:smartTag' ||
			tag === 'w:ins' ||
			tag === 'w:del' ||
			tag === 'w:moveFrom' ||
			tag === 'w:moveTo'
		) {
			return hasContent( item, context );
		}
		return tag !== 'w:t' && tag !== 'w:delText'
			? true
			: item.innerEnd > item.innerStart;
	} );
}

/**
 * The marks in a paragraph that may also stand between blocks.
 * @param element
 * @param context
 */
function rangeMarks( element: XmlElement, context: Context ): string {
	let out = '';
	for ( const item of descendants( element ) ) {
		if ( ANCHORS.has( item.tag ) && isKept( item, context ) ) {
			out += slice( item );
		}
	}
	return out;
}

/**
 * The paragraph with other content.
 * @param element
 * @param content
 * @param context
 */
function paragraph(
	element: XmlElement,
	content: string,
	context: Context
): string {
	const properties = child( element, 'w:pPr' );
	return wrap(
		element,
		( properties ? write( properties, context, false ) : '' ) + content
	);
}

function writeTable( table: XmlElement, context: Context ): string {
	if ( ! context.touched.has( table ) ) {
		return copy( table, context );
	}
	const at = context.kept.length;
	context.kept.push( [ table ] );
	let rows = 0;
	const writeRow = ( row: XmlElement ): string => {
		if (
			context.goneRows.has( row ) ||
			isRemoved( child( row, 'w:trPr' ), context )
		) {
			context.removed.push( row );
			return rangeMarks( row, context );
		}
		if ( ! context.touched.has( row ) ) {
			rows++;
			return copy( row, context );
		}
		const rowAt = context.kept.length;
		context.kept.push( [ row ] );
		let cells = 0;
		const writeCells = ( parent: XmlElement ): string =>
			parent.children
				.map( ( item ) => {
					if ( item.type !== 'element' ) {
						return slice( item );
					}
					if ( item.tag === 'w:tc' ) {
						const properties = child( item, 'w:tcPr' );
						const gone =
							context.decisions.get(
								child( properties, 'w:cellIns' ) as XmlElement
							) === 'rejected' ||
							context.decisions.get(
								child( properties, 'w:cellDel' ) as XmlElement
							) === 'accepted';
						cells += gone ? 0 : 1;
						if ( gone ) {
							context.removed.push( item );
						}
						return gone
							? rangeMarks( item, context )
							: write( item, context, false );
					}
					if ( item.tag === 'w:sdt' || item.tag === 'w:sdtContent' ) {
						return wrapBlocks( item, writeCells( item ) );
					}
					return write( item, context, false );
				} )
				.join( '' );
		// It counts what is left, so it runs first.
		// eslint-disable-next-line @wordpress/no-unused-vars-before-return
		const content = writeCells( row );
		if ( ! cells && childElements( row, 'w:tc' ).length ) {
			context.kept.length = rowAt;
			return rangeMarks( row, context );
		}
		rows++;
		return wrapBlocks( row, content );
	};
	const writeRows = ( parent: XmlElement ): string =>
		parent.children
			.map( ( item ) => {
				if ( item.type !== 'element' ) {
					return slice( item );
				}
				if ( item.tag === 'w:tr' ) {
					return writeRow( item );
				}
				if ( item.tag === 'w:sdt' || item.tag === 'w:sdtContent' ) {
					return wrapBlocks( item, writeRows( item ) );
				}
				return write( item, context, false );
			} )
			.join( '' );
	// It counts what is left, so it runs first.
	// eslint-disable-next-line @wordpress/no-unused-vars-before-return
	const content = writeRows( table );
	if ( ! rows && childElements( table, 'w:tr' ).length ) {
		context.kept.length = at;
		return rangeMarks( table, context );
	}
	return wrapBlocks( table, content );
}
