import { beforeEach, describe, expect, it } from 'vitest';
import { createRegistry } from '@wordpress/data';
import { store as uploadStore } from '../';
import { unlock } from '../../lock-unlock';
import { deleteItem, getAllItems } from '../utils/persistence';
import { ItemStatus } from '../types';

/**
 * Returns the upload store of a new editor session, with a paused queue so
 * that items stay where the test puts them.
 */
function createSession() {
	const registry = createRegistry();
	registry.register( uploadStore );
	const actions = unlock( registry.dispatch( uploadStore ) );
	const selectors = unlock( registry.select( uploadStore ) );
	actions.pauseQueue();
	return { actions, selectors };
}

function createFile( name = 'image.jpg' ) {
	return new File( [ 'x' ], name, { type: 'image/jpeg' } );
}

async function getStoredIds() {
	return ( await getAllItems() ).map( ( { id } ) => id );
}

/**
 * Leaves an upload behind and returns a new session that has loaded it.
 *
 * @param id Item ID.
 */
async function createSessionAfterCrash( id = 'interrupted' ) {
	createSession().actions.addItem( { id, file: createFile() } );
	await expect.poll( getStoredIds ).toEqual( [ id ] );
	const session = createSession();
	await session.actions.loadInterruptedUploads();
	return session;
}

describe( 'resuming interrupted uploads', () => {
	beforeEach( async () => {
		for ( const { id } of await getAllItems() ) {
			await deleteItem( id );
		}
	} );

	it( 'stores an upload under the ID given by the caller', async () => {
		const { actions } = createSession();
		actions.addItems( { files: [ createFile() ], uploadId: 'marker' } );

		await expect.poll( getStoredIds ).toEqual( [ 'marker' ] );
	} );

	it( 'gives each file its own ID when several are uploaded', () => {
		const { actions, selectors } = createSession();
		actions.addItems( {
			files: [ createFile( 'a.jpg' ), createFile( 'b.jpg' ) ],
			uploadId: 'marker',
		} );

		const ids = selectors.getAllItems().map( ( item: any ) => item.id );
		expect( new Set( ids ).size ).toBe( 2 );
	} );

	it( 'finds an upload by its preview URL', () => {
		const { actions, selectors } = createSession();
		actions.addItem( { file: createFile() } );

		const [ item ] = selectors.getAllItems();
		expect( selectors.getItemByPreviewUrl( item.attachment.url ) ).toBe(
			item
		);
	} );

	it( 'forgets an upload once it is removed from the queue', async () => {
		const { actions } = createSession();
		actions.addItem( { id: 'done', file: createFile() } );
		await expect.poll( getStoredIds ).toEqual( [ 'done' ] );

		actions.removeItem( 'done' );

		await expect.poll( getStoredIds ).toEqual( [] );
	} );

	it( 'loads an interrupted upload with a new preview', async () => {
		const { selectors } = await createSessionAfterCrash();

		const [ item ] = selectors.getInterruptedItems();
		expect( item.id ).toBe( 'interrupted' );
		expect( item.attachment.url ).toMatch( /^blob:/ );
	} );

	it( 'keeps the URL of a file that is already on the server', async () => {
		const { actions } = createSession();
		actions.addItem( { id: 'interrupted', file: createFile() } );
		actions.finishOperation( 'interrupted', {
			attachment: { id: 1, url: 'https://example.org/image.jpg' },
		} );
		await expect
			.poll( async () => ( await getAllItems() )[ 0 ]?.attachment?.id )
			.toBe( 1 );

		const { actions: nextActions, selectors } = createSession();
		await nextActions.loadInterruptedUploads();

		expect( selectors.getInterruptedItems()[ 0 ].attachment.url ).toBe(
			'https://example.org/image.jpg'
		);
	} );

	it( 'remembers what earlier steps found out about the file', async () => {
		const { actions } = createSession();
		const animatedGifFile = createFile( 'animated.gif' );
		actions.addItem( { id: 'interrupted', file: createFile() } );
		actions.finishOperation( 'interrupted', {
			animatedGifFile,
			isUltraHdr: true,
		} );
		await expect
			.poll( async () => ( await getAllItems() )[ 0 ] )
			.toMatchObject( {
				isUltraHdr: true,
				animatedGifFile: expect.any( File ),
			} );
	} );

	it( 'leaves an interrupted upload alone when the network comes back', async () => {
		const { actions, selectors } = await createSessionAfterCrash();

		await actions.resumeQueue();

		expect( selectors.getAllItems() ).toEqual( [] );
	} );

	it( 'does not report an interrupted upload as in progress', async () => {
		const { selectors } = await createSessionAfterCrash();

		expect( selectors.isUploading() ).toBe( false );
	} );

	it( 'processes interrupted uploads after resuming', async () => {
		const { actions, selectors } = await createSessionAfterCrash();

		await actions.resumeInterruptedUploads();

		expect( selectors.getInterruptedItems() ).toEqual( [] );
		expect( selectors.getItem( 'interrupted' ).status ).toBe(
			ItemStatus.Processing
		);
	} );

	it( 'discards interrupted uploads but keeps new ones', async () => {
		const { actions, selectors } = await createSessionAfterCrash();
		actions.addItem( { id: 'new', file: createFile() } );
		await expect.poll( getStoredIds ).toEqual( [ 'interrupted', 'new' ] );

		await actions.discardInterruptedUploads();

		await expect.poll( getStoredIds ).toEqual( [ 'new' ] );
		expect( selectors.getInterruptedItems() ).toEqual( [] );
	} );
} );
