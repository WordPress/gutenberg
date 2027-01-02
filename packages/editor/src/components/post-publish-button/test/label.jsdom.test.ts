import { describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { useViewportMatch } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import PublishButtonLabel from '../label';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );
vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useViewportMatch: vi.fn() as unknown as typeof useViewportMatch,
} ) );

vi.mocked( useViewportMatch ).mockReturnValue( false );

describe( 'PublishButtonLabel', () => {
	it( 'should show publishing if publishing in progress', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
			isPublishing: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Publishing…' );
	} );

	it( 'should show saving if published and saving in progress', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
			isPublished: true,
			isSaving: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Saving…' );
	} );

	it( 'should show saving if scheduled and saving in progress', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
			isBeingScheduled: true,
			isSaving: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Saving…' );
	} );

	it( 'should show publish if not published and saving in progress', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
			isPublished: false,
			isSaving: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Publish' );
	} );

	it( 'should show submit for review for contributor', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: false,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Submit for Review' );
	} );

	it.each( [
		[ 'published', { isPublished: true } ],
		[ 'scheduled', { isScheduled: true, postStatus: 'future' } ],
	] )(
		'should show save for contributor if already %s, in any viewport',
		( _status, state ) => {
			( useSelect as Mock ).mockImplementation( () => ( {
				hasPublishAction: false,
				...state,
			} ) );
			expect( PublishButtonLabel() ).toBe( 'Save' );

			vi.mocked( useViewportMatch ).mockReturnValueOnce( true );
			expect( PublishButtonLabel() ).toBe( 'Save' );
		}
	);

	it( 'should show save for already published', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
			isPublished: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Save' );
	} );

	it( 'should show schedule for scheduled', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
			isBeingScheduled: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Schedule' );
	} );

	it( 'should show publish otherwise', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			hasPublishAction: true,
		} ) );
		const label = PublishButtonLabel();
		expect( label ).toBe( 'Publish' );
	} );
} );
