import {
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { createBlobURL } from '@wordpress/blob';
import { createRegistry } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { RichTextData } from '@wordpress/rich-text';
import {
	afterAll,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import { store as blockEditorStore } from '../../store';
import type { MediaUploadOptions } from '../../components/provider/types';
import { uploadInlineImages } from '../upload-inline-images';

describe( 'uploadInlineImages', () => {
	let count = 0;
	let registry: ReturnType< typeof createRegistry >;
	let blobURL: string;
	let html: string;

	beforeAll( () => {
		window.URL.createObjectURL = () => `blob:test/${ ++count }`;
		window.URL.revokeObjectURL = () => {};
		registerBlockType( 'test/text', {
			apiVersion: 3,
			title: 'Text',
			category: 'text',
			attributes: {
				content: { type: 'rich-text' },
				cells: { type: 'array' },
			},
			save: () => null,
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'test/text' );
		// @ts-expect-error jsdom does not implement these.
		delete window.URL.createObjectURL;
		// @ts-expect-error jsdom does not implement these.
		delete window.URL.revokeObjectURL;
	} );

	beforeEach( () => {
		registry = createRegistry();
		registry.register( blockEditorStore );
		registry.register( noticesStore );
		blobURL = createBlobURL(
			new window.File( [ '' ], 'image.png', { type: 'image/png' } )
		);
		html = `One <img width="20" src="${ blobURL }"> two`;
	} );

	function insert( attributes: Record< string, unknown > ) {
		const block = createBlock( 'test/text', attributes );
		registry.dispatch( blockEditorStore ).resetBlocks( [ block ] );
		return () =>
			registry
				.select( blockEditorStore )
				.getBlockAttributes( block.clientId ) as Record< string, any >;
	}

	it( 'replaces the blob URL once the image is uploaded', () => {
		const mediaUpload = vi.fn();
		registry.dispatch( blockEditorStore ).updateSettings( { mediaUpload } );
		const getAttributes = insert( {
			content: html,
			cells: [ { content: RichTextData.fromHTMLString( html ) } ],
		} );

		uploadInlineImages( html, registry );

		expect( mediaUpload ).toHaveBeenCalledTimes( 1 );
		const { onFileChange } = mediaUpload.mock
			.calls[ 0 ][ 0 ] as MediaUploadOptions;

		onFileChange!( [ { url: 'blob:temporary' } ] );
		expect( getAttributes().content.toString() ).toBe( html );

		onFileChange!( [ { id: 7, url: 'https://example.org/image.png' } ] );
		const expected =
			'One <img width="20" src="https://example.org/image.png" class="wp-image-7"> two';
		expect( getAttributes().content.toString() ).toBe( expected );
		expect( getAttributes().cells[ 0 ].content.toString() ).toBe(
			expected
		);
	} );

	it( 'removes the image and shows a notice when the upload fails', () => {
		registry.dispatch( blockEditorStore ).updateSettings( {
			mediaUpload: ( { onError }: MediaUploadOptions ) =>
				onError!( 'Failed.' ),
		} );
		const getAttributes = insert( { content: html } );

		uploadInlineImages( html, registry );

		expect( getAttributes().content.toString() ).toBe( 'One  two' );
		expect( registry.select( noticesStore ).getNotices() ).toMatchObject( [
			{ status: 'error', content: 'Failed.' },
		] );
	} );

	it( 'removes the image and shows a notice when uploads are not available', () => {
		const getAttributes = insert( { content: html } );

		uploadInlineImages( html, registry );

		expect( getAttributes().content.toString() ).toBe( 'One  two' );
		expect( registry.select( noticesStore ).getNotices() ).toHaveLength(
			1
		);
	} );

	it( 'ignores images that are not local files', () => {
		const mediaUpload = vi.fn();
		registry.dispatch( blockEditorStore ).updateSettings( { mediaUpload } );

		uploadInlineImages(
			'<img src="https://example.org/a.png"><img src="blob:unknown">',
			registry
		);

		expect( mediaUpload ).not.toHaveBeenCalled();
	} );
} );
