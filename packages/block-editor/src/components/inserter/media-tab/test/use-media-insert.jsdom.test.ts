import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import type { Block } from '@wordpress/blocks';
import { useMediaInsert } from '../use-media-insert';

const {
	mediaUploadMock,
	createSuccessNoticeMock,
	createErrorNoticeMock,
	updateBlockAttributesMock,
	getBlockMock,
} = vi.hoisted( () => ( {
	mediaUploadMock: vi.fn(),
	createSuccessNoticeMock: vi.fn(),
	createErrorNoticeMock: vi.fn(),
	updateBlockAttributesMock: vi.fn(),
	getBlockMock: vi.fn(),
} ) );

vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		cloneBlock: vi.fn( ( block: Block ) => ( {
			...block,
			attributes: { ...block.attributes },
		} ) ),
	};
} );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return {
		...actual,
		useSelect: ( () => ( {
			getSettings: () => ( { mediaUpload: mediaUploadMock } ),
			getBlock: getBlockMock,
		} ) ) as unknown as typeof actual.useSelect,
		useDispatch: ( () => ( {
			createSuccessNotice: createSuccessNoticeMock,
			createErrorNotice: createErrorNoticeMock,
			updateBlockAttributes: updateBlockAttributesMock,
		} ) ) as unknown as typeof actual.useDispatch,
	};
} );

describe( 'useMediaInsert', () => {
	const fetchSpy = vi.fn();

	beforeEach( () => {
		vi.stubGlobal( 'fetch', fetchSpy );
		mediaUploadMock.mockReset();
		createSuccessNoticeMock.mockReset();
		createErrorNoticeMock.mockReset();
		updateBlockAttributesMock.mockReset();
		getBlockMock.mockReset();
	} );

	afterEach( () => {
		vi.unstubAllGlobals();
	} );

	it.each( [
		[
			'core/image',
			{ url: 'https://example.com/photo.jpg', caption: 'Photo' },
			'url',
			[ 'image' ],
			'photo.jpg',
			'https://site.test/photo.jpg',
			'Image uploaded and inserted.',
		],
		[
			'core/audio',
			{ src: 'https://example.com/track.mp3', caption: 'Track' },
			'src',
			[ 'audio' ],
			'track.mp3',
			'https://site.test/track.mp3',
			'Audio uploaded and inserted.',
		],
		[
			'core/video',
			{ src: 'https://example.com/clip.mp4', caption: 'Clip' },
			'src',
			[ 'video' ],
			'clip.mp4',
			'https://site.test/clip.mp4',
			'Video uploaded and inserted.',
		],
	] )(
		'fetches and updates %s using its %s attribute',
		async (
			name,
			attributes,
			attrKey,
			expectedAllowedTypes,
			expectedFileName,
			uploadedUrl,
			expectedNotice
		) => {
			fetchSpy.mockResolvedValue( {
				blob: async () =>
					new Blob( [ 'data' ], { type: 'text/plain' } ),
			} );
			mediaUploadMock.mockImplementation(
				( {
					onFileChange,
				}: {
					onFileChange: (
						files: Array< { id: number; url: string } >
					) => void;
				} ) => {
					onFileChange( [ { id: 99, url: uploadedUrl } ] );
				}
			);

			const onInsert = vi.fn();
			const { result } = renderHook( () => useMediaInsert( onInsert ) );

			const previewBlock = {
				clientId: 'client-1',
				name,
				isValid: true,
				attributes,
				innerBlocks: [],
			} as Block;

			act( () => {
				result.current.insert( previewBlock, 'item-1' );
			} );

			await waitFor( () =>
				expect( onInsert ).toHaveBeenCalledTimes( 1 )
			);

			expect( fetchSpy ).toHaveBeenCalledWith(
				attributes[ attrKey as keyof typeof attributes ]
			);
			expect( mediaUploadMock ).toHaveBeenCalledWith(
				expect.objectContaining( {
					allowedTypes: expectedAllowedTypes,
					filesList: [
						expect.objectContaining( { name: expectedFileName } ),
					],
				} )
			);
			expect( onInsert ).toHaveBeenCalledWith(
				expect.objectContaining( {
					name,
					attributes: expect.objectContaining( {
						id: 99,
						[ attrKey ]: uploadedUrl,
					} ),
				} )
			);
			expect( createSuccessNoticeMock ).toHaveBeenCalledWith(
				expectedNotice,
				{ type: 'snackbar', id: 'inserter-notice' }
			);
		}
	);

	it( 'handles empty upload results before onError without leaving insertingId set', async () => {
		fetchSpy.mockResolvedValue( {
			blob: async () => new Blob( [ 'data' ], { type: 'audio/mpeg' } ),
		} );
		mediaUploadMock.mockImplementation(
			( {
				onFileChange,
				onError,
			}: {
				onFileChange: ( files: Array< unknown > ) => void;
				onError: ( message: string ) => void;
			} ) => {
				onFileChange( [] );
				onError( 'Upload failed.' );
			}
		);

		const onInsert = vi.fn();
		const { result } = renderHook( () => useMediaInsert( onInsert ) );

		const previewBlock = {
			clientId: 'client-1',
			name: 'core/audio',
			isValid: true,
			attributes: { src: 'https://example.com/track.mp3' },
			innerBlocks: [],
		} as Block;

		act( () => {
			result.current.insert( previewBlock, 'item-1' );
		} );

		await waitFor( () =>
			expect( createErrorNoticeMock ).toHaveBeenCalledWith(
				'Upload failed.',
				{ type: 'snackbar', id: 'inserter-notice' }
			)
		);
		expect( onInsert ).not.toHaveBeenCalled();
		expect( result.current.insertingId ).toBeUndefined();
	} );
} );
