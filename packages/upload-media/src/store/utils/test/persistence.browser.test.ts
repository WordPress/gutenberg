import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	deleteItem,
	getAllItems,
	persistItem,
	pruneStale,
} from '../persistence';
import { ItemStatus } from '../../types';
import type { PersistedQueueItem, QueueItem } from '../../types';

const DAY = 24 * 60 * 60 * 1000;

function createItem( overrides: Partial< QueueItem > = {} ): QueueItem {
	const file = new File( [ 'x'.repeat( 10 ) ], 'image.jpg', {
		type: 'image/jpeg',
	} );
	return {
		id: 'item-1',
		scope: 'post-1',
		file,
		sourceFile: file,
		additionalData: {},
		status: ItemStatus.Processing,
		...overrides,
	} as QueueItem;
}

async function getStoredIds() {
	return ( await getAllItems() ).map( ( { id } ) => id );
}

describe( 'upload queue persistence', () => {
	beforeEach( async () => {
		for ( const id of await getStoredIds() ) {
			await deleteItem( id );
		}
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'keeps the contents of the file', async () => {
		await persistItem( createItem() );

		const [ stored ] = ( await getAllItems() ) as PersistedQueueItem[];
		expect( stored.file.name ).toBe( 'image.jpg' );
		expect( await stored.file.text() ).toBe( 'x'.repeat( 10 ) );
	} );

	it( 'replaces the record of an item that is persisted again', async () => {
		await persistItem( createItem( { retryCount: 1 } ) );
		await persistItem( createItem( { retryCount: 2 } ) );

		const stored = ( await getAllItems() ) as PersistedQueueItem[];
		expect( stored ).toHaveLength( 1 );
		expect( stored[ 0 ].retryCount ).toBe( 2 );
	} );

	it( 'skips sub-sizes', async () => {
		await persistItem( createItem( { parentId: 'parent' } ) );

		expect( await getAllItems() ).toEqual( [] );
	} );

	it( 'settles when the browser aborts the write', async () => {
		// A full disk aborts the transaction after the request succeeded.
		const { put } = IDBObjectStore.prototype;
		vi.spyOn( IDBObjectStore.prototype, 'put' ).mockImplementation(
			function ( this: IDBObjectStore, value ) {
				const request = put.call( this, value );
				request.addEventListener( 'success', () =>
					this.transaction.abort()
				);
				return request;
			}
		);

		expect( await persistItem( createItem() ) ).toBe( false );
	} );

	it( 'keeps a very large file', async () => {
		const file = new File( [ new Uint8Array( 501 * 1024 * 1024 ) ], 'a' );
		await persistItem( createItem( { file } ) );

		expect( await pruneStale() ).toHaveLength( 1 );
	} );

	it( 'drops records that are too old', async () => {
		await persistItem( createItem() );

		expect( await pruneStale( Date.now() + 8 * DAY ) ).toEqual( [] );
		expect( await getAllItems() ).toEqual( [] );
	} );
} );
