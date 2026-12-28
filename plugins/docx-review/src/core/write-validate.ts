/**
 * Structural checks on a Word package: what Word refuses or repairs. Real files
 * have such faults of their own, so a written file is compared with its source.
 */
import { openPackage } from './zip.ts';
import type { OpcPackage } from './zip.ts';
import { attr, child, childElements, descendants, textContent } from './xml.ts';
import type { XmlElement } from './xml.ts';
import { rootOf } from './write-package.ts';
import { CHILD_ORDER, childRank } from './write-schema.ts';

export interface Problem {
	code: string;
	detail: string;
}

const REVISIONS =
	/^w:(ins|del|moveFrom|moveTo|cellIns|cellDel|cellMerge|\w+Change)$/;
const RUN_CONTENT = new Set( [ 'w:t', 'w:tab', 'w:br', 'w:drawing', 'w:sym' ] );

export function validatePackage( bytes: Uint8Array ): Problem[] {
	const problems: Problem[] = [];
	const report = ( code: string, detail = '' ) =>
		problems.push( { code, detail: detail.slice( 0, 200 ) } );
	const pkg = openPackage( bytes );
	const stories: Array< [ string, XmlElement ] > = [];
	const all = new Map< string, XmlElement >();

	for ( const name of pkg.names() ) {
		if ( ! /\.(xml|rels)$/i.test( name ) ) {
			if ( ! pkg.contentType( name ) ) {
				report( 'no-content-type', name );
			}
			continue;
		}
		let root: XmlElement;
		try {
			root = rootOf( pkg.text( name )! );
		} catch ( error ) {
			report( 'not-well-formed', `${ name }: ${ error }` );
			continue;
		}
		if ( ! pkg.contentType( name ) && name !== '[Content_Types].xml' ) {
			report( 'no-content-type', name );
		}
		all.set( name, root );
		if (
			/^w:(document|footnotes|endnotes|comments|hdr|ftr)$/.test(
				root.tag
			)
		) {
			stories.push( [ name, root ] );
		}
	}
	const related = ( part: string ) => {
		try {
			return [ ...pkg.relationships( part ).values() ].flatMap(
				// A second list of styles is for one version of Word only.
				( { external, target, kind } ) =>
					external || kind === 'stylesWithEffects'
						? []
						: ( pkg.resolve( target ) ?? [] )
			);
		} catch {
			// Reported as not well-formed.
			return [];
		}
	};
	const documents = stories.filter(
		( [ , root ] ) => root.tag === 'w:document'
	);
	const start = related( '' );
	const main =
		documents.find( ( [ name ] ) => start.includes( name ) ) ??
		documents[ 0 ];
	if ( ! main ) {
		report( 'no-document' );
		return problems;
	}
	const paraIds = new Set< string >();
	for ( const [ name, root ] of stories ) {
		checkStory( name, root, pkg, paraIds, report );
	}
	// Building blocks have styles, lists and notes of their own.
	const roots = new Map< string, XmlElement >();
	const own = new Set( [ main[ 0 ] ] );
	const near = related( main[ 0 ] );
	for ( const name of near.length ? near : all.keys() ) {
		const root = all.get( name );
		if ( root && ! roots.has( root.tag ) ) {
			roots.set( root.tag, root );
		}
		own.add( name );
	}
	const texts = stories.filter( ( [ name ] ) => own.has( name ) );
	checkReferences( main[ 1 ], texts, roots, paraIds, report );
	checkNumbering( texts, roots, report );
	return problems;
}

type Report = ( code: string, detail?: string ) => void;

function where( element: XmlElement ) {
	return element.src.slice( element.start, element.start + 160 );
}

function checkStory(
	name: string,
	root: XmlElement,
	pkg: OpcPackage,
	paraIds: Set< string >,
	report: Report
) {
	let relations: ReturnType< OpcPackage[ 'relationships' ] > = new Map();
	try {
		relations = pkg.relationships( name );
	} catch {
		// Reported as not well-formed.
	}
	const ids = {
		revision: new Set< string >(),
		bookmarkStart: new Set< string >(),
		bookmarkEnd: new Set< string >(),
		moveStart: new Set< string >(),
		moveEnd: new Set< string >(),
	};
	const unique = ( set: Set< string >, id: string, code: string ) => {
		if ( set.has( id ) ) {
			report( code, id );
		}
		set.add( id );
	};
	let fields = 0;
	for ( const element of descendants( root ) ) {
		const { tag, parent } = element;
		const local = tag.slice( tag.indexOf( ':' ) + 1 );
		const id = attr( element, 'w:id' ) ?? '';

		if (
			tag.startsWith( 'w:' ) &&
			( CHILD_ORDER[ local ] || local === 'trPr' )
		) {
			let last = -1;
			const seen = new Set< string >();
			for ( const item of childElements( element ) ) {
				if ( ! item.tag.startsWith( 'w:' ) ) {
					continue;
				}
				const rank = childRank( local, item.tag.slice( 2 ) );
				if ( rank < 0 ) {
					report( 'unknown-child', `${ tag } > ${ item.tag }` );
				} else if ( rank < last ) {
					report(
						'child-order',
						`${ tag } > ${ item.tag } ${ where( element ) }`
					);
				}
				if ( rank > 0 && seen.has( item.tag ) ) {
					report( 'repeated-child', `${ tag } > ${ item.tag }` );
				}
				seen.add( item.tag );
				last = Math.max( last, rank );
			}
		}
		if ( [ 'w:pPr', 'w:rPr', 'w:tcPr', 'w:tblPr' ].includes( tag ) ) {
			const allowed: Record< string, string[] > = {
				'w:pPr': [ 'w:p', 'w:pPrChange' ],
				'w:tcPr': [ 'w:tc', 'w:tcPrChange' ],
				'w:tblPr': [ 'w:tbl', 'w:tblPrChange' ],
			};
			if ( name.endsWith( 'document.xml' ) && allowed[ tag ] ) {
				if ( ! allowed[ tag ].includes( parent!.tag ) ) {
					report( 'misplaced', `${ parent!.tag } > ${ tag }` );
				}
			}
			const first = childElements( parent )[ 0 ];
			if (
				[ 'w:p', 'w:r', 'w:tc' ].includes( parent!.tag ) &&
				first !== element
			) {
				report( 'properties-not-first', `${ parent!.tag } > ${ tag }` );
			}
		}
		switch ( tag ) {
			case 'w:p': {
				const paraId = attr( element, 'w14:paraId' );
				if ( paraId ) {
					unique( paraIds, paraId, 'paraId-repeated' );
				}
				for ( const item of childElements( element ) ) {
					if ( RUN_CONTENT.has( item.tag ) || item.tag === 'w:p' ) {
						report( 'misplaced', `w:p > ${ item.tag }` );
					}
				}
				break;
			}
			case 'w:tc': {
				const last = childElements( element )
					.filter( ( item ) => ! /(Start|End)$/.test( item.tag ) )
					.pop();
				if ( ! last || ! [ 'w:p', 'w:sdt' ].includes( last.tag ) ) {
					report( 'cell-without-last-paragraph', where( element ) );
				}
				break;
			}
			case 'w:tr':
				if (
					! childElements( element ).some( ( x ) =>
						/^w:(tc|sdt|customXml)$/.test( x.tag )
					)
				) {
					report( 'row-without-cells' );
				}
				break;
			case 'w:t':
			case 'w:delText':
			case 'w:instrText': {
				const text = textContent( element );
				if (
					/^[ \t\n]|[ \t\n]$/.test( text ) &&
					attr( element, 'xml:space' ) !== 'preserve'
				) {
					report( 'space-lost', JSON.stringify( text ) );
				}
				let deleted = false;
				for (
					let at = parent;
					at && at.tag !== 'w:p';
					at = at.parent
				) {
					deleted ||= at.tag === 'w:del' || at.tag === 'w:moveFrom';
				}
				if ( tag === 'w:delText' && ! deleted ) {
					report( 'delText-outside-deletion', text );
				}
				if ( tag === 'w:t' && deleted ) {
					let from = false;
					for ( let at = parent; at; at = at.parent ) {
						from ||= at.tag === 'w:moveFrom';
					}
					if ( ! from ) {
						report( 'text-inside-deletion', text );
					}
				}
				break;
			}
			case 'w:fldChar': {
				const type = attr( element, 'w:fldCharType' );
				fields += Number( type === 'begin' ) - Number( type === 'end' );
				if ( fields < 0 ) {
					report( 'field-unbalanced' );
					fields = 0;
				}
				break;
			}
			case 'w:bookmarkStart':
				unique( ids.bookmarkStart, id, 'bookmark-repeated' );
				break;
			case 'w:bookmarkEnd':
				unique( ids.bookmarkEnd, id, 'bookmark-end-repeated' );
				break;
			case 'w:moveFromRangeStart':
			case 'w:moveToRangeStart':
				unique(
					ids.moveStart,
					tag.slice( 0, 7 ) + id,
					'move-repeated'
				);
				break;
			case 'w:moveFromRangeEnd':
			case 'w:moveToRangeEnd':
				unique(
					ids.moveEnd,
					tag.slice( 0, 7 ) + id,
					'move-end-repeated'
				);
				break;
		}
		if ( REVISIONS.test( tag ) && tag !== 'w:tblGridChange' ) {
			unique( ids.revision, id, 'revision-id-repeated' );
			if ( ! attr( element, 'w:author' ) ) {
				report( 'revision-without-author', tag );
			}
		}
		for ( const attribute of element.attributes ) {
			if (
				/^r:(id|embed|link|pict)$/.test( attribute.tag ) &&
				attribute.value &&
				! relations.has( attribute.value )
			) {
				report( 'relationship-missing', attribute.value );
			}
		}
	}
	if ( fields ) {
		report( 'field-unbalanced', String( fields ) );
	}
	for ( const [ start, end, code ] of [
		[ ids.bookmarkStart, ids.bookmarkEnd, 'bookmark-unpaired' ],
		[ ids.moveStart, ids.moveEnd, 'move-unpaired' ],
	] as const ) {
		for ( const id of new Set( [ ...start, ...end ] ) ) {
			if ( ! start.has( id ) || ! end.has( id ) ) {
				report( code, id );
			}
		}
	}
	for ( const relation of relations.values() ) {
		if ( ! relation.external && ! pkg.has( relation.target ) ) {
			report( 'part-missing', relation.target );
		}
	}
}

function checkReferences(
	main: XmlElement,
	stories: Array< [ string, XmlElement ] >,
	roots: Map< string, XmlElement >,
	paraIds: Set< string >,
	report: Report
) {
	const comments = new Set< string >();
	for ( const item of childElements(
		roots.get( 'w:comments' ),
		'w:comment'
	) ) {
		const id = attr( item, 'w:id' ) ?? '';
		if ( comments.has( id ) ) {
			report( 'comment-repeated', id );
		}
		comments.add( id );
		if ( ! child( item, 'w:p' ) ) {
			report( 'comment-empty', id );
		}
	}
	const seen: Record< string, Map< string, number > > = {};
	for ( const [ , root ] of stories ) {
		for ( const element of descendants( root ) ) {
			if (
				/^w:(commentRangeStart|commentRangeEnd|commentReference|footnoteReference|endnoteReference)$/.test(
					element.tag
				)
			) {
				const map = ( seen[ element.tag ] ??= new Map() );
				const id = attr( element, 'w:id' ) ?? '';
				map.set( id, ( map.get( id ) ?? 0 ) + 1 );
			}
		}
	}
	const start = seen[ 'w:commentRangeStart' ] ?? new Map();
	const end = seen[ 'w:commentRangeEnd' ] ?? new Map();
	for ( const id of new Set( [ ...start.keys(), ...end.keys() ] ) ) {
		if ( start.get( id ) !== 1 || end.get( id ) !== 1 ) {
			report( 'comment-range-unpaired', id );
		}
		if ( ! comments.has( id ) ) {
			report( 'comment-missing', id );
		}
	}
	for ( const [ id, count ] of seen[ 'w:commentReference' ] ?? [] ) {
		if ( ! comments.has( id ) ) {
			report( 'comment-missing', id );
		}
		if ( count > 1 ) {
			report( 'comment-reference-repeated', id );
		}
	}
	for ( const kind of [ 'footnote', 'endnote' ] ) {
		const notes = new Set< string >();
		for ( const item of childElements(
			roots.get( `w:${ kind }s` ),
			`w:${ kind }`
		) ) {
			const id = attr( item, 'w:id' ) ?? '';
			if ( notes.has( id ) ) {
				report( `${ kind }-repeated`, id );
			}
			notes.add( id );
		}
		for ( const [ id, count ] of seen[ `w:${ kind }Reference` ] ?? [] ) {
			if ( ! notes.has( id ) ) {
				report( `${ kind }-missing`, id );
			}
			if ( count > 1 ) {
				report( `${ kind }-reference-repeated`, id );
			}
		}
	}
	for ( const item of childElements( roots.get( 'w15:commentsEx' ) ) ) {
		for ( const name of [ 'w15:paraId', 'w15:paraIdParent' ] ) {
			const id = attr( item, name );
			if ( id && ! paraIds.has( id ) ) {
				report( 'commentEx-without-comment', id );
			}
		}
	}
	const body = child( main, 'w:body' );
	const sections = childElements( body, 'w:sectPr' );
	if ( sections.length > 1 ) {
		report( 'section-repeated' );
	}
	if ( sections.length && childElements( body ).pop() !== sections[ 0 ] ) {
		report( 'section-not-last' );
	}
}

function checkNumbering(
	stories: Array< [ string, XmlElement ] >,
	roots: Map< string, XmlElement >,
	report: Report
) {
	const numbers = new Set(
		childElements( roots.get( 'w:numbering' ), 'w:num' ).map( ( item ) =>
			attr( item, 'w:numId' )
		)
	);
	const styles = new Set(
		childElements( roots.get( 'w:styles' ), 'w:style' ).map( ( item ) =>
			attr( item, 'w:styleId' )
		)
	);
	const seen = new Set< string >();
	for ( const [ , root ] of stories ) {
		for ( const element of descendants( root ) ) {
			const value = attr( element, 'w:val' ) ?? '';
			const key = `${ element.tag } ${ value }`;
			if ( seen.has( key ) ) {
				continue;
			}
			seen.add( key );
			if (
				element.tag === 'w:numId' &&
				value !== '0' &&
				! numbers.has( value )
			) {
				report( 'numbering-missing', value );
			}
			if (
				/^w:(pStyle|rStyle|tblStyle)$/.test( element.tag ) &&
				! styles.has( value )
			) {
				report( 'style-missing', value );
			}
		}
	}
	const order = childElements( roots.get( 'w:numbering' ) ).map( ( item ) =>
		[
			'w:numPicBullet',
			'w:abstractNum',
			'w:num',
			'w:numIdMacAtCleanup',
		].indexOf( item.tag )
	);
	if (
		order.some( ( rank, i ) => i && rank >= 0 && rank < order[ i - 1 ] )
	) {
		report( 'numbering-order' );
	}
}

/**
 * Problems the written file has and its source does not.
 *
 * @param source  Original file.
 * @param written Exported file.
 */
export function newProblems( source: Uint8Array, written: Uint8Array ) {
	const after = validatePackage( written );
	if ( ! after.length ) {
		return after;
	}
	const before = new Map< string, number >();
	for ( const problem of validatePackage( source ) ) {
		const key = keyOf( problem );
		before.set( key, ( before.get( key ) ?? 0 ) + 1 );
	}
	const seen = new Map< string, number >();
	return after.filter( ( problem ) => {
		const key = keyOf( problem );
		const known = before.get( key ) ?? 0;
		seen.set( key, ( seen.get( key ) ?? 0 ) + 1 );
		return REPEATED.has( problem.code )
			? ! known
			: seen.get( key )! > known;
	} );
}

/** Faults of a run, which are there once more when the run is split. */
const REPEATED = new Set( [
	'child-order',
	'repeated-child',
	'unknown-child',
	'space-lost',
	'text-inside-deletion',
	'delText-outside-deletion',
	'revision-without-author',
	'relationship-missing',
] );

/**
 * Faults of properties count by the names involved.
 * @param root0
 * @param root0.code
 * @param root0.detail
 */
const keyOf = ( { code, detail }: Problem ) =>
	code.includes( 'child' )
		? `${ code } ${ detail.split( ' ' ).slice( 0, 3 ).join( ' ' ) }`
		: code;
