import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dispatch, resolveSelect, select, subscribe } from '@wordpress/data';
import getInserterMediaCategories from '..';

vi.mock( import( '@wordpress/data' ), () => ( {
	dispatch: vi.fn(),
	resolveSelect: vi.fn(),
	select: vi.fn(),
	subscribe: vi.fn(),
} ) );

vi.mock( import( '@wordpress/core-data' ), ( () => ( {
	store: 'core',
} ) ) as never );

describe( 'getInserterMediaCategories', () => {
	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'does not include attached images for non-numeric post IDs', () => {
		const categories = getInserterMediaCategories(
			'wp_template//theme//home'
		);

		expect(
			categories.some(
				( category ) => category.name === 'attached-images'
			)
		).toBe( false );
	} );

	it( 'fetches images attached to the current post', async () => {
		const getEntityRecords = vi.fn().mockResolvedValue( [
			{
				id: 10,
				source_url: 'https://example.com/image.jpg',
				alt_text: 'Alt text',
				media_details: {
					sizes: {
						medium: {
							source_url: 'https://example.com/image-medium.jpg',
						},
					},
				},
				caption: {
					raw: 'Caption',
				},
			},
		] );
		vi.mocked( resolveSelect ).mockReturnValue( {
			getEntityRecords,
		} as never );
		const getEntityRecordsTotalItems = vi.fn().mockReturnValue( 1 );
		const getEntityRecordsTotalPages = vi.fn().mockReturnValue( 1 );
		vi.mocked( select ).mockReturnValue( {
			getEntityRecordsTotalItems,
			getEntityRecordsTotalPages,
		} as never );

		const [ attachedImagesCategory ] = getInserterMediaCategories(
			42,
			'Post'
		);
		const results = await attachedImagesCategory.fetch!( { per_page: 20 } );

		const expectedQuery = {
			per_page: 20,
			media_type: 'image',
			parent: 42,
			orderby: 'date',
		};
		expect( getEntityRecords ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			expectedQuery
		);
		// Totals are read with the same final query so their cache key matches.
		expect( getEntityRecordsTotalItems ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			expectedQuery
		);
		expect( getEntityRecordsTotalPages ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			expectedQuery
		);
		expect( results ).toEqual( {
			mediaItems: [
				expect.objectContaining( {
					id: 10,
					url: 'https://example.com/image.jpg',
					previewUrl: 'https://example.com/image-medium.jpg',
					alt: 'Alt text',
					caption: 'Caption',
				} ),
			],
			totalItems: 1,
			totalPages: 1,
		} );
	} );

	it.each( [
		{ search: 'apple', expectedOrderby: 'relevance' },
		{ search: '   ', expectedOrderby: 'date' },
		{ search: '0', expectedOrderby: 'date' },
	] )(
		'orders a search for "$search" by $expectedOrderby',
		async ( { search, expectedOrderby } ) => {
			const getEntityRecords = vi.fn().mockResolvedValue( [] );
			vi.mocked( resolveSelect ).mockReturnValue( {
				getEntityRecords,
			} as never );
			vi.mocked( select ).mockReturnValue( {
				getEntityRecordsTotalItems: vi.fn(),
				getEntityRecordsTotalPages: vi.fn(),
			} as never );

			const images = getInserterMediaCategories( 42, 'Post' ).find(
				( category ) => category.name === 'images'
			);
			await images!.fetch!( { per_page: 20, search } );

			expect( getEntityRecords ).toHaveBeenCalledWith(
				'postType',
				'attachment',
				expect.objectContaining( { orderby: expectedOrderby } )
			);
		}
	);

	it( 'attaches and detaches attachment records', async () => {
		const saveEntityRecord = vi.fn().mockResolvedValue( {} );
		vi.mocked( dispatch ).mockReturnValue( { saveEntityRecord } as never );

		const [ attachedImagesCategory ] = getInserterMediaCategories(
			42,
			'Post'
		);
		const attachedCount = await attachedImagesCategory.attach!( [
			// Classic media modal items expose `type`.
			{ id: 10, type: 'image' },
			{ id: 11, type: 'image' },
			{ id: 10, type: 'image' },
			// Non-image (e.g. a PDF uploaded via the picker) is skipped.
			{ id: 12, type: 'application' },
			{},
			// DataViews-driven modal items are REST attachments: `type` is the
			// post type ('attachment'), and the media type lives in
			// `media_type`/`mime_type`. These must still gate to images.
			{
				id: 13,
				type: 'attachment',
				media_type: 'image',
				mime_type: 'image/png',
			},
			{ id: 14, type: 'attachment', mime_type: 'image/jpeg' },
			{
				id: 15,
				type: 'attachment',
				media_type: 'file',
				mime_type: 'application/pdf',
			},
		] );
		await attachedImagesCategory.detach!( { id: 11 } );

		expect( attachedCount ).toBe( 4 );
		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			{
				id: 10,
				post: 42,
			},
			{ throwOnError: true }
		);
		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			{
				id: 11,
				post: 42,
			},
			{ throwOnError: true }
		);
		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			{
				id: 11,
				post: 0,
			},
			{ throwOnError: true }
		);
		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			{
				id: 13,
				post: 42,
			},
			{ throwOnError: true }
		);
		expect( saveEntityRecord ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			{
				id: 14,
				post: 42,
			},
			{ throwOnError: true }
		);
		expect( saveEntityRecord ).not.toHaveBeenCalledWith(
			'postType',
			'attachment',
			expect.objectContaining( { id: 12 } ),
			expect.anything()
		);
		expect( saveEntityRecord ).not.toHaveBeenCalledWith(
			'postType',
			'attachment',
			expect.objectContaining( { id: 15 } ),
			expect.anything()
		);
		expect( saveEntityRecord ).toHaveBeenCalledTimes( 5 );
	} );

	it( 'refetches on the resolved -> unresolved edge and unsubscribes', () => {
		let listener: ( () => void ) | undefined;
		const unsubscribe = vi.fn();
		vi.mocked( subscribe ).mockImplementation( ( cb ) => {
			listener = cb;
			return unsubscribe;
		} );
		// Starts resolved: the grid has already fetched this query.
		let resolved = true;
		const hasFinishedResolution = vi
			.fn()
			.mockImplementation( () => resolved );
		vi.mocked( select ).mockReturnValue( {
			hasFinishedResolution,
		} as never );

		const [ attachedImagesCategory ] = getInserterMediaCategories(
			42,
			'Post'
		);
		const onChange = vi.fn();
		const returnedUnsubscribe = attachedImagesCategory.subscribe!(
			onChange,
			{ per_page: 20 }
		);

		// The watched query args must match what `fetch`/`coreMediaFetch`
		// resolves, since `invalidateResolution` keys on deep argument equality.
		expect( hasFinishedResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			[
				'postType',
				'attachment',
				{
					per_page: 20,
					media_type: 'image',
					parent: 42,
					orderby: 'date',
				},
			]
		);

		// Invalidation (resolved -> unresolved) triggers a single refetch.
		resolved = false;
		listener?.();
		expect( onChange ).toHaveBeenCalledTimes( 1 );

		// Still unresolved: no new edge, so no extra refetch.
		listener?.();
		expect( onChange ).toHaveBeenCalledTimes( 1 );

		// Refetch resolves it again (unresolved -> resolved): still no refetch,
		// so there's no loop.
		resolved = true;
		listener?.();
		expect( onChange ).toHaveBeenCalledTimes( 1 );

		// A subsequent invalidation fires again.
		resolved = false;
		listener?.();
		expect( onChange ).toHaveBeenCalledTimes( 2 );

		expect( returnedUnsubscribe ).toBe( unsubscribe );
	} );

	it( 'subscribes plain core-media categories and opts external sources out', () => {
		let listener: ( () => void ) | undefined;
		vi.mocked( subscribe ).mockImplementation( ( cb ) => {
			listener = cb;
			return vi.fn();
		} );
		let resolved = true;
		const hasFinishedResolution = vi
			.fn()
			.mockImplementation( () => resolved );
		vi.mocked( select ).mockReturnValue( {
			hasFinishedResolution,
		} as never );

		const categories = getInserterMediaCategories( 42, 'Post' );
		const images = categories.find(
			( category ) => category.name === 'images'
		);
		const openverse = categories.find(
			( category ) => category.name === 'openverse'
		);

		const onChange = vi.fn();
		images?.subscribe?.( onChange, { per_page: 20 } );

		// The Images source watches its own query (no `parent`) and still
		// refetches on invalidation, since uploads land in the attachment cache.
		expect( hasFinishedResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			[
				'postType',
				'attachment',
				{
					per_page: 20,
					media_type: 'image',
					orderby: 'date',
				},
			]
		);
		resolved = false;
		listener?.();
		expect( onChange ).toHaveBeenCalledTimes( 1 );

		// Openverse is an external resource, not core-data-backed, so it exposes
		// no `subscribe` and the panel leaves it alone.
		expect( openverse?.subscribe ).toBeUndefined();
	} );

	it( 'words the empty state from the post type label', () => {
		const [ attachedImagesCategory ] = getInserterMediaCategories(
			42,
			'Page'
		);

		expect( attachedImagesCategory.emptyMessage ).toBe(
			'No images attached to this Page.'
		);
	} );

	it( 'only queries the file media types the site allows', () => {
		vi.mocked( subscribe ).mockReturnValue( vi.fn() );
		const hasFinishedResolution = vi.fn().mockReturnValue( true );
		vi.mocked( select ).mockReturnValue( { hasFinishedResolution } );

		const getFilesQuery = (
			allowedMimeTypes?: Record< string, string >
		) => {
			const files = getInserterMediaCategories(
				42,
				'Post',
				allowedMimeTypes
			).find( ( category ) => category.name === 'files' );
			files?.subscribe?.( vi.fn() );
			return files && hasFinishedResolution.mock.lastCall?.[ 1 ][ 2 ];
		};

		expect( getFilesQuery()?.media_type ).toEqual( [
			'application',
			'text',
		] );
		expect(
			getFilesQuery( { pdf: 'application/pdf', jpg: 'image/jpeg' } )
				?.media_type
		).toEqual( [ 'application' ] );
		expect(
			getFilesQuery( { txt: 'text/plain', jpg: 'image/jpeg' } )
				?.media_type
		).toEqual( [ 'text' ] );
		expect( getFilesQuery( { jpg: 'image/jpeg' } ) ).toBeUndefined();
	} );

	it( 'excludes attached images when there is no viewable post type label', () => {
		// The label is empty for non-viewable post types (synced patterns,
		// navigation, templates) and before the record resolves.
		const categories = getInserterMediaCategories( 42, undefined );

		expect(
			categories.some(
				( category ) => category.name === 'attached-images'
			)
		).toBe( false );
	} );
} );
