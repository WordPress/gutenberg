import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { render } from 'vitest-browser-react';
import { userEvent } from 'vitest/browser';
import apiFetch from '@wordpress/api-fetch';
import { createBlobURL } from '@wordpress/blob';
import {
	BlockEditorProvider,
	BlockList,
	BlockToolbar,
} from '@wordpress/block-editor';
import {
	createBlock,
	getBlockTypes,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { Block } from '@wordpress/blocks';
import { dispatch, select } from '@wordpress/data';
import { useState } from '@wordpress/element';
import { store as uploadStore } from '@wordpress/upload-media';
import { registerCoreBlocks } from '@wordpress/block-library';
import { unlock } from '../../lock-unlock';

const UPLOAD_ID = 'upload-id';
const UPLOADED = { id: 7, url: 'https://example.org/uploaded', title: 'New' };
const FILE = new File( [ 'content' ], 'file.bin' );

const BLOCKS = [
	{ name: 'core/video', urlAttribute: 'src', type: 'video/mp4' },
	{ name: 'core/audio', urlAttribute: 'src', type: 'audio/mpeg' },
	{ name: 'core/file', urlAttribute: 'href', type: 'application/zip' },
	{ name: 'core/playlist-track', urlAttribute: 'src', type: 'audio/mpeg' },
];

describe( 'Blocks with an interrupted upload', () => {
	const uploads = unlock( dispatch( uploadStore ) );
	const { getItem } = unlock( select( uploadStore ) );
	const serverUpload = vi.fn();
	let blocks: Block[];

	beforeAll( () => {
		// There is no server to ask for the media records.
		apiFetch.setFetchHandler( () => new Promise( () => {} ) );
		registerCoreBlocks();
	} );

	afterAll( () => {
		getBlockTypes().forEach( ( { name } ) => unregisterBlockType( name ) );
	} );

	beforeEach( () => {
		serverUpload.mockReset();
		uploads.updateSettings( {
			mediaUpload: serverUpload,
			retry: undefined,
		} );
	} );

	afterEach( async () => {
		await uploads.discardInterruptedUploads();
		for ( const { id } of select( uploadStore ).getItems() ) {
			uploads.removeItem( id );
		}
	} );

	function interruptUpload() {
		uploads.setInterruptedItems( [
			{
				id: UPLOAD_ID,
				file: FILE,
				sourceFile: FILE,
				attachment: { url: URL.createObjectURL( FILE ) },
				additionalData: {},
				operations: [ 'UPLOAD' ],
				// As the stored uploads are loaded.
				abortController: new AbortController(),
			},
		] );
	}

	async function renderBlock( block: Block, settings = {} ) {
		blocks = [ block ];
		function Editor() {
			const [ value, setValue ] = useState( blocks );
			const update = ( newBlocks: Block[] ) => {
				blocks = newBlocks;
				setValue( newBlocks );
			};
			return (
				<BlockEditorProvider
					value={ value }
					onInput={ update }
					onChange={ update }
					settings={ settings }
				>
					<BlockToolbar hideDragHandle />
					<BlockList />
				</BlockEditorProvider>
			);
		}
		return render( <Editor /> );
	}

	async function resume() {
		await uploads.resumeInterruptedUploads();
		await expect.poll( () => serverUpload.mock.calls.length ).toBe( 1 );
		return serverUpload.mock.calls[ 0 ][ 0 ];
	}

	describe.each( BLOCKS )( '$name', ( { name, urlAttribute, type } ) => {
		it( 'receives the file once the upload is resumed', async () => {
			interruptUpload();
			await renderBlock( createBlock( name, { uploadId: UPLOAD_ID } ) );

			const { onSuccess } = await resume();
			onSuccess( [ UPLOADED ] );

			await expect
				.poll( () => blocks[ 0 ].attributes )
				.toMatchObject( { [ urlAttribute ]: UPLOADED.url, id: 7 } );
			expect( blocks[ 0 ].attributes.uploadId ).toBeUndefined();
		} );

		it( 'keeps its current file when the resumed upload fails', async () => {
			interruptUpload();
			await renderBlock(
				createBlock( name, {
					uploadId: UPLOAD_ID,
					id: 1,
					[ urlAttribute ]: 'https://example.org/current',
				} )
			);

			const { onError } = await resume();
			onError( new Error( 'The file is too large.' ) );

			await expect
				.poll( () => blocks[ 0 ]?.attributes.uploadId )
				.toBeUndefined();
			expect( blocks[ 0 ].attributes ).toMatchObject( {
				id: 1,
				[ urlAttribute ]: 'https://example.org/current',
			} );
		} );

		it( 'keeps its current file when the upload is discarded', async () => {
			interruptUpload();
			await renderBlock(
				createBlock( name, {
					uploadId: UPLOAD_ID,
					id: 1,
					[ urlAttribute ]: 'https://example.org/current',
				} )
			);

			await uploads.discardInterruptedUploads();

			await expect
				.poll( () => blocks[ 0 ].attributes.uploadId )
				.toBeUndefined();
			expect( blocks[ 0 ].attributes ).toMatchObject( {
				id: 1,
				[ urlAttribute ]: 'https://example.org/current',
			} );
		} );

		it( 'stores the ID of an upload started from its placeholder', async () => {
			await uploads.addItem( { file: FILE } );
			const [ item ] = select( uploadStore ).getItems();
			const { container } = await renderBlock( createBlock( name ), {
				// The upload answers with a preview first.
				mediaUpload: ( {
					onFileChange,
				}: {
					onFileChange: ( media: unknown[] ) => void;
				} ) => onFileChange( [ { url: item.attachment!.url } ] ),
			} );
			expect( getItem( item.id ).isReconnectable ).toBe( false );

			await userEvent.upload(
				container.querySelector< HTMLInputElement >(
					'input[type="file"]'
				)!,
				new File( [ 'content' ], 'file', { type } )
			);

			await expect
				.poll( () => blocks[ 0 ].attributes.uploadId )
				.toBe( item.id );
			expect( getItem( item.id ).isReconnectable ).toBe( true );
		} );
	} );

	describe.each( [
		{ name: 'core/image', toggle: 'Add image' },
		{ name: 'core/video', toggle: 'Add video' },
		{ name: 'core/audio', toggle: 'Add audio' },
		{ name: 'core/file', toggle: 'Add file' },
	] )( '$name', ( { name, toggle } ) => {
		async function rejectAnotherFile() {
			interruptUpload();
			const block = createBlock( name, { uploadId: UPLOAD_ID } );
			const screen = await renderBlock( block, {
				mediaUpload: ( {
					onError,
				}: {
					onError: ( message: string ) => void;
				} ) => onError( 'This file type is not supported.' ),
			} );

			return async () => {
				// The editor has its own registry, so select by focusing.
				screen.container
					.querySelector< HTMLElement >(
						`[data-block="${ block.clientId }"]`
					)!
					.focus();
				await screen.getByRole( 'button', { name: toggle } ).click();
				await userEvent.upload(
					document.querySelector< HTMLInputElement >(
						'.components-popover input[type="file"]'
					)!,
					new File( [ 'content' ], 'other.pdf' )
				);
			};
		}

		it( 'keeps its resumed upload when another file is rejected', async () => {
			const reject = await rejectAnotherFile();
			const { onSuccess } = await resume();

			await reject();

			expect( blocks[ 0 ].attributes.uploadId ).toBe( UPLOAD_ID );
			onSuccess( [ UPLOADED ] );
			await expect.poll( () => blocks[ 0 ].attributes.id ).toBe( 7 );
		} );

		it( 'keeps its interrupted upload when another file is rejected', async () => {
			const reject = await rejectAnotherFile();

			await reject();

			expect( blocks[ 0 ].attributes.uploadId ).toBe( UPLOAD_ID );
		} );
	} );

	// Without client-side media processing there is no upload ID to check.
	it.each( [
		{ name: 'core/video', toggle: 'Add video' },
		{ name: 'core/audio', toggle: 'Add audio' },
		{ name: 'core/file', toggle: 'Add file' },
	] )(
		'$name keeps a server upload when another file is rejected',
		async ( { name, toggle } ) => {
			const blob = createBlobURL( FILE );
			const block = createBlock( name, { blob } );
			const mediaUpload = vi
				.fn()
				// The first upload stays in progress.
				.mockImplementationOnce( () => {} )
				.mockImplementation( ( { onError } ) =>
					onError( 'This file type is not supported.' )
				);
			const screen = await renderBlock( block, { mediaUpload } );
			await expect.poll( () => mediaUpload.mock.calls.length ).toBe( 1 );

			screen.container
				.querySelector< HTMLElement >(
					`[data-block="${ block.clientId }"]`
				)!
				.focus();
			await screen.getByRole( 'button', { name: toggle } ).click();
			await userEvent.upload(
				document.querySelector< HTMLInputElement >(
					'.components-popover input[type="file"]'
				)!,
				new File( [ 'content' ], 'other.pdf' )
			);

			expect( mediaUpload ).toHaveBeenCalledTimes( 2 );
			expect(
				screen.container.querySelector( '.is-transient' )
			).not.toBeNull();
		}
	);

	// The server path stores an ID that no upload in the queue has.
	it.each( [ 'core/video', 'core/audio', 'core/file' ] )(
		'%s goes back to its placeholder when its dropped file fails',
		async ( name ) => {
			await renderBlock(
				createBlock( name, { blob: createBlobURL( FILE ) } ),
				{
					mediaUpload: ( {
						onError,
					}: {
						onError: ( message: string ) => void;
					} ) => onError( 'The file is too large.' ),
				}
			);

			await expect
				.poll( () => blocks[ 0 ].attributes.uploadId )
				.toBeUndefined();
			expect( document.querySelector( '.is-transient' ) ).toBeNull();
		}
	);

	it( 'keeps the current file of a File block when a replacement is rejected', async () => {
		const href = 'https://example.org/current.zip';
		interruptUpload();
		const block = createBlock( 'core/file', {
			id: 1,
			href,
			uploadId: UPLOAD_ID,
		} );
		const screen = await renderBlock( block, {
			mediaUpload: ( {
				onError,
			}: {
				onError: ( message: string ) => void;
			} ) => onError( 'This file type is not supported.' ),
		} );
		screen.container
			.querySelector< HTMLElement >(
				`[data-block="${ block.clientId }"]`
			)!
			.focus();
		await screen.getByRole( 'button', { name: 'Replace' } ).click();
		await userEvent.upload(
			document.querySelector< HTMLInputElement >(
				'.components-popover input[type="file"]'
			)!,
			new File( [ 'content' ], 'other.pdf' )
		);

		expect( blocks[ 0 ].attributes.href ).toBe( href );
	} );

	it( 'returns a playlist to its placeholder when its only track fails', async () => {
		interruptUpload();
		const screen = await renderBlock(
			createBlock( 'core/playlist', {}, [
				createBlock( 'core/playlist-track', { uploadId: UPLOAD_ID } ),
			] ),
			// Without it, the placeholder only says the user cannot upload.
			{ mediaUpload: () => {} }
		);

		const { onError } = await resume();
		onError( new Error( 'The file is too large.' ) );

		await expect.poll( () => blocks[ 0 ].innerBlocks ).toHaveLength( 0 );
		await expect
			.element( screen.getByRole( 'button', { name: 'Upload' } ) )
			.toBeVisible();
	} );

	it( 'does not remove the only track of a playlist before it is resumed', async () => {
		interruptUpload();
		await renderBlock(
			createBlock( 'core/playlist', {}, [
				createBlock( 'core/playlist-track', { uploadId: UPLOAD_ID } ),
			] )
		);

		const { onSuccess } = await resume();
		onSuccess( [ UPLOADED ] );

		await expect
			.poll( () => blocks[ 0 ].innerBlocks[ 0 ]?.attributes.src )
			.toBe( UPLOADED.url );
	} );
} );
