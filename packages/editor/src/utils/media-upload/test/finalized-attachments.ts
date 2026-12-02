import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import type { Attachment } from '@wordpress/core-data';
import { dispatch } from '@wordpress/data';
import {
	receiveFinalizedAttachment,
	consumeFinalizedAttachment,
} from '../finalized-attachments';

vi.mock( import( '@wordpress/data' ), () => ( {
	dispatch: vi.fn(),
} ) );

vi.mock(
	import( '@wordpress/core-data' ),
	() =>
		( {
			store: 'core',
		} ) as unknown as typeof import( '@wordpress/core-data' )
);

const receiveEntityRecords = vi.fn();

describe( 'receiveFinalizedAttachment', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		( dispatch as unknown as Mock ).mockReturnValue( {
			receiveEntityRecords,
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
		} );
	} );

	afterEach( () => {
		// Leave no entry behind for the next test.
		consumeFinalizedAttachment( 123 );
	} );

	it( 'receives the record under both queries the editor resolves attachments with', async () => {
		const record: Partial< Attachment > = {
			id: 123,
			media_details: {
				sizes: {
					full: {
						file: 'image.jpg',
						width: 1024,
						height: 768,
						mime_type: 'image/jpeg',
						source_url: 'https://example.com/image.jpg',
					},
				},
			},
		};

		await receiveFinalizedAttachment( record );

		expect( receiveEntityRecords ).toHaveBeenCalledTimes( 2 );
		expect( receiveEntityRecords ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			record,
			{ context: 'view' }
		);
		expect( receiveEntityRecords ).toHaveBeenCalledWith(
			'postType',
			'attachment',
			record,
			undefined
		);
	} );

	it( 'receives the record on its own, so list queries are left alone', async () => {
		// core-data only merges an item list into a query's results when the
		// received items are an array; a lone record must stay a lone record.
		await receiveFinalizedAttachment( { id: 123 } );

		for ( const call of receiveEntityRecords.mock.calls ) {
			expect( Array.isArray( call[ 2 ] ) ).toBe( false );
		}
	} );

	it( 'ignores a response without an ID', async () => {
		await receiveFinalizedAttachment( {} );
		await receiveFinalizedAttachment(
			undefined as unknown as Partial< Attachment >
		);

		expect( receiveEntityRecords ).not.toHaveBeenCalled();
	} );
} );

describe( 'consumeFinalizedAttachment', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		( dispatch as unknown as Mock ).mockReturnValue( {
			receiveEntityRecords,
			__unstableAcquireStoreLock: vi.fn(),
			__unstableReleaseStoreLock: vi.fn(),
		} );
	} );

	it( 'reports an attachment whose finalized record was received', async () => {
		await receiveFinalizedAttachment( { id: 456 } );

		expect( consumeFinalizedAttachment( 456 ) ).toBe( true );
	} );

	it( 'reports an attachment that was never finalized', () => {
		expect( consumeFinalizedAttachment( 789 ) ).toBe( false );
	} );

	it( 'forgets the attachment once consumed, so a later upload is not skipped', async () => {
		await receiveFinalizedAttachment( { id: 456 } );

		expect( consumeFinalizedAttachment( 456 ) ).toBe( true );
		expect( consumeFinalizedAttachment( 456 ) ).toBe( false );
	} );
} );
