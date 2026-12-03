import { describe, expect, it, vi } from 'vitest';
import invalidateAttachmentResolutions from '../invalidate-attachment-resolutions';
import type { MediaAttachRegistry } from '../types';

vi.mock(
	import( '@wordpress/core-data' ),
	() =>
		( {
			store: {},
		} ) as unknown as typeof import( '@wordpress/core-data' )
);

/**
 * Builds a registry stub whose `getCachedResolvers().getEntityRecords` returns
 * the supplied map, and records the invalidations.
 *
 * @param entityRecords Cached `getEntityRecords` resolutions.
 */
function createRegistry(
	entityRecords: Map< unknown[], unknown > | undefined
) {
	const invalidateResolution = vi.fn();

	const registry = {
		select: () => ( {
			getCachedResolvers: () => ( { getEntityRecords: entityRecords } ),
		} ),
		dispatch: () => ( { invalidateResolution } ),
	} as unknown as MediaAttachRegistry;

	return { registry, invalidateResolution };
}

describe( 'invalidateAttachmentResolutions', () => {
	/**
	 * Clearing every `getEntityRecords` resolution would be simpler, but it would
	 * take unrelated entity types with it. Clearing one exact query would miss
	 * the paginated and filtered variants other components hold.
	 */
	it( 'clears every attachment query and nothing else', () => {
		const attachmentsPage1 = [ 'postType', 'attachment', { parent: 1 } ];
		const attachmentsPage2 = [
			'postType',
			'attachment',
			{ parent: 1, page: 2 },
		];
		const posts = [ 'postType', 'post', { per_page: 10 } ];

		const { registry, invalidateResolution } = createRegistry(
			new Map< unknown[], unknown >( [
				[ attachmentsPage1, {} ],
				[ attachmentsPage2, {} ],
				[ posts, {} ],
			] )
		);

		invalidateAttachmentResolutions( registry );

		expect( invalidateResolution ).toHaveBeenCalledTimes( 2 );
		expect( invalidateResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			attachmentsPage1
		);
		expect( invalidateResolution ).toHaveBeenCalledWith(
			'getEntityRecords',
			attachmentsPage2
		);
		expect( invalidateResolution ).not.toHaveBeenCalledWith(
			'getEntityRecords',
			posts
		);
	} );

	it( 'does nothing when no queries have resolved', () => {
		const { registry, invalidateResolution } = createRegistry( undefined );

		invalidateAttachmentResolutions( registry );

		expect( invalidateResolution ).not.toHaveBeenCalled();
	} );
} );
