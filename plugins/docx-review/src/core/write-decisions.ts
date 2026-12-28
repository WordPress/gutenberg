/**
 * Finds out what was decided in WordPress: a suggestion of the file that the
 * post no longer carries was accepted or rejected, and the content says which.
 */
import { sourcedAttributes, textAlignOf } from './blocks.ts';
import type { TableCellAttributes, TableRowAttributes } from './blocks.ts';
import { diff, diffWords } from './diff.ts';
import type { NoteSpec } from './types.ts';
import { EMPTY_CELL, formatOf, suggestionOf } from './html.ts';
import { notesIn } from './write-leaves.ts';
import type { Leaf } from './write-leaves.ts';
import type { Decision } from './write-resolve.ts';
import { sameFormat } from './write-props.ts';
import { tokensOf } from './write-runs.ts';
import { addTo } from './write-lists.ts';

const textOf = ( leaf: Leaf ) =>
	leaf.tokens.map( ( { text } ) => ( text === '\u00a0' ? ' ' : text ) );

const changesKey = ( note: NoteSpec ) =>
	( note.word?.changeIds ?? [] ).join( ' ' );

/**
 * Pairs the notes of a fresh import with the notes of the post.
 * @param imported
 * @param notes
 */
export function pairNotes(
	imported: NoteSpec[],
	notes: NoteSpec[]
): Map< number, NoteSpec > {
	const pools = new Map< string, NoteSpec[] >();
	const keyOf = ( note: NoteSpec ) =>
		note.kind === 'comment'
			? `c ${ note.word?.commentId }`
			: `s ${ changesKey( note ) } ${
					note.payload?.operations[ 0 ]?.type ?? ''
				}`;
	for ( const note of [ ...notes ].sort( ( a, b ) => a.id - b.id ) ) {
		const key = keyOf( note );
		addTo( pools, key, note );
	}
	const pairs = new Map< number, NoteSpec >();
	for ( const note of imported ) {
		const match = pools.get( keyOf( note ) )?.shift();
		if ( match ) {
			pairs.set( note.id, match );
		}
	}
	return pairs;
}

/**
 * Tells which notes are tied to a decided one, and so were decided with it.
 * @param notes
 */
export function tiedTo( notes: NoteSpec[] ): ( note: NoteSpec ) => boolean {
	const tiesOf = ( { author, payload }: NoteSpec ) => [
		...( payload?.copyOf ? [ `${ payload.copyOf } ${ author }` ] : [] ),
		...( payload?.operations ?? [] ).flatMap( ( { groupId } ) =>
			groupId ? [ String( groupId ) ] : []
		),
	];
	const tied = new Set(
		notes.filter( ( { decision } ) => decision ).flatMap( tiesOf )
	);
	return ( note ) => tiesOf( note ).some( ( tie ) => tied.has( tie ) );
}

/**
 * Decides every change of the file.
 *
 * @param imported Notes of a fresh import of the file.
 * @param before   Leaves of that import.
 * @param notes    Notes of the post.
 * @param after    Leaves of the post.
 * @return Decision by change id; a pending change is not in the map.
 */
export function readDecisions(
	imported: NoteSpec[],
	before: Leaf[],
	notes: NoteSpec[],
	after: Leaf[]
): {
	decisions: Map< string, Decision >;
	/** Changes that went with a block somebody else proposed. */
	gone: Map< string, NoteSpec >;
	/** Changes without a decision that the post does not show any more. */
	open: Set< string >;
	/**
	 * Suggestions without a decision that the post does not show any more, though
	 * it still shows others of the same change.
	 */
	faded: NoteSpec[];
} {
	const pairs = pairNotes( imported, notes );
	const live = new Set< number >();
	for ( const leaf of after ) {
		notesIn( leaf ).forEach( ( id ) => live.add( id ) );
	}
	const home = new Map< number, Leaf[] >();
	for ( const leaf of before ) {
		for ( const id of notesIn( leaf ) ) {
			addTo( home, id, leaf );
		}
	}
	const byKey = new Map< string, Leaf[] >();
	for ( const leaf of after ) {
		if ( leaf.key ) {
			addTo( byKey, leaf.key, leaf );
		}
	}
	const groups = new Map< string, Leaf[] >();
	for ( const leaf of before ) {
		for ( const { groupId } of leaf.markers ) {
			if ( groupId ) {
				addTo( groups, groupId, leaf );
			}
		}
	}
	const result = new Map< string, Decision >();
	const pending = new Set< string >();
	const inText = new Map< Leaf, Map< number, number > >();
	const ofGroups = new Map< string, number >();
	const groupVote = ( groupId: string ) => {
		let vote = ofGroups.get( groupId );
		if ( vote === undefined ) {
			vote = voteOnGroup( groups.get( groupId )!, groupId, byKey );
			ofGroups.set( groupId, vote );
		}
		return vote;
	};
	/**
	 * Whether a block that was proposed to go or to come is there now. A change
	 * can be in both versions of a paragraph.
	 * @param leaf
	 */
	const isLeft = ( leaf: Leaf ) =>
		leaf.markers.every( ( { type, groupId } ) => {
			if ( type !== 'pending-insert' && type !== 'pending-remove' ) {
				return true;
			}
			return groupId
				? groupVote( groupId ) >= 0 === ( type === 'pending-insert' )
				: byKey.has( leaf.key ?? '' );
		} );
	const votes = new Map<
		string,
		Array< {
			note: NoteSpec;
			vote: number;
			isLeft: boolean;
			/** Whether the post says anything about it. */
			isKnown: boolean;
		} >
	>();
	for ( const note of imported ) {
		if ( note.kind !== 'suggestion' ) {
			continue;
		}
		const now = pairs.get( note.id );
		const changes = note.word.changeIds ?? [];
		if ( now && live.has( now.id ) ) {
			changes.forEach( ( id ) => pending.add( id ) );
			continue;
		}
		const homes = home.get( note.id ) ?? [];
		const isIn =
			! homes.length ||
			homes.some(
				( leaf ) =>
					leaf.markers.some(
						( { commentId } ) => Number( commentId ) === note.id
					) || isLeft( leaf )
			);
		let vote = 0;
		let isKnown = true;
		if ( now?.decision ) {
			vote = now.decision === 'accepted' ? 1 : -1;
		} else if ( isIn ) {
			for ( const leaf of homes ) {
				vote += voteOn( note, leaf, byKey, groupVote, inText );
			}
			isKnown = vote !== 0;
			vote = vote >= 0 ? 1 : -1;
		}
		for ( const id of changes ) {
			addTo( votes, id, { note, vote, isLeft: isIn, isKnown } );
		}
	}
	const gone = new Map< string, NoteSpec >();
	const open = new Set< string >();
	// With decisions on record, a change without one was not decided.
	const hasDecisions = notes.some( ( { decision } ) => decision );
	const isTied = tiedTo( notes );
	const isOpen = ( note: NoteSpec ) => {
		const now = pairs.get( note.id );
		return !! now && ! now.decision && ! isTied( now );
	};
	const faded = new Set< NoteSpec >();
	for ( const [ id, list ] of votes ) {
		if ( pending.has( id ) ) {
			list.forEach( ( { note } ) => {
				if ( isOpen( note ) && home.has( note.id ) ) {
					faded.add( note );
				}
			} );
			continue;
		}
		const left = list.filter( ( item ) => item.isLeft );
		const sum = ( left.length ? left : list ).reduce(
			( total, { vote } ) => total + vote,
			0
		);
		const [ { note } ] = list;
		if ( list.every( ( item ) => isOpen( item.note ) ) ) {
			open.add( id );
			if ( hasDecisions || list.every( ( { isKnown } ) => ! isKnown ) ) {
				// The text it was in went, by an edit or another change to it.
				gone.set( id, note );
			}
		}
		if ( ! left.length && list.every( ( { vote } ) => ! vote ) ) {
			// Nobody decided it: it went with the block it was in.
			gone.set( id, note );
			const isNew = /insert|move-to/.test( note.word.kind ?? '' );
			result.set( id, isNew ? 'rejected' : 'accepted' );
			continue;
		}
		result.set( id, sum >= 0 ? 'accepted' : 'rejected' );
	}
	return { decisions: result, gone, open, faded: [ ...faded ] };
}

/**
 * Positive when the leaf looks as if the suggestion was accepted.
 * @param note
 * @param leaf
 * @param byKey
 * @param groupVote
 * @param inText    Votes within the blocks looked at before.
 */
function voteOn(
	note: NoteSpec,
	leaf: Leaf,
	byKey: Map< string, Leaf[] >,
	groupVote: ( groupId: string ) => number,
	inText: Map< Leaf, Map< number, number > >
): number {
	const found = byKey.get( leaf.key ?? '' ) ?? [];
	const own = leaf.markers.find(
		( { commentId } ) => Number( commentId ) === note.id
	);
	if ( own?.groupId ) {
		return groupVote( own.groupId );
	}
	if ( own?.type === 'pending-insert' ) {
		return found.length ? 1 : -1;
	}
	if ( own?.type === 'pending-remove' ) {
		return found.length ? -1 : 1;
	}
	if ( ! found.length ) {
		return 0;
	}
	if ( own?.type === 'pending-attributes' ) {
		return voteOnAttributes( own.after ?? {}, leaf, found[ 0 ] );
	}
	let votes = inText.get( leaf );
	if ( ! votes ) {
		votes = votesInText( leaf, found[ 0 ] );
		inText.set( leaf, votes );
	}
	return votes.get( note.id ) ?? 0;
}

/**
 * The suggestion a row or cell without text belongs to as a whole.
 * @param cell
 * @param scope
 */
function emptyMark( cell: TableCellAttributes, scope: string ) {
	const [ token, ...others ] = tokensOf( cell.content );
	return token?.text === EMPTY_CELL && ! others.length
		? token.marks
				.map( suggestionOf )
				.find( ( mark ) => mark?.scope === scope )
		: undefined;
}

const isScoped = ( { content }: TableCellAttributes, scope: string ) =>
	tokensOf( content ).some( ( { marks } ) =>
		marks.some( ( mark ) => suggestionOf( mark )?.scope === scope )
	);

/**
 * Votes on rows and cells without text. The text cannot say whether they are
 * still there, so the number of rows between their neighbours does, and the
 * number of cells in the row.
 * @param leaf
 * @param now
 */
function votesOnEmpty( leaf: Leaf, now: Leaf ): Map< number, number > {
	const votes = new Map< number, number >();
	if ( ! leaf.tokens.some( ( { text } ) => text === EMPTY_CELL ) ) {
		return votes;
	}
	type Mark = NonNullable< ReturnType< typeof emptyMark > >;
	const [ before, after ] = [ leaf, now ].map( ( { block } ) => {
		const { head, body, foot } = sourcedAttributes( block );
		return [ head, body, foot ].flatMap( ( rows ) => rows ?? [] );
	} );
	const keyOfRow = ( { cells }: TableRowAttributes ) =>
		cells
			.map( ( { content } ) =>
				tokensOf( content )
					.map( ( { text } ) => ( text === EMPTY_CELL ? '' : text ) )
					.join( '' )
			)
			.filter( Boolean )
			.join( '\t' );
	const vote = ( marks: Mark[], present: number ) => {
		let left = present;
		// Accepting is likelier, and keeps what was added.
		for ( const kind of [ 'add', 'del' ] as const ) {
			for ( const { id } of marks.filter( ( m ) => m.kind === kind ) ) {
				const isThere = left-- > 0;
				votes.set(
					id,
					( votes.get( id ) ?? 0 ) +
						( isThere === ( kind === 'add' ) ? 1 : -1 )
				);
			}
		}
	};
	/**
	 * Only the first cell without text has to have the mark.
	 * @param row
	 */
	const markOfRow = ( row: TableRowAttributes ) =>
		keyOfRow( row )
			? undefined
			: row.cells
					.map( ( cell ) => emptyMark( cell, 'row' ) )
					.find( Boolean );
	const known = before.filter( ( row ) => ! markOfRow( row ) );
	const matches: Array< [ number, number ] > = [
		// Rows without text look alike, so they say nothing about the place.
		...diff( known.map( keyOfRow ), after.map( keyOfRow ) ).filter(
			( [ i ] ) => keyOfRow( known[ i ] )
		),
		[ known.length, after.length ],
	];
	const pairs = new Map< TableRowAttributes, TableRowAttributes >();
	let [ x, y ] = [ 0, 0 ];
	for ( const [ endX, endY ] of matches ) {
		// Rows from one match to the next.
		const rows = known.slice( x, endX );
		const others = after.slice( y, endY );
		const from = x ? before.indexOf( known[ x - 1 ] ) + 1 : 0;
		const to =
			endX < known.length
				? before.indexOf( known[ endX ] )
				: before.length;
		const marks = before
			.slice( from, to )
			.flatMap( ( row ) => markOfRow( row ) ?? [] );
		const stable = rows.filter(
			( { cells } ) => ! cells.some( ( cell ) => isScoped( cell, 'row' ) )
		);
		vote( marks, others.length - stable.length );
		if ( rows.length === others.length ) {
			rows.forEach( ( row, i ) => pairs.set( row, others[ i ] ) );
		}
		if ( endX < known.length ) {
			pairs.set( known[ endX ], after[ endY ] );
		}
		x = endX + 1;
		y = endY + 1;
	}
	for ( const [ { cells }, row ] of pairs ) {
		const marks = cells.flatMap(
			( cell ) => emptyMark( cell, 'cell' ) ?? []
		);
		if ( marks.length ) {
			const texts = new Set(
				row.cells.map( ( { content } ) => content )
			);
			const stable = cells.filter(
				( cell ) =>
					! isScoped( cell, 'cell' ) ||
					( ! emptyMark( cell, 'cell' ) &&
						texts.has(
							tokensOf( cell.content )
								.map( ( { text } ) => text )
								.join( '' )
						) )
			);
			vote( marks, row.cells.length - stable.length );
		}
	}
	return votes;
}

/**
 * Votes on every suggestion inside the text of a block, by note.
 * @param leaf
 * @param now  The block in the post.
 */
function votesInText( leaf: Leaf, now: Leaf ): Map< number, number > {
	const votes = votesOnEmpty( leaf, now );
	const matches = new Map( diffWords( textOf( leaf ), textOf( now ) ) );
	leaf.tokens.forEach( ( { text, marks }, i ) => {
		if ( text === EMPTY_CELL ) {
			// It is gone from the post either way.
			return;
		}
		const seen = new Set< number >();
		for ( const mark of marks ) {
			const suggestion = suggestionOf( mark );
			if ( ! suggestion || seen.has( suggestion.id ) ) {
				continue;
			}
			seen.add( suggestion.id );
			const at = matches.get( i );
			let isAccepted = at !== undefined;
			if ( suggestion.kind === 'del' ) {
				isAccepted = at === undefined;
			} else if ( suggestion.kind === 'format' ) {
				if ( at === undefined ) {
					continue;
				}
				isAccepted = sameFormat(
					formatOf( marks ),
					formatOf( now.tokens[ at ].marks )
				);
			}
			votes.set(
				suggestion.id,
				( votes.get( suggestion.id ) ?? 0 ) + ( isAccepted ? 1 : -1 )
			);
		}
	} );
	return votes;
}

/**
 * A group replaces some blocks with others: which ones are there?
 * @param group
 * @param groupId
 * @param byKey
 */
function voteOnGroup(
	group: Leaf[],
	groupId: string,
	byKey: Map< string, Leaf[] >
): number {
	let vote = 0;
	for ( const leaf of group ) {
		const type = leaf.markers.find(
			( marker ) => marker.groupId === groupId
		)!.type;
		const sign = type === 'pending-insert' ? 1 : -1;
		const text = textOf( leaf );
		const best = Math.max(
			-1,
			...( byKey.get( leaf.key ?? '' ) ?? [] )
				.filter( ( { kind } ) => kind === leaf.kind )
				.map( ( other ) => {
					if ( other.kind === 'table' ) {
						return sameRows( leaf, other ) ? 1 : 0;
					}
					const theirs = textOf( other );
					const size = Math.max( text.length, theirs.length );
					const share = size
						? diffWords( text, theirs ).length / size
						: 1;
					const alike =
						JSON.stringify( shapeOf( leaf ) ) ===
						JSON.stringify( shapeOf( other ) );
					return share + ( alike ? 0.5 : 0 );
				} )
		);
		vote += sign * best;
	}
	return vote;
}

const shapeOf = ( { format }: Leaf ) => [
	format.heading ?? 0,
	format.align ?? '',
	format.list ? [ format.list.ordered, format.list.level ] : 0,
	!! format.quote,
];

function sameRows( a: Leaf, b: Leaf ): boolean {
	const rows = ( { block }: Leaf ) => {
		const { head, body, foot } = sourcedAttributes( block );
		return JSON.stringify( [ head, body, foot ] );
	};
	return rows( a ) === rows( b );
}

function voteOnAttributes(
	after: Record< string, any >,
	leaf: Leaf,
	now: Leaf
): number {
	let vote = 0;
	for ( const [ key, value ] of Object.entries( after ) ) {
		if ( key === 'level' ) {
			vote += now.format.heading === value ? 1 : -1;
		} else if ( key === 'style' ) {
			vote +=
				( textAlignOf( { style: value } ) ?? null ) ===
				( now.format.align ?? null )
					? 1
					: -1;
		} else if ( key === 'start' ) {
			vote += ( now.format.list?.start ?? 1 ) === ( value ?? 1 ) ? 1 : -1;
		} else if ( key === 'head' || key === 'body' || key === 'foot' ) {
			const current = sourcedAttributes( now.block )[ key ];
			const old = sourcedAttributes( leaf.block )[ key ];
			const flat = ( rows: unknown ) => [
				...JSON.stringify( rows ?? [] ),
			];
			const [ mine, proposed, previous ] = [ current, value, old ].map(
				flat
			);
			if ( mine.join( '' ) === proposed.join( '' ) ) {
				vote += 2;
			} else if ( mine.join( '' ) === previous.join( '' ) ) {
				vote -= 2;
			} else {
				vote +=
					diffWords( mine, proposed ).length >=
					diffWords( mine, previous ).length
						? 1
						: -1;
			}
		} else {
			vote +=
				JSON.stringify( now.block.attrs[ key ] ?? null ) ===
				JSON.stringify( value ?? null )
					? 1
					: -1;
		}
	}
	return vote;
}
