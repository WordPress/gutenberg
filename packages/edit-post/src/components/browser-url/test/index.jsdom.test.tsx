import { render, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock, MockInstance } from 'vitest';
import { useSelect } from '@wordpress/data';
import { default as BrowserURL, getPostEditURL } from '../';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '../../../../../data/src/components/use-select' ), () => ( {
	default: vi.fn(),
} ) );

const openRevisionMock = vi.hoisted( () => vi.fn() );

vi.mock( import( '../../../../../data/src/components/use-dispatch' ), () => ( {
	useDispatch: () =>
		( { openRevision: openRevisionMock } ) as ReturnType<
			typeof import( '../../../../../data/src/components/use-dispatch' ).useDispatch
		>,
} ) );

// The mocked dispatch object is not locked, so `unlock` is the identity.
vi.mock( import( '../../../lock-unlock' ), () => ( {
	lock: () => {},
	unlock: < T, >( object: unknown ) => object as T,
} ) );

function setupUseSelectMock( {
	postId,
	postStatus,
	currentRevisionId,
	isTemplate = false,
}: {
	postId: number;
	postStatus: string;
	currentRevisionId?: number | null;
	isTemplate?: boolean;
} ) {
	( useSelect as Mock ).mockImplementation( () => {
		return {
			postId,
			postStatus,
			currentRevisionId,
			isTemplate,
		};
	} );
}

function flushURLWrites() {
	act( () => vi.runAllTimers() );
}

describe( 'getPostEditURL', () => {
	it( 'should generate relative path with post and action arguments', () => {
		const url = getPostEditURL( 1 );

		expect( url ).toBe( 'post.php?post=1&action=edit' );
	} );
} );

describe( 'BrowserURL', () => {
	let replaceStateSpy: MockInstance< typeof window.history.replaceState >;

	beforeEach( () => {
		vi.useFakeTimers();
		replaceStateSpy = vi.spyOn( window.history, 'replaceState' );
		window.history.replaceState( {}, '', '/' );
		replaceStateSpy.mockReset();
		openRevisionMock.mockReset();
	} );

	afterEach( () => {
		act( () => vi.runOnlyPendingTimers() );
		vi.useRealTimers();
	} );

	it( 'not update URL if post is auto-draft', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'auto-draft',
		} );

		render( <BrowserURL /> );
		flushURLWrites();
		expect( replaceStateSpy ).not.toHaveBeenCalled();
	} );

	it( 'updates URL immediately if post is no longer auto-draft', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'auto-draft',
		} );
		const { rerender } = render( <BrowserURL /> );
		flushURLWrites();

		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
		} );

		rerender( <BrowserURL /> );
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 1 },
			'Post 1',
			'post.php?post=1&action=edit'
		);
	} );

	it( 'updates URL immediately if post ID changes', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
		} );
		const { rerender } = render( <BrowserURL /> );
		flushURLWrites();

		setupUseSelectMock( {
			postId: 2,
			postStatus: 'draft',
		} );
		replaceStateSpy.mockReset();

		rerender( <BrowserURL /> );
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 2 },
			'Post 2',
			'post.php?post=2&action=edit'
		);
	} );

	it( 'appends the revision arg while previewing a revision', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: 5,
		} );

		render( <BrowserURL /> );
		flushURLWrites();
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 1 },
			'Post 1',
			'post.php?post=1&action=edit&revision=5'
		);
	} );

	it( 'writes immediately after a quiet period', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: 5,
		} );
		const { rerender } = render( <BrowserURL /> );
		flushURLWrites();

		act( () => vi.advanceTimersByTime( 301 ) );
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: 6,
		} );
		replaceStateSpy.mockReset();

		rerender( <BrowserURL /> );
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 1 },
			'Post 1',
			'post.php?post=1&action=edit&revision=6'
		);
	} );

	it( 'opens the initial revision from the URL', () => {
		window.history.replaceState(
			{},
			'',
			'/wp-admin/post.php?post=1&action=edit&revision=7'
		);
		replaceStateSpy.mockReset();
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: null,
		} );

		render( <BrowserURL /> );
		expect( openRevisionMock ).toHaveBeenCalledWith( 7 );
	} );

	it( 'does not open the revision after restoring it on the classic screen', () => {
		// `revision.php` redirects back with `message=5&revision=<ID>`
		// after a restore. The revision ID identifies what was restored;
		// opening it would bounce back to the classic screen when visual
		// revisions are disabled.
		window.history.replaceState(
			{},
			'',
			'/wp-admin/post.php?post=1&action=edit&message=5&revision=7'
		);
		replaceStateSpy.mockReset();
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: null,
		} );

		render( <BrowserURL /> );
		flushURLWrites();
		expect( openRevisionMock ).not.toHaveBeenCalled();
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 1 },
			'Post 1',
			'post.php?post=1&action=edit'
		);
	} );

	it( 'removes the revision arg after exiting revisions mode', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: 5,
		} );
		const { rerender } = render( <BrowserURL /> );

		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			currentRevisionId: null,
		} );
		replaceStateSpy.mockReset();

		rerender( <BrowserURL /> );
		expect( replaceStateSpy ).not.toHaveBeenCalled();
		flushURLWrites();
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 1 },
			'Post 1',
			'post.php?post=1&action=edit'
		);
	} );

	it( 'does not update URL when editing a template or template part', () => {
		setupUseSelectMock( {
			postId: 42,
			postStatus: 'publish',
			isTemplate: true,
		} );

		render( <BrowserURL /> );
		flushURLWrites();
		expect( replaceStateSpy ).not.toHaveBeenCalled();
	} );

	it( 'preserves existing URL when switching from post to template focus mode', () => {
		setupUseSelectMock( {
			postId: 1,
			postStatus: 'draft',
			isTemplate: false,
		} );
		const { rerender } = render( <BrowserURL /> );
		flushURLWrites();
		expect( replaceStateSpy ).toHaveBeenCalledWith(
			{ id: 1 },
			'Post 1',
			'post.php?post=1&action=edit'
		);

		setupUseSelectMock( {
			postId: 42,
			postStatus: 'publish',
			isTemplate: true,
		} );
		replaceStateSpy.mockReset();

		rerender( <BrowserURL /> );
		flushURLWrites();
		expect( replaceStateSpy ).not.toHaveBeenCalled();
	} );
} );
