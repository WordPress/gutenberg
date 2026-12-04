import * as Y from 'yjs';
import { describe, expect, it } from 'vitest';
import { rebuildCrdtDoc } from '../rebuild-doc';
import {
	migrateUndoStacks,
	UndoHistoryMismatchError,
	type UndoStacks,
} from '../undo-history-migration';

const ORIGIN = 'local';

interface Client {
	doc: Y.Doc;
	undoManager: Y.UndoManager;
}

function createUndoManager( doc: Y.Doc, stacks?: UndoStacks ) {
	const undoManager = new Y.UndoManager( doc.getMap( 'document' ), {
		captureTimeout: 0,
		trackedOrigins: new Set( [ ORIGIN ] ),
	} );
	if ( stacks ) {
		undoManager.undoStack = stacks.undoStack as any[];
		undoManager.redoStack = stacks.redoStack as any[];
	}
	return undoManager;
}

function createClient( clientID: number, seed?: Uint8Array ): Client {
	const doc = new Y.Doc();
	doc.clientID = clientID;
	if ( seed ) {
		Y.applyUpdate( doc, seed );
	}
	return { doc, undoManager: createUndoManager( doc ) };
}

function sync( a: Y.Doc, b: Y.Doc ) {
	Y.applyUpdate(
		b,
		Y.encodeStateAsUpdate( a, Y.encodeStateVector( b ) ),
		'remote'
	);
	Y.applyUpdate(
		a,
		Y.encodeStateAsUpdate( b, Y.encodeStateVector( a ) ),
		'remote'
	);
}

function syncAll( clients: Client[] ) {
	for ( const a of clients ) {
		for ( const b of clients ) {
			if ( a !== b ) {
				sync( a.doc, b.doc );
			}
		}
	}
}

/**
 * Replace every client's document with a rebuilt one, moving its undo
 * history. The new client IDs keep the order of the old ones, because Yjs
 * orders concurrent insertions by client ID.
 *
 * @param clients The clients, which must be in sync.
 * @param limit   How many undo levels to keep.
 */
function rotate( clients: Client[], limit: number ) {
	const update = rebuildCrdtDoc( clients[ 0 ].doc );
	return clients.map( ( { doc, undoManager } ) => {
		const newDoc = new Y.Doc();
		newDoc.clientID = doc.clientID + 1000;
		Y.applyUpdateV2( newDoc, update );
		const stacks = migrateUndoStacks(
			doc.getMap( 'document' ),
			{
				undoStack: undoManager.undoStack,
				redoStack: undoManager.redoStack,
			},
			newDoc.getMap( 'document' ),
			limit
		);
		doc.destroy();
		return {
			doc: newDoc,
			undoManager: createUndoManager( newDoc, stacks ),
		};
	} );
}

function createSeed(): Uint8Array {
	const doc = new Y.Doc();
	doc.clientID = 1;
	const blocks = new Y.Array< Y.Map< unknown > >();
	doc.getMap( 'document' ).set( 'blocks', blocks );
	doc.getMap( 'document' ).set( 'title', new Y.Text( 'Title' ) );
	for ( const content of [ 'First line', 'Second line', 'Third line' ] ) {
		blocks.push( [ createBlock( content ) ] );
	}
	return Y.encodeStateAsUpdate( doc );
}

function createBlock( content: string ) {
	return new Y.Map< unknown >( [
		[ 'content', new Y.Text( content ) ],
		[ 'align', 'left' ],
	] );
}

const blocksOf = ( doc: Y.Doc ) =>
	doc.getMap( 'document' ).get( 'blocks' ) as Y.Array< Y.Map< any > >;

/**
 * A small deterministic random number generator.
 *
 * @param seed The seed.
 */
function createRandom( seed: number ) {
	let state = seed;
	return ( max: number ) => {
		state = ( state * 1103515245 + 12345 ) % 2147483648;
		return Math.floor( ( state / 2147483648 ) * max );
	};
}

type Operation = ( clients: Client[] ) => void;

/**
 * Picks an operation from the state of a client. The operation is applied to
 * both worlds, so it refers to content by index only.
 *
 * @param random  The random number generator.
 * @param clients The clients of the world the choice is made in.
 */
function pickOperation(
	random: ReturnType< typeof createRandom >,
	clients: Client[]
): Operation {
	const index = random( clients.length );
	const length = blocksOf( clients[ index ].doc ).length;
	const kind = random( 100 );
	const transact = (
		clientsToEdit: Client[],
		edit: ( doc: Y.Doc ) => void
	) =>
		clientsToEdit[ index ].doc.transact(
			() => edit( clientsToEdit[ index ].doc ),
			ORIGIN
		);

	if ( kind < 10 ) {
		const other = random( clients.length );
		return ( world ) => sync( world[ index ].doc, world[ other ].doc );
	}
	if ( kind < 22 ) {
		return ( world ) => world[ index ].undoManager.undo();
	}
	if ( kind < 30 ) {
		return ( world ) => world[ index ].undoManager.redo();
	}
	if ( kind < 36 || 0 === length ) {
		const at = random( length + 1 );
		const content = `New ${ random( 100 ) }`;
		return ( world ) =>
			transact( world, ( doc ) =>
				blocksOf( doc ).insert( at, [ createBlock( content ) ] )
			);
	}
	const blockIndex = random( length );
	if ( kind < 42 ) {
		return ( world ) =>
			transact( world, ( doc ) => blocksOf( doc ).delete( blockIndex ) );
	}
	if ( kind < 52 ) {
		const align = [ 'left', 'center', 'right' ][ random( 3 ) ];
		return ( world ) =>
			transact( world, ( doc ) =>
				blocksOf( doc ).get( blockIndex ).set( 'align', align )
			);
	}
	const text = blocksOf( clients[ index ].doc )
		.get( blockIndex )
		.get( 'content' ) as Y.Text;
	if ( kind < 75 || 0 === text.length ) {
		const at = random( text.length + 1 );
		const insert = 'abcdefgh'.slice( 0, 1 + random( 4 ) );
		return ( world ) =>
			transact( world, ( doc ) =>
				blocksOf( doc )
					.get( blockIndex )
					.get( 'content' )
					.insert( at, insert )
			);
	}
	const at = random( text.length );
	const count = 1 + random( Math.min( 4, text.length - at ) );
	return ( world ) =>
		transact( world, ( doc ) =>
			blocksOf( doc )
				.get( blockIndex )
				.get( 'content' )
				.delete( at, count )
		);
}

const stateOf = ( clients: Client[] ) =>
	JSON.stringify( clients.map( ( { doc } ) => doc.getMap( 'document' ) ) );

/**
 * Runs the same operations in a world that rotates its documents and in one
 * that only cuts its undo stacks, and reports whether they stayed the same.
 *
 * @param seed  The seed of the run.
 * @param limit How many undo levels to keep.
 */
function runRandomly( seed: number, limit: number ) {
	// Used in every step, before and after the early returns.
	// eslint-disable-next-line @wordpress/no-unused-vars-before-return
	const random = createRandom( seed );
	const update = createSeed();
	let rotated = [ 2, 3, 4 ].map( ( id ) => createClient( id, update ) );
	const plain = [ 2, 3, 4 ].map( ( id ) => createClient( id, update ) );
	let matched = true;

	for ( let step = 0; step < 120 && matched; step++ ) {
		if ( 60 === step ) {
			syncAll( rotated );
			syncAll( plain );
			// Yjs itself sometimes leaves peers with the same state vector
			// and different content after concurrent undo and redo. The
			// history of such a peer must not move.
			const states = rotated.map( ( { doc } ) =>
				JSON.stringify( doc.getMap( 'document' ) )
			);
			if ( states.some( ( state ) => state !== states[ 0 ] ) ) {
				let refused = false;
				try {
					rotate( rotated, limit );
				} catch ( error ) {
					refused = error instanceof UndoHistoryMismatchError;
				}
				return { diverged: true, refused };
			}
			rotated = rotate( rotated, limit );
			// Each peer sends its tombstones when it connects again.
			syncAll( rotated );
			plain.forEach( ( { undoManager } ) => {
				undoManager.undoStack = undoManager.undoStack.slice( -limit );
			} );
		}
		const operation = pickOperation( random, rotated );
		// Yjs itself sometimes throws in an undo or redo that follows items
		// it garbage collected. Such a run says nothing about the rotation.
		try {
			operation( plain );
		} catch {
			return { yjsThrew: true };
		}
		operation( rotated );
		matched = stateOf( rotated ) === stateOf( plain );
	}

	syncAll( rotated );
	syncAll( plain );
	const states = rotated.map( ( { doc } ) =>
		JSON.stringify( doc.getMap( 'document' ) )
	);
	const plainStates = plain.map( ( { doc } ) =>
		JSON.stringify( doc.getMap( 'document' ) )
	);
	return {
		matched: matched && stateOf( rotated ) === stateOf( plain ),
		converged: states.every( ( state ) => state === states[ 0 ] ),
		plainConverged: plainStates.every(
			( state ) => state === plainStates[ 0 ]
		),
		pending: rotated.some(
			( { doc } ) => doc.store.pendingStructs || doc.store.pendingDs
		),
	};
}

/**
 * The deleted structs that the migration added to a rebuilt document, and
 * the length of their content.
 *
 * @param doc The rebuilt document.
 */
function tombstonesOf( doc: Y.Doc ) {
	let structs = 0;
	let length = 0;
	( doc.store.clients.get( doc.clientID ) ?? [] ).forEach( ( struct ) => {
		if ( struct instanceof Y.Item && struct.deleted ) {
			structs++;
			length += struct.length;
		}
	} );
	return { structs, length };
}

describe( 'migrateUndoStacks', () => {
	it( 'restores deleted text, blocks, and attributes in the rebuilt document', () => {
		const update = createSeed();
		let [ client ] = [ createClient( 2, update ) ];
		const edit = ( callback: ( doc: Y.Doc ) => void ) =>
			client.doc.transact( () => callback( client.doc ), ORIGIN );

		edit( ( doc ) =>
			blocksOf( doc ).get( 0 ).get( 'content' ).delete( 0, 6 )
		);
		edit( ( doc ) => blocksOf( doc ).delete( 1 ) );
		edit( ( doc ) => blocksOf( doc ).get( 1 ).set( 'align', 'right' ) );
		const before = client.doc.getMap( 'document' ).toJSON();

		[ client ] = rotate( [ client ], 50 );
		expect( client.doc.getMap( 'document' ).toJSON() ).toEqual( before );

		client.undoManager.undo();
		expect( blocksOf( client.doc ).get( 1 ).get( 'align' ) ).toBe( 'left' );
		client.undoManager.undo();
		expect( blocksOf( client.doc ).toJSON() ).toHaveLength( 3 );
		expect(
			blocksOf( client.doc ).get( 1 ).get( 'content' ).toString()
		).toBe( 'Second line' );
		client.undoManager.undo();
		expect(
			blocksOf( client.doc ).get( 0 ).get( 'content' ).toString()
		).toBe( 'First line' );
		expect( client.undoManager.undo() ).toBeNull();

		client.undoManager.redo();
		client.undoManager.redo();
		client.undoManager.redo();
		expect( client.doc.getMap( 'document' ).toJSON() ).toEqual( before );
	} );

	it( 'moves relative positions in the undo metadata to the rebuilt document', () => {
		let [ client ] = [ createClient( 2, createSeed() ) ];
		const textOf = ( doc: Y.Doc, index: number ) =>
			blocksOf( doc ).get( index ).get( 'content' ) as Y.Text;
		client.doc.transact(
			() => textOf( client.doc, 1 ).delete( 0, 7 ),
			ORIGIN
		);
		const selection = {
			start: {
				clientId: 'b',
				relativePosition: Y.createRelativePositionFromTypeIndex(
					textOf( client.doc, 1 ),
					2
				),
			},
			end: {
				clientId: 'b',
				relativePosition: Y.createRelativePositionFromTypeIndex(
					textOf( client.doc, 1 ),
					4,
					-1
				),
			},
		};
		client.undoManager.undoStack[ 0 ].meta.set( 'selectionHistory', [
			selection,
		] );

		[ client ] = rotate( [ client ], 50 );

		const [ moved ] =
			client.undoManager.undoStack[ 0 ].meta.get( 'selectionHistory' );
		const resolve = ( position: Y.RelativePosition ) => {
			const absolute = Y.createAbsolutePositionFromRelativePosition(
				position,
				client.doc
			);
			return absolute && [ absolute.type, absolute.index ];
		};
		expect( moved.start.clientId ).toBe( 'b' );
		expect( resolve( moved.start.relativePosition ) ).toEqual( [
			textOf( client.doc, 1 ),
			2,
		] );
		expect( resolve( moved.end.relativePosition ) ).toEqual( [
			textOf( client.doc, 1 ),
			4,
		] );
		// The old positions do not resolve in the rebuilt document.
		expect( resolve( selection.start.relativePosition ) ).toBeNull();
	} );

	it( 'adds no tombstones for content that a level inserted and deleted itself', () => {
		const doc = new Y.Doc();
		doc.clientID = 2;
		Y.applyUpdate( doc, createSeed() );
		// One level for all the edits, as when someone types for a while.
		const undoManager = new Y.UndoManager( doc.getMap( 'document' ), {
			captureTimeout: 60_000,
			trackedOrigins: new Set( [ ORIGIN ] ),
		} );
		const content = blocksOf( doc ).get( 0 ).get( 'content' ) as Y.Text;
		for ( let round = 0; round < 50; round++ ) {
			doc.transact( () => {
				content.delete( 0, content.length );
				content.insert( 0, `Version ${ round }` );
			}, ORIGIN );
		}
		expect( undoManager.undoStack ).toHaveLength( 1 );

		const newDoc = new Y.Doc();
		newDoc.clientID = 1002;
		Y.applyUpdateV2( newDoc, rebuildCrdtDoc( doc ) );
		const stacks = migrateUndoStacks(
			doc.getMap( 'document' ),
			{
				undoStack: undoManager.undoStack,
				redoStack: undoManager.redoStack,
			},
			newDoc.getMap( 'document' ),
			50
		);
		// Undo restores only the text from before the level.
		expect( tombstonesOf( newDoc ) ).toEqual( {
			structs: 1,
			length: 'First line'.length,
		} );

		const migrated = createUndoManager( newDoc, stacks );
		migrated.undo();
		expect( blocksOf( newDoc ).get( 0 ).get( 'content' ).toString() ).toBe(
			'First line'
		);
		migrated.redo();
		expect( blocksOf( newDoc ).get( 0 ).get( 'content' ).toString() ).toBe(
			'Version 49'
		);
	} );

	it( 'adds tombstones for the part of a struct that an earlier level inserted', () => {
		const doc = new Y.Doc();
		doc.clientID = 2;
		Y.applyUpdate( doc, createSeed() );
		const undoManager = new Y.UndoManager( doc.getMap( 'document' ), {
			captureTimeout: 60_000,
			trackedOrigins: new Set( [ ORIGIN ] ),
		} );
		const title = doc.getMap( 'document' ).get( 'title' ) as Y.Text;
		doc.transact( () => title.insert( 5, 'ab' ), ORIGIN );
		undoManager.stopCapturing();
		// Yjs merges 'ab' and 'c' into one struct, which the second level
		// deletes.
		doc.transact( () => title.insert( 7, 'c' ), ORIGIN );
		doc.transact( () => title.delete( 5, 3 ), ORIGIN );
		expect( undoManager.undoStack ).toHaveLength( 2 );

		const [ client ] = rotate( [ { doc, undoManager } ], 50 );
		expect( tombstonesOf( client.doc ).length ).toBe( 'ab'.length );
		const titleOf = () =>
			(
				client.doc.getMap( 'document' ).get( 'title' ) as Y.Text
			 ).toString();
		client.undoManager.undo();
		expect( titleOf() ).toBe( 'Titleab' );
		client.undoManager.undo();
		expect( titleOf() ).toBe( 'Title' );
		client.undoManager.redo();
		client.undoManager.redo();
		expect( titleOf() ).toBe( 'Title' );
	} );

	it( 'refuses to move the undo history of text formatting', () => {
		const client = createClient( 2, createSeed() );
		client.doc.transact(
			() =>
				(
					blocksOf( client.doc ).get( 0 ).get( 'content' ) as Y.Text
				 ).format( 0, 5, { bold: true } ),
			ORIGIN
		);
		expect( () => rotate( [ client ], 50 ) ).toThrow(
			UndoHistoryMismatchError
		);
	} );

	it( 'matches plain Yjs undo in random runs with three clients', () => {
		// Seeds 1 to 300 by default. Set ROTATION_FUZZ_RUNS for a longer run.
		const runs = Number( process.env.ROTATION_FUZZ_RUNS ) || 300;
		const results = Array.from( { length: runs }, ( _, seed ) =>
			runRandomly( seed + 1, 50 )
		);
		const rotatedRuns = results.filter( ( result ) => 'matched' in result );
		const diverged = results.filter( ( result ) => 'diverged' in result );
		const count = (
			key: 'matched' | 'converged' | 'plainConverged' | 'pending'
		) =>
			rotatedRuns.filter(
				( result ) => 'matched' in result && result[ key ]
			).length;
		const summary = {
			runs,
			plainYjsThrew: results.filter( ( result ) => 'yjsThrew' in result )
				.length,
			divergedBeforeRotation: diverged.length,
			refused: diverged.filter(
				( result ) => 'refused' in result && result.refused
			).length,
			matched: count( 'matched' ),
			converged: count( 'converged' ),
			// Yjs alone leaves peers with different content in some runs.
			plainDiverged: rotatedRuns.length - count( 'plainConverged' ),
			divergedOnlyWithRotation: rotatedRuns.filter(
				( result ) =>
					'matched' in result &&
					! result.converged &&
					result.plainConverged
			).length,
			pending: count( 'pending' ),
		};
		if ( process.env.ROTATION_FUZZ_RUNS ) {
			process.stdout.write(
				`Rotation fuzz: ${ JSON.stringify( summary ) }\n`
			);
		}

		expect( summary ).toMatchObject( {
			refused: summary.divergedBeforeRotation,
			divergedOnlyWithRotation: 0,
			pending: 0,
		} );
		// The rest differ in the order of content that two peers restore or
		// insert at the same place, which Yjs orders by client ID.
		expect( summary.matched ).toBeGreaterThanOrEqual(
			0.95 * rotatedRuns.length
		);
	} );
} );
