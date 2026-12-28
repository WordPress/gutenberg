/**
 * Makes documents in which tracked changes overlap marks that come in pairs:
 * ranges and fields. Every case follows from its number.
 */
import { buildDocx, BY, run } from '../read/build.ts';
import { attr, descendants, parseXml } from '../../src/core/xml.ts';
import { openPackage } from '../../src/core/zip.ts';

export const PAIRS = [
	'bookmark',
	'comment',
	'perm',
	'customXmlInsRange',
	'customXmlDelRange',
	'customXmlMoveFromRange',
	'customXmlMoveToRange',
	'field',
	'nested',
	'crossed',
] as const;
export const LAYOUTS = [
	'paragraph',
	'blocks',
	'rows',
	'cells',
	'mixed',
] as const;
const CHANGES = [ 'ins', 'del', 'move' ] as const;

export function randomOf( seed: number ) {
	let state = ( seed + 1 ) * 48271;
	return ( below: number ) => {
		state = ( state * 48271 ) % 2147483647;
		return Math.floor( state / 1000 ) % below;
	};
}

interface Unit {
	text?: string;
	/** Ends a paragraph, a cell, a row. */
	ends?: Array< 'p' | 'tc' | 'tr' >;
	/** Opens a table, a row, a cell, a paragraph. */
	opens: Array< 'tbl' | 'tr' | 'tc' | 'p' >;
	closesTable?: boolean;
}

/**
 * Paragraphs of two runs, each followed by its mark.
 * @param layout
 */
function unitsOf( layout: ( typeof LAYOUTS )[ number ] ): Unit[] {
	const units: Unit[] = [];
	let letter = 97;
	const add = ( opens: Unit[ 'opens' ], runs: number, rest = {} ) => {
		for ( let i = 0; i < runs; i++ ) {
			const text = String.fromCharCode( letter++ ).repeat( 3 );
			units.push( { text, opens: i ? [] : opens } );
		}
		units.push( { opens: [], ends: [ 'p' ], ...rest } );
	};
	const table = ( rows: number, cells: number ) => {
		for ( let y = 0; y < rows; y++ ) {
			for ( let x = 0; x < cells; x++ ) {
				const opens: Unit[ 'opens' ] = [ 'tc', 'p' ];
				if ( ! x ) {
					opens.unshift( ...( y ? [] : [ 'tbl' as const ] ), 'tr' );
				}
				const isLast = x === cells - 1;
				add( opens, 1, {
					ends: [ 'p', 'tc', ...( isLast ? [ 'tr' ] : [] ) ],
					closesTable: isLast && y === rows - 1,
				} );
			}
		}
	};
	switch ( layout ) {
		case 'paragraph':
			add( [ 'p' ], 5 );
			break;
		case 'blocks':
			add( [ 'p' ], 2 );
			add( [ 'p' ], 2 );
			add( [ 'p' ], 2 );
			break;
		case 'rows':
			table( 3, 1 );
			add( [ 'p' ], 1 );
			break;
		case 'cells':
			table( 2, 3 );
			add( [ 'p' ], 1 );
			break;
		case 'mixed':
			add( [ 'p' ], 2 );
			table( 2, 2 );
			add( [ 'p' ], 2 );
	}
	return units;
}

interface Change {
	kind: ( typeof CHANGES )[ number ] | 'moveTo';
	from: number;
	to: number;
	id: number;
}

const fieldPart = ( type: string ) =>
	`<w:r><w:fldChar w:fldCharType="${ type }"/></w:r>`;
const code = ( text: string ) =>
	`<w:r><w:instrText xml:space="preserve"> ${ text } </w:instrText></w:r>`;

export function overlapCase( seed: number ): {
	name: string;
	bytes: Uint8Array;
} {
	const pick = randomOf( seed * 7919 );
	const pair = PAIRS[ seed % PAIRS.length ];
	const layout =
		LAYOUTS[ Math.floor( seed / PAIRS.length ) % LAYOUTS.length ];
	const units = unitsOf( layout );
	const isField = [ 'field', 'nested', 'crossed' ].includes( pair );
	const slot = () => pick( units.length );
	const sorted = ( count: number ) =>
		Array.from( { length: count }, slot ).sort( ( a, b ) => a - b );

	// What stands before each unit.
	const slots: string[][] = units.map( () => [] );
	/** Unlike the marks, a run never stands between paragraphs. */
	const reference: Record< number, string > = {};
	const put = ( at: number, xml: string ) => slots[ at ].push( xml );
	if ( pair === 'field' ) {
		const [ begin, separate, end ] = sorted( 3 );
		put( begin, fieldPart( 'begin' ) + code( 'REF one' ) );
		put( separate, fieldPart( 'separate' ) );
		put( end, fieldPart( 'end' ) );
	} else if ( pair === 'nested' || pair === 'crossed' ) {
		// A field in the result, or in the code, of another one.
		const at = sorted( 5 );
		const isInCode = pair === 'crossed';
		put( at[ 0 ], fieldPart( 'begin' ) + code( 'REF one' ) );
		if ( ! isInCode ) {
			put( at[ 0 ], fieldPart( 'separate' ) );
		}
		put( at[ 1 ], fieldPart( 'begin' ) + code( 'PAGE' ) );
		put( at[ 2 ], fieldPart( 'separate' ) );
		put( at[ 3 ], fieldPart( 'end' ) );
		if ( isInCode ) {
			put( at[ 3 ], fieldPart( 'separate' ) );
		}
		put( at[ 4 ], fieldPart( 'end' ) );
	} else {
		const [ start, end ] = sorted( 2 );
		const name = pair === 'comment' ? 'commentRange' : pair;
		const more = {
			bookmark: ' w:name="here"',
			comment: '',
			perm: ' w:edGrp="everyone"',
		}[ pair as string ];
		put( start, `<w:${ name }Start w:id="900"${ more ?? ` ${ BY }` }/>` );
		put( end, `<w:${ name }End w:id="900"/>` );
		if ( pair === 'comment' ) {
			reference[ end ] = '<w:r><w:commentReference w:id="900"/></w:r>';
		}
	}

	const changes: Change[] = [];
	const count = 1 + pick( 3 );
	let id = pick( 4 ) ? 100 : 899;
	const repeats = ! pick( 6 );
	for ( let i = 0; i < count; i++ ) {
		const [ from, last ] = sorted( 2 );
		const kind = CHANGES[ pick( 3 ) ];
		const isFree = ( a: number, b: number ) =>
			changes.every( ( item ) => item.to <= a || item.from >= b );
		if ( ! isFree( from, last + 1 ) ) {
			continue;
		}
		changes.push( { kind, from, to: last + 1, id: ++id } );
		const target = slot();
		if (
			kind === 'move' &&
			units[ target ].text &&
			isFree( target, target + 1 )
		) {
			changes.push( {
				kind: 'moveTo',
				from: target,
				to: target + 1,
				id,
			} );
		} else if ( kind === 'move' ) {
			changes[ changes.length - 1 ].kind = 'del';
		}
	}
	// Marks at the edge of a change stand inside it or outside.
	const isInside = Boolean( pick( 2 ) );
	const isBlock = Boolean( pick( 2 ) ) && ! isField;
	const changeAt = ( at: number ) =>
		changes.find( ( { from, to } ) => from <= at && at < to );
	let next = 1000;
	const freshId = () => ( repeats ? 1000 : ++next );
	const by = ( change: Change ) =>
		`w:id="${ freshId() }" w:author="A${ change.id }" w:date="2024-01-0${
			1 + ( change.id % 9 )
		}T00:00:00Z"`;
	const tagOf = ( { kind }: Change ) =>
		kind === 'move' ? 'moveFrom' : kind;
	const isGoing = ( { kind }: Change ) => kind === 'del';
	const revised = ( change: Change | undefined, xml: string ) =>
		change && xml
			? `<w:${ tagOf( change ) } ${ by( change ) }>${
					isGoing( change )
						? xml
								.replaceAll( 'w:t>', 'w:delText>' )
								.replaceAll( '<w:t ', '<w:delText ' )
								.replaceAll( 'w:instrText', 'w:delInstrText' )
						: xml
				}</w:${ tagOf( change ) }>`
			: xml;
	const move = ( change: Change | undefined, at: number, side: string ) =>
		change &&
		/^move/.test( change.kind ) &&
		( side === 'Start' ? change.from === at : change.to === at + 1 )
			? `<w:${ tagOf( change ) }Range${ side } w:id="${ change.id }${
					change.kind === 'move' ? 1 : 2
				}"${ side === 'Start' ? ` w:name="move${ change.id }" ${ BY }` : '' }/>`
			: '';

	const whole = ( at: number, isEnd: ( unit: Unit ) => boolean ) => {
		// The change that covers everything from here to an end.
		const change = changeAt( at );
		for ( let i = at; i < units.length; i++ ) {
			if ( changeAt( i ) !== change ) {
				return undefined;
			}
			if ( isEnd( units[ i ] ) ) {
				return change && change.kind !== 'moveTo' ? change : undefined;
			}
		}
		return undefined;
	};
	const markOf = ( at: number ) => {
		for ( let i = at; i < units.length; i++ ) {
			if ( units[ i ].ends ) {
				const change = changeAt( i );
				return change && units[ i ].ends!.length === 1
					? `<w:rPr><w:${ tagOf( change ) } ${ by( change ) }/></w:rPr>`
					: '';
			}
		}
		return '';
	};
	let body = '';
	units.forEach( ( unit, at ) => {
		const change = changeAt( at );
		const marks = slots[ at ].join( '' );
		if ( isBlock && unit.opens.length ) {
			body += marks;
		}
		for ( const tag of unit.opens ) {
			if ( tag === 'tbl' ) {
				body += '<w:tbl><w:tblPr/><w:tblGrid/>';
			} else if ( tag === 'p' ) {
				body += `<w:p><w:pPr>${ markOf( at ) }</w:pPr>`;
			} else {
				const all = whole( at, ( { ends } ) =>
					Boolean( ends?.includes( tag ) )
				);
				const what = all && all.kind !== 'ins' ? 'del' : 'ins';
				const name =
					tag === 'tr'
						? what
						: `cell${ what[ 0 ].toUpperCase() }${ what.slice( 1 ) }`;
				// A cell in a changed row has no mark of its own.
				const isOwn =
					all &&
					( tag === 'tr' ||
						! changes.some(
							( item ) =>
								item === all &&
								units
									.slice( item.from, item.to )
									.some( ( { ends } ) =>
										ends?.includes( 'tr' )
									)
						) );
				body += `<w:${ tag }><w:${ tag }Pr>${
					isOwn ? `<w:${ name } ${ by( all! ) }/>` : ''
				}</w:${ tag }Pr>`;
			}
		}
		const inline =
			( isBlock && unit.opens.length ? '' : marks ) +
			( reference[ at ] ?? '' );
		body += move( change, at, 'Start' );
		const isEdge = change?.from === at && ! isInside;
		body += isEdge ? inline : '';
		body += revised(
			change,
			( isEdge ? '' : inline ) + ( unit.text ? run( unit.text ) : '' )
		);
		body += move( change, at, 'End' );
		for ( const tag of unit.ends ?? [] ) {
			body += `</w:${ tag }>`;
		}
		if ( unit.closesTable ) {
			body += '</w:tbl>';
		}
	} );
	return {
		name: `${ seed } ${ layout } ${ pair } ${ changes
			.map( ( { kind, from, to } ) => `${ kind } ${ from }-${ to }` )
			.join( ', ' ) }`,
		bytes: buildDocx( {
			body: body + '<w:sectPr/>',
			parts:
				pair === 'comment'
					? {
							comments: `<w:comment w:id="900" ${ BY }><w:p>${ run(
								'Note'
							) }</w:p></w:comment>`,
						}
					: {},
			relationships:
				pair === 'comment'
					? '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/comments" Target="comments.xml"/>'
					: '',
		} ),
	};
}

/**
 * Marks without their other half, or in the wrong order. Stricter than the
 * export itself: Word opens some of these.
 * @param bytes
 */
export function unpaired( bytes: Uint8Array ): string[] {
	const problems: string[] = [];
	const { root } = parseXml(
		openPackage( bytes ).text( 'word/document.xml' )!
	);
	const open = new Map< string, number >();
	const fields: boolean[] = [];
	for ( const element of descendants( root ) ) {
		const [ , name, side ] =
			/^w:(\w+)(Start|End)$/.exec( element.tag ) ?? [];
		const key = `${ name } ${ attr( element, 'w:id' ) }`;
		if ( side === 'Start' ) {
			open.set( key, ( open.get( key ) ?? 0 ) + 1 );
		} else if ( side && open.get( key ) !== 1 ) {
			problems.push( `end without start: ${ key }` );
		} else if ( side ) {
			open.delete( key );
		}
		if ( element.tag === 'w:fldChar' ) {
			const type = attr( element, 'w:fldCharType' );
			if ( type === 'begin' ) {
				fields.push( false );
			} else if ( ! fields.length ) {
				problems.push( `field ${ type } without begin` );
			} else if ( type === 'end' ) {
				fields.pop();
			} else if ( fields[ fields.length - 1 ] ) {
				problems.push( 'field with two results' );
			} else {
				fields[ fields.length - 1 ] = true;
			}
		} else if ( /^w:(del)?[iI]nstrText$/.test( element.tag ) ) {
			if ( fields[ fields.length - 1 ] !== false ) {
				problems.push( 'field code without a field' );
			}
		}
	}
	for ( const key of open.keys() ) {
		problems.push( `start without end: ${ key }` );
	}
	if ( fields.length ) {
		problems.push( 'field without end' );
	}
	return problems;
}
