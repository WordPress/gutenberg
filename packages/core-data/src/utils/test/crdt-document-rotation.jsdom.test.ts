import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Y, LOCAL_EDITOR_ORIGIN } from '@wordpress/sync';
import { createSyncManager } from '../../../../sync/src/manager';
import { getProviderCreators } from '../../../../sync/src/providers';
import type {
	DocumentRotation,
	ObjectData,
	ProviderCreator,
	SyncConfig,
} from '../../../../sync/src/types';
import { serializeCrdtDoc } from '../../../../sync/src/utils';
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

const generationOf = ( doc: Y.Doc ): number =>
	( doc.getMap( 'state' ).get( 'generation' ) as number ) ?? 0;

/**
 * An in-memory server. Documents of different generations never sync, which
 * is the rule a real server has to enforce.
 */
function createRelay() {
	const docs = new Set< Y.Doc >();
	const peersOf = ( doc: Y.Doc ) =>
		Array.from( docs ).filter(
			( other ) =>
				other !== doc && generationOf( other ) === generationOf( doc )
		);

	return ( onJoin: ( doc: Y.Doc, rotation: DocumentRotation ) => void ) => {
		const creator: ProviderCreator = async ( {
			ydoc,
			flushLocalUpdates,
			documentRotation,
		} ) => {
			const flushers = ( ydoc as any ).meta;
			flushers.set( 'flush', flushLocalUpdates );

			const receive = ( target: Y.Doc, update: Uint8Array ) => {
				( target as any ).meta.get( 'flush' )();
				Y.applyUpdate( target, update, 'relay' );
			};
			const send = ( update: Uint8Array, origin: unknown ) => {
				if ( origin !== 'relay' ) {
					peersOf( ydoc ).forEach( ( peer ) =>
						receive( peer, update )
					);
				}
			};

			docs.add( ydoc );
			peersOf( ydoc ).forEach( ( peer ) => {
				receive( ydoc, Y.encodeStateAsUpdate( peer ) );
				receive( peer, Y.encodeStateAsUpdate( ydoc ) );
			} );
			ydoc.on( 'update', send );
			onJoin( ydoc, documentRotation! );

			return {
				on: vi.fn(),
				supportsDeferredUpdates: true,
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

	beforeEach( () => {
		join = createRelay();
	} );

	afterEach( () => {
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
			rotation: undefined as unknown as DocumentRotation,
			record: {
				id: 123,
				meta: {},
				title: 'Title',
				blocks: recordBlocks,
			} as ObjectData,
		};
		const creator = join( ( doc, rotation ) => {
			tab.doc = doc;
			tab.rotation = rotation;
		} );
		vi.mocked( getProviderCreators ).mockReturnValue( [ creator ] );
		const config: SyncConfig = {
			applyChangesToCRDTDoc: ( doc, changes ) =>
				applyPostChangesToCRDTDoc( doc, changes, syncedProperties ),
			getChangesFromCRDTDoc: ( doc, record ) =>
				getPostChangesFromCRDTDoc(
					doc,
					record as Post,
					syncedProperties
				),
			getPersistedCRDTDoc: () => seed,
		};
		const manager = createSyncManager( false, { rotationUndoLimit } );
		managers.push( manager );
		await manager.load( config, 'post', '123', tab.record, {
			addUndoMeta: vi.fn(),
			editRecord: ( changes ) => Object.assign( tab.record, changes ),
			getEditedRecord: async () => tab.record,
			onStatusChange: vi.fn(),
			persistCRDTDoc: vi.fn(),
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
		const replace = async ( update: Uint8Array ) => {
			vi.mocked( getProviderCreators ).mockReturnValue( [ creator ] );
			await tab.rotation.replace( update );
		};

		return Object.assign( tab, {
			manager,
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

	it( 'keeps edits that both tabs made while holding', async () => {
		// Typing within the capture timeout makes one undo level, which would
		// keep the tombstones of every keystroke.
		const [ first, second ] = await openTwoTabs( 0 );
		for ( let i = 0; i < 200; i++ ) {
			first.type( 0, i % 2 ? 'First line' : 'Rewritten' );
		}
		await settle();
		const oldSize = Y.encodeStateAsUpdate( first.doc ).byteLength;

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

	it( 'applies held edits to the current document on release', async () => {
		const [ first, second ] = await openTwoTabs();

		first.rotation.hold();
		first.type( 0, 'First line, edited' );
		expect( contentsOf( first.doc )[ 0 ] ).toBe( 'First line' );
		first.rotation.release();

		expect( contentsOf( second.doc )[ 0 ] ).toBe( 'First line, edited' );
		expect( generationOf( first.doc ) ).toBe( 0 );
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
} );
