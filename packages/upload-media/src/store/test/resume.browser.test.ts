import { beforeEach, describe, expect, it } from 'vitest';
import { createRegistry } from '@wordpress/data';
import { store as uploadStore } from '../';
import { unlock } from '../../lock-unlock';
import { deleteItem, getAllItems, persistItem } from '../utils/persistence';
import { ItemStatus } from '../types';

/**
 * Returns the upload store of an editor, with a paused queue so that items
 * stay where the test puts them.
 *
 * @param uploadScope What is being edited.
 */
function createSession( uploadScope: string | undefined = 'post-1' ) {
	const registry = createRegistry();
	registry.register( uploadStore );
	const actions = unlock( registry.dispatch( uploadStore ) );
	const selectors = unlock( registry.select( uploadStore ) );
	actions.pauseQueue();
	actions.updateSettings( { uploadScope } );
	return { actions, selectors };
}

/**
 * Makes every stored upload look like it was started by another page.
 *
 * @param sessionId ID of the other page's session.
 */
async function moveToSession( sessionId: string ) {
	const records = await getAllItems();
	const db = await new Promise< IDBDatabase >( ( resolve ) => {
		const request = indexedDB.open( 'wp-upload-media' );
		request.onsuccess = () => resolve( request.result );
	} );
	await new Promise< void >( ( resolve ) => {
		const tx = db.transaction( 'queue', 'readwrite' );
		for ( const record of records ) {
			tx.objectStore( 'queue' ).put( { ...record, sessionId } );
		}
		tx.oncomplete = () => resolve();
	} );
	db.close();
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
	await moveToSession( 'crashed' );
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

	it( 'knows an upload is recoverable once it is stored and its block has the ID', async () => {
		const { actions, selectors } = createSession();
		actions.addItems( { files: [ createFile() ], uploadId: 'marker' } );
		expect( selectors.hasUnrecoverableUploads() ).toBe( true );

		await expect.poll( selectors.hasUnrecoverableUploads ).toBe( false );

		// No block has the ID of this one.
		actions.addItems( { files: [ createFile() ] } );
		await expect.poll( getStoredIds ).toHaveLength( 2 );
		expect( selectors.hasUnrecoverableUploads() ).toBe( true );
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

	it( 'remembers the attachment of a finished upload until the post is saved', async () => {
		const attachment = { id: 1, url: 'https://example.org/image.jpg' };
		const { actions } = createSession();
		actions.addItem( { id: 'done', file: createFile() } );
		actions.finishOperation( 'done', { attachment } );
		actions.removeItem( 'done', true );
		await expect
			.poll( async () => ( await getAllItems() )[ 0 ]?.isFinished )
			.toBe( true );

		const { actions: nextActions, selectors } = createSession();
		await nextActions.loadInterruptedUploads();

		expect( selectors.getInterruptedItems() ).toEqual( [] );
		expect( selectors.getFinishedAttachment( 'done' ) ).toMatchObject(
			attachment
		);

		await nextActions.forgetFinishedUploads( Date.now() + 1 );

		await expect.poll( getStoredIds ).toEqual( [] );
		expect( selectors.getFinishedAttachment( 'done' ) ).toBeUndefined();
	} );

	it( 'remembers an upload that finished while the post was being saved', async () => {
		const savedAt = Date.now();
		const { actions } = createSession();
		actions.addItem( { id: 'done', file: createFile() } );
		actions.removeItem( 'done', true );
		await expect
			.poll( async () => ( await getAllItems() )[ 0 ]?.isFinished )
			.toBe( true );

		await actions.forgetFinishedUploads( savedAt );

		expect( await getStoredIds() ).toEqual( [ 'done' ] );
	} );

	it( 'loads an interrupted upload with a new preview', async () => {
		const { selectors } = await createSessionAfterCrash();

		const [ item ] = selectors.getInterruptedItems();
		expect( item.id ).toBe( 'interrupted' );
		expect( item.attachment.url ).toMatch( /^blob:/ );
	} );

	it( 'does not offer an upload that is running in another tab', async () => {
		createSession().actions.addItem( {
			id: 'running',
			file: createFile(),
		} );
		await expect.poll( getStoredIds ).toEqual( [ 'running' ] );
		await moveToSession( 'other-tab' );

		await navigator.locks.request(
			'wp-upload-media-session-other-tab',
			async () => {
				const { actions, selectors } = createSession();
				await actions.loadInterruptedUploads();
				expect( selectors.getInterruptedItems() ).toEqual( [] );
			}
		);
	} );

	it( 'does not offer an upload that was interrupted in another post', async () => {
		await createSessionAfterCrash();
		await moveToSession( 'crashed' );

		const { actions, selectors } = createSession( 'post-2' );
		await actions.loadInterruptedUploads();

		expect( selectors.getInterruptedItems() ).toEqual( [] );
		expect( await getStoredIds() ).toEqual( [ 'interrupted' ] );
	} );

	it( 'offers an upload again after visiting another post', async () => {
		const { actions, selectors } = await createSessionAfterCrash();

		actions.updateSettings( { uploadScope: 'post-2' } );
		await actions.loadInterruptedUploads();
		expect( selectors.getInterruptedItems() ).toEqual( [] );

		actions.updateSettings( { uploadScope: 'post-1' } );
		await actions.loadInterruptedUploads();
		expect( selectors.getInterruptedItems() ).toHaveLength( 1 );
	} );

	it( 'does not offer an upload that is still in the queue', async () => {
		const { actions, selectors } = createSession();
		actions.addItem( { id: 'running', file: createFile() } );
		await expect.poll( getStoredIds ).toEqual( [ 'running' ] );

		await actions.loadInterruptedUploads();

		expect( selectors.getInterruptedItems() ).toEqual( [] );
	} );

	it( 'does not store an upload when it is unknown what is being edited', async () => {
		const { actions, selectors } = createSession();
		actions.updateSettings( { uploadScope: undefined } );
		actions.addItem( { file: createFile() } );
		const [ item ] = selectors.getAllItems();

		expect( await persistItem( item ) ).toBe( false );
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

		await moveToSession( 'crashed' );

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
