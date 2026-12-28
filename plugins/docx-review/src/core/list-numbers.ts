import type { ParagraphFormat } from './types.ts';

type List = NonNullable< ParagraphFormat[ 'list' ] >;

/** Changes that decide a number: a linked list, so that keeping one is free. */
export interface NumberChanges {
	id: string;
	next?: NumberChanges;
}

type Numbers = Array< number | undefined >;

interface Counter {
	/** The last number at each level: the reader's own, and in each state. */
	read: Numbers;
	accept: Numbers;
	reject: Numbers;
	/** The first number at each level. */
	first: number[];
	/** Per level, the changes the next number depends on. */
	changes: Array< NumberChanges | undefined >;
}

interface Item {
	/** The list the reader counted it in, with the number it gave, if any. */
	read?: List;
	/** The list it is in with every change accepted, if any. */
	accept?: List;
	/** The list it is in with every change rejected, if any. */
	reject?: List;
	/** The changes that make the difference between the two. */
	ids: string[];
}

/** Word has nine list levels. */
const LEVELS = 9;

/**
 * Numbers list items as they are with every change accepted and with every
 * change rejected. The reader leaves out only items with a removed paragraph
 * mark, so its numbers can be neither. They show where a list starts again,
 * goes on from another one, or skips a number for an item that is not seen
 * here.
 */
export class ListNumbers {
	private counters = new Map< string, Counter >();

	/**
	 * Counts an item.
	 *
	 * @param item
	 * @param item.read
	 * @param item.accept
	 * @param item.reject
	 * @param item.ids
	 * @return Its number in each state, and the changes before it that its
	 *         number depends on.
	 */
	count( { read, accept, reject, ids }: Item ): {
		accept?: number;
		reject?: number;
		changes?: NumberChanges;
	} {
		const step = read && this.follow( read );
		const lead = accept ?? reject;
		const isRestart = !! step?.isRestart && isSameList( lead, read );
		const changes =
			lead && ! isRestart
				? this.counterOf( lead ).changes[ lead.level ]
				: undefined;
		const numbers: { accept?: number; reject?: number } = {};
		for ( const [ state, list ] of [
			[ 'accept', accept ],
			[ 'reject', reject ],
		] as const ) {
			const isRead = isSameList( list, read );
			if ( read && ! isRead ) {
				// The next item there starts again, or skips the number.
				const own = this.counterOf( read )[ state ];
				const last = own[ read.level ];
				if ( last !== undefined ) {
					own[ read.level ] = step!.isRestart
						? undefined
						: last + step!.skipped;
				}
			}
			if ( list ) {
				const { level } = list;
				const counter = this.counterOf( list );
				const last = counter[ state ][ level ];
				const number =
					last === undefined || ( isRead && step!.isRestart )
						? ( counter.first[ level ] ?? 1 )
						: last + 1 + ( isRead ? step!.skipped : 0 );
				advance( counter[ state ], level, number );
				numbers[ state ] = number;
			}
		}
		if ( accept && isSameList( accept, reject ) ) {
			const counter = this.counterOf( accept );
			if ( isRestart ) {
				counter.changes[ accept.level ] = undefined;
			}
			// The levels below start again in both states.
			counter.changes.length = Math.min(
				counter.changes.length,
				accept.level + 1
			);
			return { ...numbers, changes };
		}
		const lists = [ accept, reject ].filter( ( list ) => !! list );
		// Without either, it has a number once one of its changes is decided.
		for ( const list of lists.length ? lists : [ read ] ) {
			if ( list ) {
				this.depend( list, ids );
			}
		}
		return { ...numbers, changes };
	}

	/**
	 * The number an item would have here, in each state. It is not counted.
	 *
	 * @param list The list of the item.
	 */
	next( list: List ): {
		accept: number;
		reject: number;
		changes?: NumberChanges;
	} {
		const { level } = list;
		const { accept, reject, first, changes } = this.counterOf( list );
		const after = ( last: number | undefined ) =>
			last === undefined ? ( first[ level ] ?? 1 ) : last + 1;
		return {
			accept: after( accept[ level ] ),
			reject: after( reject[ level ] ),
			changes: changes[ level ],
		};
	}

	/**
	 * Has the numbers that follow in a list depend on changes.
	 *
	 * @param list The list.
	 * @param ids  The changes.
	 */
	depend( list: List, ids: string[] ) {
		const { changes } = this.counterOf( list );
		for ( let at = list.level; at < LEVELS; at++ ) {
			for ( const id of ids ) {
				changes[ at ] = { id, next: changes[ at ] };
			}
		}
	}

	// Compares the reader's number with the one that would come next.
	private follow( list: List ) {
		const { level, start } = list;
		const { read, first } = this.counterOf( list );
		const last = read[ level ];
		const next = last === undefined ? ( first[ level ] ?? 1 ) : last + 1;
		const number = start ?? next;
		const isRestart = last !== undefined && number < next;
		if ( last === undefined || isRestart ) {
			first[ level ] = number;
		}
		advance( read, level, number );
		return {
			isRestart,
			skipped: last === undefined || isRestart ? 0 : number - next,
		};
	}

	private counterOf( { numId, level, start }: List ): Counter {
		let counter = this.counters.get( numId );
		if ( ! counter ) {
			// A list that goes on where another one stopped.
			counter =
				start && start > 1
					? [ ...new Set( this.counters.values() ) ].find(
							( { read } ) => read[ level ] === start - 1
						)
					: undefined;
			counter ??= {
				read: [],
				accept: [],
				reject: [],
				first: [],
				changes: [],
			};
			this.counters.set( numId, counter );
		}
		return counter;
	}
}

function isSameList( a: List | undefined, b: List | undefined ): boolean {
	return !! a && !! b && a.level === b.level && a.numId === b.numId;
}

function advance( numbers: Numbers, level: number, number: number ) {
	numbers[ level ] = number;
	numbers.length = level + 1;
}
