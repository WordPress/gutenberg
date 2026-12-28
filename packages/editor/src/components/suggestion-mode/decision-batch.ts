/**
 * Deciding many suggestions as one gesture.
 *
 * One decision is a status write followed by a content change. A batch keeps
 * that order, and gathers each half: the statuses are written together once
 * every suggestion has handed one in, and the content changes run together
 * once every status is written. The editor then updates once, whatever the
 * number of suggestions, and undo takes the whole gesture back in one step.
 */

/** What a status write came to. */
export type WriteResult = { record?: any; error?: any };

type ChangeResult = { changed: boolean; error?: any };

export interface BatchedChange {
	/**
	 * Throws when the content change must not run. Called for every change
	 * before any runs, with `false`, and again for all of a group just before
	 * its first change runs, with `true`: by then the batch itself has
	 * changed the content.
	 */
	check?: ( isUnderWay: boolean ) => void;
	/** Runs the content change. False or an error when it does not land. */
	run: () => boolean | void;
}

export interface DecisionBatch< Status = any > {
	/** Keys the batch decides, in the order their changes run. */
	keys: string[];
	/** Messages collected in place of a notice each. */
	problems: Map< string, string >;
	/** Suggestions whose status is written but whose change did not land. */
	unlanded: Set< string >;
	/** Hands over a status, to be written with the others. */
	record: ( key: string, status: Status ) => Promise< void >;
	/** Hands over a content change, to run with the others. */
	change: ( key: string, change: BatchedChange ) => Promise< ChangeResult >;
	/** Marks a suggestion as having nothing more to hand over. */
	done: ( key: string ) => void;
}

/**
 * Create a batch.
 *
 * @param keys                Suggestions to decide, in the order their changes run.
 * @param options             Options.
 * @param options.groupOf     Group of each suggestion that belongs to one. A
 *                            group is one change: when one half cannot run, none
 *                            of it runs.
 * @param options.hasWork     Whether a suggestion is still in the content. One
 *                            that an earlier change of the batch took away counts
 *                            as decided, with nothing to run.
 * @param options.findProblem Why a suggestion can no longer be decided, asked
 *                            before any change runs. The content can have changed
 *                            while the statuses were written.
 * @param options.write       Writes the statuses, and gives a result for each.
 * @param options.commit      Runs the callback it is given, as one store update.
 * @param options.snapshot    Remembers the content, and returns a function that
 *                            puts it back. Needed to take back the changes of a
 *                            group that already ran when a later one fails.
 * @return The batch.
 */
export function createDecisionBatch< Status = any >(
	keys: string[],
	{
		groupOf,
		hasWork,
		findProblem,
		write,
		commit,
		snapshot,
	}: {
		groupOf: Map< string, string >;
		hasWork: ( key: string ) => boolean;
		findProblem?: ( key: string ) => string | undefined;
		write: ( statuses: Status[] ) => Promise< WriteResult[] >;
		commit: ( callback: () => void ) => void;
		snapshot?: () => () => void;
	}
): DecisionBatch< Status > {
	const unwritten = new Set( keys );
	const writes = new Map<
		string,
		{ status: Status; settle: ( result: WriteResult ) => void }
	>();
	const written = new Set< string >();
	const waiting = new Set( keys );
	const changes = new Map<
		string,
		BatchedChange & { settle: ( result: ChangeResult ) => void }
	>();
	const unlanded = new Set< string >();

	const writeAll = async () => {
		const entries = [ ...writes.values() ];
		let results: WriteResult[];
		try {
			results = await write( entries.map( ( { status } ) => status ) );
		} catch ( error ) {
			results = entries.map( () => ( { error } ) );
		}
		entries.forEach( ( { settle }, index ) => settle( results[ index ] ) );
	};
	// A status is in: the last one sends them all.
	const handedIn = ( key: string ) => {
		if ( unwritten.delete( key ) && ! unwritten.size && writes.size ) {
			writeAll();
		}
	};

	const runAll = () => {
		// Why each suggestion that cannot run stays open.
		const blocked = new Map< string, any >();
		const membersOf = new Map< string, string[] >();
		for ( const [ member, group ] of groupOf ) {
			membersOf.set( group, [
				...( membersOf.get( group ) ?? [] ),
				member,
			] );
		}
		const block = ( key: string, error?: any ) => {
			const group = groupOf.get( key );
			for ( const member of membersOf.get( group! ) ?? [ key ] ) {
				if ( ! blocked.has( member ) ) {
					blocked.set( member, error );
				}
			}
		};
		const check = ( key: string, isUnderWay: boolean ) => {
			try {
				if ( ! blocked.has( key ) && hasWork( key ) ) {
					changes.get( key )?.check?.( isUnderWay );
				}
			} catch ( error ) {
				block( key, error );
			}
		};

		for ( const key of groupOf.keys() ) {
			if ( ! changes.has( key ) ) {
				block( key );
			}
		}
		for ( const key of keys ) {
			const problem = changes.has( key ) && findProblem?.( key );
			if ( problem ) {
				block( key, new Error( problem ) );
			}
			check( key, false );
		}

		/*
		 * Runs every change that is not blocked. Null when a group failed on
		 * the way: it is blocked by then, but some of it may have run.
		 */
		const run = () => {
			const results: Array< () => void > = [];
			const started = new Set< string >();
			for ( const key of keys ) {
				const entry = changes.get( key );
				if ( ! entry ) {
					if ( written.has( key ) ) {
						unlanded.add( key );
					}
					continue;
				}
				const group = groupOf.get( key );
				if ( group !== undefined && ! started.has( group ) ) {
					started.add( group );
					membersOf
						.get( group )!
						.forEach( ( member ) => check( member, true ) );
				}
				let result: ChangeResult;
				if ( blocked.has( key ) ) {
					result = { changed: false, error: blocked.get( key ) };
				} else {
					try {
						result = {
							changed: ! hasWork( key ) || entry.run() !== false,
						};
					} catch ( error ) {
						result = { changed: false, error };
					}
				}
				if ( ! result.changed ) {
					const isNew = ! blocked.has( key );
					// Whatever is left of its group does not run either.
					block( key, result.error );
					if ( isNew && restore && group !== undefined ) {
						return null;
					}
					unlanded.add( key );
				}
				results.push( () => entry.settle( result ) );
			}
			return results;
		};

		// Each failed run blocks one more group, so this ends.
		const restore = groupOf.size ? snapshot?.() : undefined;
		let results = run();
		while ( ! results ) {
			restore!();
			unlanded.clear();
			results = run();
		}
		return results;
	};

	const done = ( key: string ) => {
		handedIn( key );
		if ( ! waiting.delete( key ) || waiting.size ) {
			return;
		}
		let results: Array< () => void > = [];
		commit( () => {
			results = runAll();
		} );
		results.forEach( ( settle ) => settle() );
	};

	return {
		keys,
		problems: new Map(),
		unlanded,
		record: ( key, status ) =>
			new Promise( ( resolve, reject ) => {
				writes.set( key, {
					status,
					settle: ( { error } ) => {
						if ( error ) {
							reject( error );
							return;
						}
						written.add( key );
						resolve();
					},
				} );
				handedIn( key );
			} ),
		change: ( key, change ) =>
			new Promise( ( settle ) => {
				changes.set( key, { ...change, settle } );
				done( key );
			} ),
		done,
	};
}
