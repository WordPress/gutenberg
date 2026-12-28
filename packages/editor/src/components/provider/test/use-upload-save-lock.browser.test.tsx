import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook } from 'vitest-browser-react';
import { createRegistry, RegistryProvider } from '@wordpress/data';
import { store as blockEditorStore } from '@wordpress/block-editor';
import { store as coreStore } from '@wordpress/core-data';
import { store as uploadStore } from '@wordpress/upload-media';
import type { ReactNode } from 'react';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';
import useUploadSaveLock from '../use-upload-save-lock';

describe( 'useUploadSaveLock', () => {
	let registry: ReturnType< typeof createRegistry >;

	beforeEach( () => {
		registry = createRegistry();
		[ blockEditorStore, coreStore, editorStore, uploadStore ].forEach(
			( store ) => registry.register( store as any )
		);
	} );

	/**
	 * Renders the hook while an image uploads, and returns whether saving is
	 * locked.
	 *
	 * @param status                  Post status.
	 * @param updates                 What is known about recovering the upload.
	 * @param updates.isStored        Whether the file is stored.
	 * @param updates.isReconnectable Whether a block can find it again.
	 */
	async function isLockedDuringUpload(
		status: string,
		updates: { isStored: boolean; isReconnectable: boolean }
	) {
		const { addEntities, receiveEntityRecords } =
			registry.dispatch( coreStore );
		addEntities( [
			{ kind: 'postType', name: 'post', baseURL: '/wp/v2/posts' },
		] );
		receiveEntityRecords( 'postType', 'post', [
			{ id: 1, type: 'post', status },
		] );
		registry.dispatch( editorStore ).setEditedPost( 'post', 1 );
		const { act } = await renderHook( () => useUploadSaveLock(), {
			wrapper: ( { children }: { children: ReactNode } ) => (
				<RegistryProvider value={ registry }>
					{ children }
				</RegistryProvider>
			),
		} );

		await act( () => {
			const actions = unlock( registry.dispatch( uploadStore ) );
			actions.pauseQueue();
			actions.addItem( { id: 'item', file: new File( [ '' ], 'a' ) } );
			actions.updateItem( 'item', updates );
		} );

		return registry.select( editorStore ).isPostSavingLocked();
	}

	it( 'allows saving a draft when the upload can be resumed', async () => {
		expect(
			await isLockedDuringUpload( 'draft', {
				isStored: true,
				isReconnectable: true,
			} )
		).toBe( false );
	} );

	it( 'locks saving when the upload is not stored', async () => {
		expect(
			await isLockedDuringUpload( 'draft', {
				isStored: false,
				isReconnectable: true,
			} )
		).toBe( true );
	} );

	it( 'locks saving when the block cannot reconnect to the upload', async () => {
		expect(
			await isLockedDuringUpload( 'draft', {
				isStored: true,
				isReconnectable: false,
			} )
		).toBe( true );
	} );

	it( 'locks saving a published post', async () => {
		expect(
			await isLockedDuringUpload( 'publish', {
				isStored: true,
				isReconnectable: true,
			} )
		).toBe( true );
	} );
} );
