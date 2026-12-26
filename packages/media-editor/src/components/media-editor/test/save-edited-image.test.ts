import { beforeEach, describe, expect, it, vi } from 'vitest';
import apiFetch from '@wordpress/api-fetch';
import { getMetadataEdits, saveEditedImage } from '../save-edited-image';

const {
	mockEditImageClientSide,
	mockGetEdits,
	mockGetEntityRecord,
	mockReceiveEntityRecords,
} = vi.hoisted( () => ( {
	mockEditImageClientSide: vi.fn(),
	mockGetEdits: vi.fn(),
	mockGetEntityRecord: vi.fn(),
	mockReceiveEntityRecords: vi.fn(),
} ) );

vi.mock( import( '@wordpress/api-fetch' ) );
vi.mock(
	import( '@wordpress/core-data' ),
	() =>
		( {
			store: 'core',
		} ) as unknown as typeof import( '@wordpress/core-data' )
);
vi.mock( import( '../edit-image-client-side' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	editImageClientSide: mockEditImageClientSide,
} ) );

const mockApiFetch = vi.mocked( apiFetch );

const registry = {
	select: () => ( { getEntityRecordNonTransientEdits: mockGetEdits } ),
	resolveSelect: () => ( { getEntityRecord: mockGetEntityRecord } ),
	dispatch: () => ( { receiveEntityRecords: mockReceiveEntityRecords } ),
} as unknown as Parameters< typeof saveEditedImage >[ 0 ][ 'registry' ];

const media = {
	id: 10,
	source_url: 'https://example.com/wp-content/uploads/2026/09/photo.jpg',
	mime_type: 'image/jpeg',
	title: { raw: 'A photo', rendered: 'A photo' },
	alt_text: 'Alt',
	post: 3,
};

const modifiers = [
	{
		type: 'flip' as const,
		args: { flip: { horizontal: true, vertical: false } },
	},
];

const args = {
	registry,
	id: media.id,
	url: media.source_url,
	media,
	modifiers,
};

describe( 'getMetadataEdits', () => {
	it( 'keeps only the fields the /edit endpoint accepts', () => {
		expect(
			getMetadataEdits( { title: 'New', slug: 'ignored' }, media )
		).toEqual( { title: 'New', post: 3 } );
	} );

	it( 'keeps an explicit unattached post', () => {
		expect( getMetadataEdits( { post: 0 }, media ) ).toEqual( {
			post: 0,
		} );
	} );
} );

describe( 'saveEditedImage', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockGetEdits.mockReturnValue( { alt_text: 'Edited alt' } );
	} );

	it( 'resolves the attachment the browser-side edit created', async () => {
		const edited = { id: 11, source_url: 'photo-edited.jpg' };
		mockEditImageClientSide.mockResolvedValue( 11 );
		mockGetEntityRecord.mockResolvedValue( edited );

		expect( await saveEditedImage( args ) ).toBe( edited );
		expect( mockEditImageClientSide ).toHaveBeenCalledWith(
			expect.objectContaining( {
				media,
				modifiers,
				additionalData: expect.objectContaining( {
					alt_text: 'Edited alt',
					title: 'A photo',
					parent_image: 10,
				} ),
			} )
		);
		expect( mockGetEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			11
		);
		expect( mockApiFetch ).not.toHaveBeenCalled();
	} );

	it( 'falls back to the /edit endpoint and stores its result', async () => {
		const edited = { id: 12, source_url: 'photo-edited.jpg' };
		mockEditImageClientSide.mockResolvedValue( null );
		mockApiFetch.mockResolvedValue( edited );

		expect( await saveEditedImage( args ) ).toBe( edited );
		expect( mockApiFetch ).toHaveBeenCalledWith( {
			path: '/wp/v2/media/10/edit',
			method: 'POST',
			data: {
				src: media.source_url,
				modifiers,
				alt_text: 'Edited alt',
				post: 3,
			},
		} );
		expect( mockReceiveEntityRecords ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			edited,
			undefined,
			true
		);
	} );

	it( 'goes to the /edit endpoint without an attachment record', async () => {
		mockApiFetch.mockResolvedValue( { id: 12 } );

		await saveEditedImage( { ...args, media: undefined } );

		expect( mockEditImageClientSide ).not.toHaveBeenCalled();
		expect( mockApiFetch ).toHaveBeenCalled();
	} );

	it( 'rejects when the browser-side upload fails', async () => {
		mockEditImageClientSide.mockRejectedValue(
			new Error( 'Upload failed' )
		);

		await expect( saveEditedImage( args ) ).rejects.toThrow(
			'Upload failed'
		);
		expect( mockApiFetch ).not.toHaveBeenCalled();
	} );
} );
