import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Awareness, Y, LOCAL_EDITOR_ORIGIN } from '@wordpress/sync';
import { createSyncManager } from '../../../../sync/src/manager';
import { getProviderCreators } from '../../../../sync/src/providers';
import type {
	DocumentRotation,
	ObjectData,
	ProviderCreator,
	SyncConfig,
} from '../../../../sync/src/types';
import { serializeCrdtDoc } from '../../../../sync/src/utils';
import { rebuildCrdtDoc } from '../../../../sync/src/rebuild-doc';
import { createHttpPollingProvider } from '../../../../sync/src/providers/http-polling/http-polling-provider';
import { applyPostChangesToCRDTDoc, getPostChangesFromCRDTDoc } from '../crdt';
import type { Block } from '../crdt-blocks';
import type { Post } from '../../entity-types';

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => {
	const blockTypes = [
		{
			name: 'core/paragraph',
			attributes: {
				content: { type: 'rich-text' },
				align: { type: 'string' },
			},
		},
	];
	return {
		...( await importOriginal() ),
		getBlockTypes: ( () =>
			blockTypes ) as unknown as typeof import( '@wordpress/blocks' ).getBlockTypes,
		getBlockType: ( ( name: string ) =>
			blockTypes.find(
				( blockType ) => blockType.name === name
			) ) as unknown as typeof import( '@wordpress/blocks' ).getBlockType,
	};
} );

vi.mock( import( '../../../../sync/src/providers' ), () => ( {
	getProviderCreators: vi.fn(),
} ) );

// A fault to inject into the undo history move, after it ran.
const migrationFault = vi.hoisted( () => ( {
	current: null as null | ( ( newRecordMap: any ) => void ),
} ) );

vi.mock(
	import( '../../../../sync/src/undo-history-migration' ),
	async ( importOriginal ) => {
		const original = await importOriginal();
		return {
			...original,
			migrateUndoStacks: ( ( ...args ) => {
				const stacks = original.migrateUndoStacks( ...args );
				migrationFault.current?.( args[ 2 ] );
				return stacks;
			} ) as typeof original.migrateUndoStacks,
		};
	}
);

// The HTTP polling provider must never reach a server in these tests.
vi.mock(
	import( '@wordpress/api-fetch' ),
	() =>
		( {
			default: vi.fn( () => new Promise( () => {} ) ),
		} ) as any
);

const generationOf = ( doc: Y.Doc ): number =>
	( doc.getMap( 'state' ).get( 'generation' ) as number ) ?? 0;

/**
 * An in-memory server. Documents of different generations never sync, which
 * is the rule a real server has to enforce.
 * @param root0
 * @param root0.supportsDocumentRotation
 */
/**
 * Documents that the relay does not send updates to, as a server does not
 * send updates to a tab that it asked to hold.
 */
const unreachable = new Set< Y.Doc >();

/** Documents that changes from the sync config are not applied to. */
const unwritable = new Set< Y.Doc >();

/** While set, a new provider connects only when this settles. */
let providerGate: Promise< void > | null = null;

function createRelay( { supportsDocumentRotation = true } = {} ) {
	const docs = new Set< Y.Doc >();
	const peersOf = ( doc: Y.Doc ) =>
		Array.from( docs ).filter(
			( other ) =>
				other !== doc && generationOf( other ) === generationOf( doc )
		);

	return (
		onJoin: (
			doc: Y.Doc,
			rotation: DocumentRotation,
			awareness?: Awareness
		) => void
	) => {
		const creator: ProviderCreator = async ( {
			ydoc,
			awareness,
			flushLocalUpdates,
			documentRotation,
		} ) => {
			await providerGate;
			const flushers = ( ydoc as any ).meta;
			flushers.set( 'flush', flushLocalUpdates );

			const receive = ( target: Y.Doc, update: Uint8Array ) => {
				( target as any ).meta.get( 'flush' )();
				Y.applyUpdate( target, update, 'relay' );
			};
			const send = ( update: Uint8Array, origin: unknown ) => {
				if ( origin !== 'relay' ) {
					peersOf( ydoc )
						.filter( ( peer ) => ! unreachable.has( peer ) )
						.forEach( ( peer ) => receive( peer, update ) );
				}
			};

			docs.add( ydoc );
			peersOf( ydoc ).forEach( ( peer ) => {
				receive( ydoc, Y.encodeStateAsUpdate( peer ) );
				receive( peer, Y.encodeStateAsUpdate( ydoc ) );
			} );
			ydoc.on( 'update', send );
			onJoin(
				ydoc,
				documentRotation!,
				awareness as Awareness | undefined
			);

			return {
				on: vi.fn(),
				supportsDeferredUpdates: true,
				supportsDocumentRotation,
				destroy: () => {
					ydoc.off( 'update', send );
					docs.delete( ydoc );
				},
			};
		};
		return creator;
	};
}

const syncedProperties = new Set( [ 'blocks', 'title' ] );
const paragraph = (
	clientId: string,
	content: string,
	attributes: Record< string, unknown > = {}
): Block => ( {
	clientId,
	name: 'core/paragraph',
	attributes: { ...attributes, content },
	innerBlocks: [],
} );

const alignOf = ( doc: Y.Doc, index: number ): unknown =>
	( doc.getMap( 'document' ).get( 'blocks' ) as Y.Array< any > )
		.get( index )
		.get( 'attributes' )
		.get( 'align' );

const contentsOf = ( doc: Y.Doc ): string[] =>
	( doc.getMap( 'document' ).get( 'blocks' ) as Y.Array< any > )
		.toArray()
		.map( ( block ) => block.get( 'attributes' ).get( 'content' ) + '' );

describe( 'replacing the CRDT document of a synced post', () => {
	let join: ReturnType< typeof createRelay >;
	const managers: ReturnType< typeof createSyncManager >[] = [];

	// Whether tabs have an awareness.
	let withAwareness = false;

	beforeEach( () => {
		join = createRelay();
		withAwareness = false;
	} );

	afterEach( () => {
		unreachable.clear();
		unwritable.clear();
		providerGate = null;
		migrationFault.current = null;
		managers.splice( 0 ).forEach( ( manager ) => manager.unloadAll() );
		vi.clearAllMocks();
	} );

	const initialBlocks = [
		paragraph( 'a', 'First line' ),
		paragraph( 'b', 'Second line' ),
	];

	function createSeed(): string {
		const seed = new Y.Doc();
		applyPostChangesToCRDTDoc(
			seed,
			{ blocks: initialBlocks, title: 'Title' } as any,
			syncedProperties
		);
		return serializeCrdtDoc( seed );
	}

	async function openTab(
		seed: string,
		rotationUndoLimit?: number,
		recordBlocks: Block[] = initialBlocks
	) {
		const tab = {
			doc: undefined as unknown as Y.Doc,
			awareness: undefined as Awareness | undefined,
			rotation: undefined as unknown as DocumentRotation,
			record: {
				id: 123,
				meta: {},
				title: 'Title',
				blocks: recordBlocks,
			} as ObjectData,
			// While set, the next read of the record waits for it.
			recordGate: null as Promise< void > | null,
		};
		const creator = join( ( doc, rotation, awareness ) => {
			tab.doc = doc;
			tab.rotation = rotation;
			tab.awareness = awareness;
		} );
		vi.mocked( getProviderCreators ).mockReturnValue( [ creator ] );
		const config: SyncConfig = {
			applyChangesToCRDTDoc: ( doc, changes ) => {
				if ( ! unwritable.has( doc ) ) {
					applyPostChangesToCRDTDoc( doc, changes, syncedProperties );
				}
			},
			getChangesFromCRDTDoc: ( doc, record ) =>
				getPostChangesFromCRDTDoc(
					doc,
					record as Post,
					syncedProperties
				),
			getPersistedCRDTDoc: () => seed,
			createAwareness: withAwareness
				? ( doc ) => new Awareness( doc )
				: undefined,
		};
		const manager = createSyncManager( false, { rotationUndoLimit } );
		managers.push( manager );
		const persistCRDTDoc = vi.fn();
		const editRecord = vi.fn( ( changes: Partial< ObjectData > ) =>
			Object.assign( tab.record, changes )
		);
		await manager.load( config, 'post', '123', tab.record, {
			addUndoMeta: vi.fn(),
			editRecord,
			getEditedRecord: async () => {
				const gate = tab.recordGate;
				tab.recordGate = null;
				await gate;
				return tab.record;
			},
			onStatusChange: vi.fn(),
			persistCRDTDoc,
			refetchRecord: async () => {},
			restoreUndoMeta: vi.fn(),
		} );

		// Edit one paragraph as the editor does, which is to send every block.
		const type = ( index: number, content: string ) => {
			const blocks = ( tab.record.blocks as Block[] ).map(
				( block, i ) =>
					i === index
						? paragraph(
								block.clientId!,
								content,
								block.attributes
							)
						: block
			);
			tab.record.blocks = blocks;
			manager.update(
				'post',
				'123',
				{ blocks } as any,
				LOCAL_EDITOR_ORIGIN
			);
		};

		// Replace all blocks, as the editor does for a structural change.
		const setBlocks = ( blocks: Block[] ) => {
			tab.record.blocks = blocks;
			manager.update(
				'post',
				'123',
				{ blocks } as any,
				LOCAL_EDITOR_ORIGIN
			);
		};

		// Edit the content of one paragraph, starting from what the tab
		// shows now.
		const edit = ( index: number, change: ( content: string ) => string ) =>
			type(
				index,
				change(
					( tab.record.blocks as Block[] )[ index ].attributes
						.content + ''
				)
			);

		// Each call is one undo level.
		const level = ( change: () => void ) => {
			change();
			manager.undoManager.stopCapturing();
		};
		const undo = () => manager.undoManager.undo( 'post', '123' );
		const redo = () => manager.undoManager.redo( 'post', '123' );

		// The provider registry is shared by this test's managers, so select
		// this tab's provider while its replacement loads.
		const replace = async ( update: Uint8Array, missed?: Uint8Array ) => {
			vi.mocked( getProviderCreators ).mockReturnValue( [ creator ] );
			await tab.rotation.replace( update, missed );
		};

		return Object.assign( tab, {
			manager,
			editRecord,
			persistCRDTDoc,
			type,
			edit,
			setBlocks,
			level,
			undo,
			redo,
			replace,
		} );
	}

	const settle = () => new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

	async function openTabs( count: number, rotationUndoLimit?: number ) {
		const seed = createSeed();
		const tabs = [];
		for ( let i = 0; i < count; i++ ) {
			tabs.push( await openTab( seed, rotationUndoLimit ) );
		}
		await settle();
		return tabs;
	}

	async function openTwoTabs( rotationUndoLimit?: number ) {
		const [ first, second ] = await openTabs( 2, rotationUndoLimit );
		return [ first, second ] as const;
	}

	type Tab = Awaited< ReturnType< typeof openTab > >;

	// Every tab holds, one tab rebuilds, and every tab moves to the rebuilt
	// document.
	async function rotate( tabs: Tab[], whileHolding?: () => void ) {
		tabs.forEach( ( tab ) => tab.rotation.hold() );
		whileHolding?.();
		const update = tabs[ 0 ].rotation.rebuild();
		for ( const tab of tabs ) {
			await tab.replace( update );
		}
		await settle();
	}

	it( 'does not revert edits when the hold reaches each tab at a different time', async () => {
		// Each seed gives each tab a different moment at which it learns
		// of the hold, and a different order of typing.
		for ( let seedValue = 1; seedValue <= 20; seedValue++ ) {
			let seed = seedValue;
			const random = ( range: number ) => {
				seed = ( seed * 1103515245 + 12345 ) % 2147483648;
				return seed % range;
			};
			const tabs = await openTabs( 3, 0 );
			const [ leader, ...others ] = tabs;
			leader.setBlocks( [
				paragraph( 'a', 'P0' ),
				paragraph( 'b', 'P1' ),
				paragraph( 'c', 'P2' ),
			] );
			await settle();
			// Each tab types in its own paragraph, with a turn of the event
			// loop after each keystroke, as in the editor.
			const typed = [ 0, 0, 0 ];
			const typeOne = async ( index: number ) => {
				tabs[ index ].edit(
					index,
					( content ) => `${ content } t${ typed[ index ]++ }`
				);
				await settle();
			};
			for ( let round = 0; round < 5; round++ ) {
				for ( let index = 0; index < 3; index++ ) {
					await typeOne( index );
				}
			}

			// The server sends `hold` and stops sending to the other tabs.
			// The leader still gets every update.
			const missedFrom = new Map(
				others.map( ( tab ) => {
					unreachable.add( tab.doc );
					return [ tab, Y.encodeStateVector( leader.doc ) ];
				} )
			);
			const holdAt = others.map( () => random( 6 ) );
			leader.rotation.hold();
			for ( let step = 0; step < 12; step++ ) {
				others.forEach( ( tab, index ) => {
					if ( step === holdAt[ index ] ) {
						tab.rotation.hold();
					}
				} );
				await typeOne( random( 3 ) );
			}

			const update = leader.rotation.rebuild();
			const missed = new Map(
				others.map( ( tab ) => [
					tab,
					Y.encodeStateAsUpdate( leader.doc, missedFrom.get( tab ) ),
				] )
			);
			await leader.replace( update );
			for ( const tab of others ) {
				await tab.replace( update, missed.get( tab ) );
			}
			await settle();

			const expected = typed.map( ( count, index ) =>
				[
					`P${ index }`,
					...Array.from( { length: count }, ( _, t ) => `t${ t }` ),
				].join( ' ' )
			);
			tabs.forEach( ( tab ) =>
				expect( contentsOf( tab.doc ), `seed ${ seedValue }` ).toEqual(
					expected
				)
			);
			unreachable.clear();
			managers.splice( 0 ).forEach( ( manager ) => manager.unloadAll() );
		}
	} );

	it( 'keeps edits that both tabs made while holding', async () => {
		// Typing within the capture timeout makes one undo level, which would
		// keep the tombstones of every keystroke.
		const [ first, second ] = await openTwoTabs( 0 );
		for ( let i = 0; i < 200; i++ ) {
			first.type( 0, i % 2 ? 'First line' : 'Rewritten' );
		}
		await settle();
		const oldSize = Y.encodeStateAsUpdate( first.doc ).byteLength;

		first.persistCRDTDoc.mockClear();
		second.persistCRDTDoc.mockClear();
		first.rotation.hold();
		second.rotation.hold();
		first.type( 0, 'First line, edited' );
		second.type( 1, 'Second line, edited' );
		const update = first.rotation.rebuild();
		await first.replace( update );
		await second.replace( update );
		await settle();

		const expected = [ 'First line, edited', 'Second line, edited' ];
		expect( contentsOf( first.doc ) ).toEqual( expected );
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect( generationOf( first.doc ) ).toBe( 1 );
		// The persisted document must keep matching the saved record, or a
		// peer that loads the post writes the saved record over these edits.
		expect( first.persistCRDTDoc ).not.toHaveBeenCalled();
		expect( second.persistCRDTDoc ).not.toHaveBeenCalled();
		expect( Y.encodeStateAsUpdate( first.doc ).byteLength ).toBeLessThan(
			oldSize / 2
		);
		expect(
			( second.record.blocks as Block[] ).map(
				( block ) => block.attributes.content + ''
			)
		).toEqual( expected );
	} );

	it( 'merges held edits to the same paragraph', async () => {
		const [ first, second ] = await openTwoTabs();

		first.rotation.hold();
		second.rotation.hold();
		first.type( 0, 'Start: First line' );
		second.type( 0, 'First line :end' );
		const update = first.rotation.rebuild();
		await first.replace( update );
		await second.replace( update );
		await settle();

		expect( contentsOf( first.doc ) ).toEqual( [
			'Start: First line :end',
			'Second line',
		] );
		expect( contentsOf( second.doc ) ).toEqual( contentsOf( first.doc ) );
	} );

	it( 'does not revert a remote edit that arrives while holding', async () => {
		const [ first, second ] = await openTwoTabs();

		first.rotation.hold();
		first.type( 0, 'First line, edited' );
		// The second tab is not holding yet, so this reaches the first tab.
		second.type( 1, 'Second line, edited' );
		await settle();
		second.rotation.hold();
		const update = second.rotation.rebuild();
		await first.replace( update );
		await second.replace( update );
		await settle();

		const expected = [ 'First line, edited', 'Second line, edited' ];
		expect( contentsOf( first.doc ) ).toEqual( expected );
		expect( contentsOf( second.doc ) ).toEqual( expected );
	} );

	it( 'does not revert edits that the server got after the hold, when the document is replaced', async () => {
		const [ first, second ] = await openTwoTabs();

		// The server asks the second tab to hold, and sends it nothing more.
		second.rotation.hold();
		unreachable.add( second.doc );
		const missedFrom = Y.encodeStateVector( second.doc );
		// An edit that was on its way to the server reaches the room.
		first.type( 1, 'Second line, edited' );
		first.rotation.hold();
		// The second tab types in both paragraphs, from what it shows.
		second.edit( 0, ( content ) => `${ content }, typed` );
		second.edit( 1, ( content ) => `> ${ content }` );

		const update = first.rotation.rebuild();
		// With the replacement, the server sends what the tab missed.
		const missed = Y.encodeStateAsUpdate( first.doc, missedFrom );
		await first.replace( update );
		second.editRecord.mockClear();
		await second.replace( update, missed );
		await settle();

		const expected = [ 'First line, typed', '> Second line, edited' ];
		// The editor never shows content without the held edits.
		second.editRecord.mock.calls.forEach( ( [ changes ] ) =>
			expect(
				( changes.blocks as Block[] | undefined )?.map(
					( block ) => block.attributes.content + ''
				) ?? expected
			).toEqual( expected )
		);
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect( contentsOf( first.doc ) ).toEqual( expected );
		expect(
			( second.record.blocks as Block[] ).map(
				( block ) => block.attributes.content + ''
			)
		).toEqual( expected );
		// Only the held edits are the tab's own, so an undo keeps the update
		// it missed.
		second.undo();
		await settle();
		expect( contentsOf( first.doc ) ).toEqual( [
			'First line',
			'Second line, edited',
		] );
	} );

	it( 'shows the updates that a tab missed before its new provider connects', async () => {
		const [ first, second ] = await openTwoTabs();
		second.rotation.hold();
		unreachable.add( second.doc );
		const missedFrom = Y.encodeStateVector( second.doc );
		first.type( 1, 'Second line, edited' );
		first.rotation.hold();
		const update = first.rotation.rebuild();
		const missed = Y.encodeStateAsUpdate( first.doc, missedFrom );
		await first.replace( update );

		let connect = () => {};
		providerGate = new Promise( ( resolve ) => ( connect = resolve ) );
		const replacing = second.replace( update, missed );
		await settle();
		// The tab types while its new provider connects.
		second.edit( 0, ( content ) => `${ content }, typed` );
		connect();
		await replacing;
		await settle();

		const expected = [ 'First line, typed', 'Second line, edited' ];
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect( contentsOf( first.doc ) ).toEqual( expected );
	} );

	it( 'does not give the editor the old document when a refresh of it ends after the replace', async () => {
		const [ first, second ] = await openTwoTabs();
		second.rotation.hold();
		unreachable.add( second.doc );
		const missedFrom = Y.encodeStateVector( second.doc );
		first.type( 1, 'Second line, edited' );
		first.rotation.hold();
		const update = first.rotation.rebuild();
		const missed = Y.encodeStateAsUpdate( first.doc, missedFrom );
		await first.replace( update );

		// An update reaches the old document just before the replacement,
		// as a provider applies it, and the editor's refresh from that
		// document is slow.
		let read = () => {};
		second.recordGate = new Promise( ( resolve ) => ( read = resolve ) );
		( second.doc as any ).meta.get( 'flush' )();
		Y.applyUpdate( second.doc, missed, 'relay' );
		await second.replace( update, missed );
		await settle();
		// The tab types on the new document before that refresh ends.
		second.edit( 0, ( content ) => `${ content }, typed` );
		read();
		await settle();

		const expected = [ 'First line, typed', 'Second line, edited' ];
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect(
			( second.record.blocks as Block[] ).map(
				( block ) => block.attributes.content + ''
			)
		).toEqual( expected );
	} );

	it( 'does not revert edits that a stale tab missed when it replays its held edits', async () => {
		const [ first, second ] = await openTwoTabs();

		// The second tab's connection drops, and the first tab rotates
		// alone, then edits the new document.
		unreachable.add( second.doc );
		first.rotation.hold();
		await first.replace( first.rotation.rebuild() );
		await settle();
		first.type( 1, 'Second line, edited' );
		( first.doc as any ).meta.get( 'flush' )();

		// The second tab comes back as a stale client. The server asks it
		// to hold, and sends it the current document, without the updates
		// it missed: those belong to the new document.
		second.rotation.hold();
		second.edit( 0, ( content ) => `${ content }, typed` );
		second.edit( 1, ( content ) => `> ${ content }` );
		await second.replace( Y.encodeStateAsUpdateV2( first.doc ) );
		await settle();

		const expected = [ 'First line, typed', '> Second line, edited' ];
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect( contentsOf( first.doc ) ).toEqual( expected );
		expect(
			( second.record.blocks as Block[] ).map(
				( block ) => block.attributes.content + ''
			)
		).toEqual( expected );
	} );

	it( 'applies held edits to the current document on release', async () => {
		const [ first, second ] = await openTwoTabs();

		first.rotation.hold();
		first.type( 0, 'First line, edited' );
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line' );
		first.rotation.release();

		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, edited' );
		expect( generationOf( first.doc ) ).toBe( 0 );
	} );

	it( 'keeps held edits out of the document when the editor stops capturing', async () => {
		const [ first, second ] = await openTwoTabs();

		first.rotation.hold();
		first.level( () => first.type( 0, 'First line, edited' ) );
		first.manager.undoManager.clearRedo();
		expect( first.manager.getEntitySnapshot( 'post', '123' ) ).toBeTruthy();
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line' );
		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line' );

		first.rotation.release();
		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, edited' );
	} );

	it( 'keeps the undo history of a stale tab that the others edited past', async () => {
		const [ first, second ] = await openTwoTabs();
		second.level( () => second.type( 0, 'First line, one' ) );
		second.level( () => second.type( 0, 'First line, two' ) );
		await settle();

		// The second tab's connection drops, and the first tab rotates
		// alone, then edits the new document.
		unreachable.add( second.doc );
		first.rotation.hold();
		await first.replace( first.rotation.rebuild() );
		await settle();
		first.type( 1, 'Second line, edited' );

		// The second tab undoes a level. The server carries the undo into
		// the new document.
		expect( second.undo() ).toBe( true );
		await settle();
		first.type( 0, 'First line, one' );
		( first.doc as any ).meta.get( 'flush' )();

		// It comes back as a stale client, redoes the level while it holds,
		// and gets the current document.
		second.rotation.hold();
		expect( second.redo() ).toBe( true );
		await second.replace( Y.encodeStateAsUpdateV2( first.doc ) );
		await settle();

		expect( contentsOf( second.doc ) ).toEqual( [
			'First line, two',
			'Second line, edited',
		] );
		expect( contentsOf( first.doc ) ).toEqual( contentsOf( second.doc ) );

		// Its undo moves only its own levels, never the first tab's edit.
		expect( second.undo() ).toBe( true );
		await settle();
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line, one' );
		second.undo();
		second.undo();
		await settle();
		expect( contentsOf( first.doc ) ).toEqual( [
			'First line',
			'Second line, edited',
		] );
		expect( contentsOf( second.doc ) ).toEqual( contentsOf( first.doc ) );
	} );

	it( "keeps a stale tab's undo history when the others formatted its text", async () => {
		const [ first, second ] = await openTwoTabs();
		second.level( () => second.type( 0, 'First line, one' ) );
		second.level( () => second.type( 0, 'First line, two' ) );
		await settle();

		unreachable.add( second.doc );
		first.rotation.hold();
		await first.replace( first.rotation.rebuild() );
		await settle();
		// Bold in the stale tab's paragraph, and a link in the other one.
		first.type( 0, '<strong>First</strong> line, two' );
		first.type( 1, 'Second <a href="https://example.com">line</a>' );
		( first.doc as any ).meta.get( 'flush' )();

		second.rotation.hold();
		await second.replace( Y.encodeStateAsUpdateV2( first.doc ) );
		await settle();
		const expected = [
			'<strong>First</strong> line, two',
			'Second <a href="https://example.com">line</a>',
		];
		expect( contentsOf( second.doc ) ).toEqual( expected );

		expect( second.undo() ).toBe( true );
		await settle();
		expect( contentsOf( first.doc ) ).toEqual( [
			'<strong>First</strong> line, one',
			expected[ 1 ],
		] );
		expect( second.redo() ).toBe( true );
		await settle();
		expect( contentsOf( first.doc ) ).toEqual( expected );
		expect( contentsOf( second.doc ) ).toEqual( expected );
	} );

	it( 'replaces a stale tab without its undo history when the others added, deleted and moved blocks', async () => {
		const [ first, second ] = await openTwoTabs();
		second.level( () => second.type( 0, 'First line, one' ) );
		await settle();

		unreachable.add( second.doc );
		first.rotation.hold();
		await first.replace( first.rotation.rebuild() );
		await settle();
		// A new block before the stale tab's paragraph, which moves it, and
		// the second block deleted.
		first.setBlocks( [
			paragraph( 'c', 'A new block' ),
			paragraph( 'a', 'First line, one' ),
		] );
		( first.doc as any ).meta.get( 'flush' )();

		second.rotation.hold();
		await second.replace( Y.encodeStateAsUpdateV2( first.doc ) );
		await settle();
		const expected = [ 'A new block', 'First line, one' ];
		expect( contentsOf( second.doc ) ).toEqual( expected );

		// Its history would land on the wrong block, so it has none.
		second.undo();
		await settle();
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect( contentsOf( first.doc ) ).toEqual( expected );
	} );

	it( 'replaces a stale tab without its undo history when its document cannot catch up', async () => {
		const [ first, second ] = await openTwoTabs();
		second.level( () => second.type( 0, 'First line, one' ) );
		await settle();

		unreachable.add( second.doc );
		first.rotation.hold();
		await first.replace( first.rotation.rebuild() );
		await settle();
		first.type( 0, 'Typed first. First line, one' );
		( first.doc as any ).meta.get( 'flush' )();

		unwritable.add( second.doc );
		second.rotation.hold();
		await second.replace( Y.encodeStateAsUpdateV2( first.doc ) );
		await settle();
		const expected = [ 'Typed first. First line, one', 'Second line' ];
		expect( contentsOf( second.doc ) ).toEqual( expected );

		second.undo();
		await settle();
		expect( contentsOf( second.doc ) ).toEqual( expected );
		expect( contentsOf( first.doc ) ).toEqual( expected );
	} );

	it( 'applies undo and redo steps made while holding, in order, when the hold ends', async () => {
		const [ first, second ] = await openTwoTabs();
		first.level( () => first.type( 0, 'First line, one' ) );
		first.level( () => first.type( 0, 'First line, two' ) );

		first.rotation.hold();
		expect( first.undo() ).toBe( true );
		expect( first.undo() ).toBe( true );
		expect( first.redo() ).toBe( true );
		// The document waits for the hold to end.
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line, two' );

		first.rotation.release();
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line, one' );
		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, one' );

		// The steps apply once, even when the hold ends again.
		first.rotation.release();
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line, one' );
		expect( first.redo() ).toBe( true );
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line, two' );
	} );

	it( 'applies undo and redo steps made while holding after the replace, and keeps the history', async () => {
		const [ first, second ] = await openTwoTabs();
		first.level( () => first.type( 0, 'First line, one' ) );
		first.level( () => first.type( 0, 'First line, two' ) );

		// The steps come after the rebuild, so the new document does not
		// have them.
		first.rotation.hold();
		second.rotation.hold();
		const update = second.rotation.rebuild();
		first.undo();
		first.undo();
		first.redo();
		await second.replace( update );
		await first.replace( update );
		await settle();
		expect( generationOf( first.doc ) ).toBe( 1 );
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line, one' );
		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, one' );

		expect( first.redo() ).toBe( true );
		await settle();
		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, two' );
		expect( first.undo() ).toBe( true );
		expect( first.undo() ).toBe( true );
		await settle();
		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line' );
	} );

	it( "undoes and redoes a tab's own edits after the swap", async () => {
		const [ first, second ] = await openTwoTabs();
		const blocksOf = () => first.record.blocks as Block[];
		const withAlign = ( align: string ) => [
			paragraph( 'a', blocksOf()[ 0 ].attributes.content + '', {
				align,
			} ),
			...blocksOf().slice( 1 ),
		];
		first.level( () =>
			first.edit( 0, ( content ) => content + ', edited' )
		);
		first.level( () => first.setBlocks( withAlign( 'left' ) ) );
		first.level( () => first.setBlocks( blocksOf().slice( 0, 1 ) ) );
		first.level( () => first.setBlocks( withAlign( 'center' ) ) );
		await settle();
		const edited = first.doc.getMap( 'document' ).toJSON();

		await rotate( [ first, second ] );
		expect( generationOf( first.doc ) ).toBe( 1 );
		expect( first.doc.getMap( 'document' ).toJSON() ).toEqual( edited );

		// A map value that was overwritten.
		expect( first.undo() ).toBe( true );
		await settle();
		expect( alignOf( first.doc, 0 ) ).toBe( 'left' );

		// A deleted block, with its content.
		expect( first.undo() ).toBe( true );
		await settle();
		expect( contentsOf( first.doc ) ).toEqual( [
			'First line, edited',
			'Second line',
		] );
		expect(
			( second.record.blocks as Block[] ).map(
				( block ) => block.clientId
			)
		).toEqual( [ 'a', 'b' ] );

		expect( first.undo() ).toBe( true );
		await settle();
		expect( alignOf( first.doc, 0 ) ).toBeUndefined();

		// Text.
		expect( first.undo() ).toBe( true );
		await settle();
		expect( contentsOf( first.doc ) ).toEqual( [
			'First line',
			'Second line',
		] );
		expect( contentsOf( second.doc ) ).toEqual( contentsOf( first.doc ) );

		for ( let i = 0; i < 4; i++ ) {
			expect( first.redo() ).toBe( true );
			await settle();
		}
		expect( first.doc.getMap( 'document' ).toJSON() ).toEqual( edited );
		expect( second.doc.getMap( 'document' ).toJSON() ).toEqual( edited );
	} );

	it( 'undoes only the changes of the undoing tab when three tabs edit one paragraph', async () => {
		const [ a, b, c ] = await openTabs( 3 );
		a.level( () => a.edit( 0, ( content ) => 'A ' + content ) );
		await settle();
		b.level( () => b.edit( 0, ( content ) => content + ' B' ) );
		await settle();
		c.level( () =>
			c.edit( 0, ( content ) => content.replace( 'line', 'line C' ) )
		);
		await settle();
		expect( contentsOf( a.doc )[ 0 ] ).toBe( 'A First line C B' );

		// Tabs that hold keep their edits out of the document until it is
		// replaced. Each held edit is a new undo level in the new document.
		await rotate( [ a, b, c ], () => {
			a.edit( 0, ( content ) => content.replace( 'First', 'First a' ) );
			b.edit( 0, ( content ) => content + '!' );
		} );
		const all = [ a, b, c ];
		all.forEach( ( tab ) =>
			expect( contentsOf( tab.doc )[ 0 ] ).toBe( 'A First a line C B!' )
		);

		// A tab that opens the post after the swap.
		const late = await openTab(
			serializeCrdtDoc( a.doc ),
			undefined,
			a.record.blocks as Block[]
		);
		await settle();
		all.push( late );
		expect( generationOf( late.doc ) ).toBe( 1 );

		const expectContent = ( content: string ) =>
			all.forEach( ( tab ) => {
				expect( contentsOf( tab.doc )[ 0 ] ).toBe( content );
				expect(
					( tab.record.blocks as Block[] )[ 0 ].attributes.content +
						''
				).toBe( content );
			} );

		expect( a.undo() ).toBe( true );
		await settle();
		expectContent( 'A First line C B!' );
		expect( a.undo() ).toBe( true );
		await settle();
		expectContent( 'First line C B!' );

		expect( c.undo() ).toBe( true );
		await settle();
		expectContent( 'First line B!' );
		expect( b.undo() ).toBe( true );
		await settle();
		expectContent( 'First line B' );
		expect( b.undo() ).toBe( true );
		await settle();
		expectContent( 'First line' );

		expect( a.redo() ).toBe( true );
		await settle();
		expectContent( 'A First line' );

		// The late tab edits and undoes too.
		late.level( () => late.edit( 0, ( content ) => content + ' late' ) );
		await settle();
		expectContent( 'A First line late' );
		expect( late.undo() ).toBe( true );
		await settle();
		expectContent( 'A First line' );
	} );

	it( 'keeps only the most recent undo levels', async () => {
		const [ tab ] = await openTabs( 1, 2 );
		for ( const step of [ ' 1', ' 2', ' 3' ] ) {
			tab.level( () => tab.edit( 0, ( content ) => content + step ) );
		}

		await rotate( [ tab ] );

		expect( tab.undo() ).toBe( true );
		await settle();
		expect( contentsOf( tab.doc )[ 0 ] ).toBe( 'First line 1 2' );
		expect( tab.undo() ).toBe( true );
		await settle();
		expect( contentsOf( tab.doc )[ 0 ] ).toBe( 'First line 1' );
		expect( tab.undo() ).toBe( false );
		await settle();
		expect( contentsOf( tab.doc )[ 0 ] ).toBe( 'First line 1' );

		// core-data still holds the dropped level, which is undone last, so
		// it is redone first, and applies nothing.
		expect( tab.redo() ).toBe( false );
		expect( tab.redo() ).toBe( true );
		await settle();
		expect( contentsOf( tab.doc )[ 0 ] ).toBe( 'First line 1 2' );
	} );

	it( 'keeps more tombstones the more undo levels it keeps', async () => {
		const sizes: Record< string, number > = {};
		for ( const limit of [ 0, 50, 300 ] ) {
			const [ first, second ] = await openTwoTabs( limit );
			for ( let i = 0; i < 400; i++ ) {
				first.level( () =>
					first.type(
						0,
						i % 2
							? `An odd revision of the first paragraph, number ${ i }`
							: `The even revision of this paragraph: ${ i }`
					)
				);
				if ( 0 === i % 20 ) {
					first.level( () =>
						first.setBlocks( [
							...( first.record.blocks as Block[] ),
							paragraph( `new-${ i }`, `Block ${ i }` ),
						] )
					);
					first.level( () =>
						first.setBlocks(
							( first.record.blocks as Block[] ).slice( 0, -1 )
						)
					);
				}
			}
			await settle();
			sizes.before = Y.encodeStateAsUpdate( first.doc ).byteLength;
			await rotate( [ first, second ] );
			sizes[ limit ] = Y.encodeStateAsUpdate( first.doc ).byteLength;

			// The oldest kept level is still there.
			for ( let i = 0; i < limit; i++ ) {
				expect( first.undo() ).toBe( true );
			}
			expect( first.undo() ).toBe( false );
			managers.splice( 0 ).forEach( ( manager ) => manager.unloadAll() );
		}

		expect( sizes[ 0 ] ).toBeLessThan( sizes.before / 20 );
		expect( sizes[ 0 ] ).toBeLessThan( sizes[ 50 ] );
		expect( sizes[ 50 ] ).toBeLessThan( sizes[ 300 ] );
		expect( sizes[ 300 ] ).toBeLessThan( sizes.before );
	} );

	it( 'keeps client IDs and awareness states, so that nobody appears to leave or join', async () => {
		withAwareness = true;
		const [ first, second ] = await openTwoTabs();
		const ids = [ first.doc.clientID, second.doc.clientID ];
		first.awareness!.setLocalState( {
			collaboratorInfo: { enteredAt: 1 },
		} );
		second.awareness!.setLocalState( {
			collaboratorInfo: { enteredAt: 2 },
		} );
		// The other tab's state, as the provider delivers it.
		first.awareness!.states.set( ids[ 1 ], {
			collaboratorInfo: { enteredAt: 2 },
		} );
		first.awareness!.meta.set( ids[ 1 ], {
			clock: 7,
			lastUpdated: Date.now(),
		} );
		const before = first.awareness!;

		await rotate( [ first, second ] );

		expect( [ first.doc.clientID, second.doc.clientID ] ).toEqual( ids );
		expect( first.awareness ).not.toBe( before );
		expect( Array.from( first.awareness!.getStates() ) ).toEqual( [
			[ ids[ 0 ], { collaboratorInfo: { enteredAt: 1 } } ],
			[ ids[ 1 ], { collaboratorInfo: { enteredAt: 2 } } ],
		] );

		// The other tab's new awareness counts from 0, so its first update
		// must replace the carried state.
		expect( first.awareness!.meta.get( ids[ 1 ] )?.clock ).toBe( 0 );
		expect( second.awareness!.meta.get( ids[ 1 ] )?.clock ).toBe( 1 );
		expect( contentsOf( first.doc ) ).toEqual( contentsOf( second.doc ) );
	} );

	describe( 'safety nets', () => {
		async function rotateAfterAnEdit() {
			const [ first, second ] = await openTwoTabs();
			first.level( () =>
				first.edit( 0, ( content ) => content + ', edited' )
			);
			await settle();
			const edited = contentsOf( first.doc );
			await rotate( [ first, second ] );
			return { first, second, edited };
		}

		it( 'rotates without undo history when the history move throws', async () => {
			migrationFault.current = () => {
				throw new Error( 'Unexpected Yjs internals' );
			};
			const { first, second, edited } = await rotateAfterAnEdit();

			expect( generationOf( first.doc ) ).toBe( 1 );
			expect( contentsOf( first.doc ) ).toEqual( edited );
			expect( contentsOf( second.doc ) ).toEqual( edited );
			expect( first.undo() ).toBe( false );

			// The tabs keep editing together.
			first.type( 1, 'Second line, after' );
			await settle();
			expect( contentsOf( second.doc )[ 1 ] ).toBe(
				'Second line, after'
			);
		} );

		it( 'rotates without undo history when the moved history changes the content', async () => {
			migrationFault.current = ( recordMap ) =>
				recordMap.doc.transact( () =>
					( recordMap.get( 'blocks' ) as Y.Array< any > ).delete( 0 )
				);
			const { first, second, edited } = await rotateAfterAnEdit();

			expect( generationOf( first.doc ) ).toBe( 1 );
			expect( contentsOf( first.doc ) ).toEqual( edited );
			expect( contentsOf( second.doc ) ).toEqual( edited );
			expect( first.undo() ).toBe( false );
		} );

		it( 'keeps the document and the hold when the replacement is not usable', async () => {
			const [ first, second ] = await openTwoTabs();
			const doc = first.doc;
			first.rotation.hold();
			first.type( 0, 'First line, held' );

			// Not a document, and the document that the tab has.
			await expect(
				first.replace( new Uint8Array( [ 1, 2, 3 ] ) )
			).rejects.toThrow();
			await expect(
				first.replace( Y.encodeStateAsUpdateV2( second.doc ) )
			).rejects.toThrow( /not another document/ );

			expect( first.doc ).toBe( doc );
			expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line' );
			first.rotation.release();
			expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, held' );
		} );
	} );

	it( 'takes an older generation from a server that lost its state', async () => {
		const [ first ] = await openTabs( 1 );
		await rotate( [ first ] );
		const older = Y.encodeStateAsUpdateV2( first.doc );
		await rotate( [ first ] );
		expect( generationOf( first.doc ) ).toBe( 2 );

		first.rotation.hold();
		await first.replace( older );
		await settle();
		expect( generationOf( first.doc ) ).toBe( 1 );
		expect( contentsOf( first.doc ) ).toEqual( [
			'First line',
			'Second line',
		] );
	} );

	describe( 'opt-in', () => {
		it( 'refuses every rotation hook when the provider did not opt in', async () => {
			join = createRelay( { supportsDocumentRotation: false } );
			const [ first, second ] = await openTwoTabs();
			const doc = first.doc;
			const update = rebuildCrdtDoc( doc );

			expect( () => first.rotation.hold() ).toThrow( /not enabled/ );
			expect( () => first.rotation.release() ).toThrow( /not enabled/ );
			expect( () => first.rotation.rebuild() ).toThrow( /not enabled/ );
			await expect( first.rotation.replace( update ) ).rejects.toThrow(
				/not enabled/
			);
			await settle();

			// Nothing is held: edits reach the same document and the peer.
			first.level( () => first.type( 0, 'First line, edited' ) );
			expect( contentsOf( second.doc )[ 0 ] ).toBe(
				'First line, edited'
			);
			expect( first.doc ).toBe( doc );
			expect( generationOf( first.doc ) ).toBe( 0 );
		} );

		it( 'refuses rotation when one of two providers did not opt in', async () => {
			let rotation: DocumentRotation | undefined;
			let ydoc: Y.Doc | undefined;
			const optedIn = join( ( doc, documentRotation ) => {
				ydoc = doc;
				rotation = documentRotation;
			} );
			const notOptedIn: ProviderCreator = async () => ( {
				on: vi.fn(),
				destroy: vi.fn(),
			} );
			vi.mocked( getProviderCreators ).mockReturnValue( [
				optedIn,
				notOptedIn,
			] );
			const manager = createSyncManager();
			managers.push( manager );
			await manager.load(
				{
					applyChangesToCRDTDoc: ( doc, changes ) =>
						applyPostChangesToCRDTDoc(
							doc,
							changes,
							syncedProperties
						),
					getChangesFromCRDTDoc: ( doc, record ) =>
						getPostChangesFromCRDTDoc(
							doc,
							record as Post,
							syncedProperties
						),
					getPersistedCRDTDoc: () => createSeed(),
				},
				'post',
				'123',
				{ id: 123, meta: {}, title: 'Title', blocks: initialBlocks },
				{
					addUndoMeta: vi.fn(),
					editRecord: vi.fn(),
					getEditedRecord: async () => ( {} ) as ObjectData,
					onStatusChange: vi.fn(),
					persistCRDTDoc: vi.fn(),
					refetchRecord: async () => {},
					restoreUndoMeta: vi.fn(),
				}
			);

			expect( () => rotation!.hold() ).toThrow( /not enabled/ );
			await expect(
				rotation!.replace( rebuildCrdtDoc( ydoc! ) )
			).rejects.toThrow( /not enabled/ );
			expect( generationOf( ydoc! ) ).toBe( 0 );
		} );

		it( 'leaves the default HTTP polling provider without rotation', async () => {
			let rotation: DocumentRotation | undefined;
			const create = createHttpPollingProvider();
			const creator: ProviderCreator = async ( options ) => {
				rotation = options.documentRotation;
				const result = await create( options );
				expect( result.supportsDocumentRotation ).toBeUndefined();
				return result;
			};
			vi.mocked( getProviderCreators ).mockReturnValue( [ creator ] );
			const manager = createSyncManager();
			managers.push( manager );
			const persistCRDTDoc = vi.fn();
			await manager.load(
				{
					applyChangesToCRDTDoc: ( doc, changes ) =>
						applyPostChangesToCRDTDoc(
							doc,
							changes,
							syncedProperties
						),
					getChangesFromCRDTDoc: ( doc, record ) =>
						getPostChangesFromCRDTDoc(
							doc,
							record as Post,
							syncedProperties
						),
					getPersistedCRDTDoc: () => createSeed(),
				},
				'post',
				'123',
				{ id: 123, meta: {}, title: 'Title', blocks: initialBlocks },
				{
					addUndoMeta: vi.fn(),
					editRecord: vi.fn(),
					getEditedRecord: async () => ( {} ) as ObjectData,
					onStatusChange: vi.fn(),
					persistCRDTDoc,
					refetchRecord: async () => {},
					restoreUndoMeta: vi.fn(),
				}
			);

			expect( () => rotation!.hold() ).toThrow( /not enabled/ );
			// Local edits go straight to the document as on trunk.
			manager.update(
				'post',
				'123',
				{ title: 'Changed' } as any,
				LOCAL_EDITOR_ORIGIN
			);
			expect( manager.getEntitySnapshot( 'post', '123' ) ).toBeTruthy();
		} );
	} );
} );
