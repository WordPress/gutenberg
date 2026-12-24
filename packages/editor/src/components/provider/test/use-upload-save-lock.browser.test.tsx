import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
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
	function isLockedDuringUpload(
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
		renderHook( () => useUploadSaveLock(), {
			wrapper: ( { children }: { children: ReactNode } ) => (
				<RegistryProvider value={ registry }>
					{ children }
				</RegistryProvider>
			),
		} );

		act( () => {
			const actions = unlock( registry.dispatch( uploadStore ) );
			actions.pauseQueue();
			actions.addItem( { id: 'item', file: new File( [ '' ], 'a' ) } );
			actions.updateItem( 'item', updates );
		} );

		return registry.select( editorStore ).isPostSavingLocked();
	}

	it( 'allows saving a draft when the upload can be resumed', () => {
		expect(
			isLockedDuringUpload( 'draft', {
				isStored: true,
				isReconnectable: true,
			} )
		).toBe( false );
	} );

	it( 'locks saving when the upload is not stored', () => {
		expect(
			isLockedDuringUpload( 'draft', {
				isStored: false,
				isReconnectable: true,
			} )
		).toBe( true );
	} );

	it( 'locks saving when the block cannot reconnect to the upload', () => {
		expect(
			isLockedDuringUpload( 'draft', {
				isStored: true,
				isReconnectable: false,
			} )
		).toBe( true );
	} );

	it( 'locks saving a published post', () => {
		expect(
			isLockedDuringUpload( 'publish', {
				isStored: true,
				isReconnectable: true,
			} )
		).toBe( true );
	} );
} );
