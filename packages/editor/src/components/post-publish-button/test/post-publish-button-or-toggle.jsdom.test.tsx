import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useViewportMatch } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import PostPublishButtonOrToggle from '../post-publish-button-or-toggle';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '@wordpress/compose' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useViewportMatch: vi.fn() as unknown as typeof useViewportMatch,
} ) );
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

describe( 'PostPublishButtonOrToggle should render a', () => {
	afterEach( () => {
		vi.mocked( useViewportMatch ).mockRestore();
	} );

	it( 'button when the post is published (1)', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			isPublished: true,
		} ) );
		render( <PostPublishButtonOrToggle /> );
		expect(
			screen.getByRole( 'button', { name: 'Submit for Review' } )
		).toBeVisible();
	} );

	it( 'button when the post is scheduled (2)', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			isScheduled: true,
			isBeingScheduled: true,
		} ) );
		render( <PostPublishButtonOrToggle /> );
		expect(
			screen.getByRole( 'button', { name: 'Submit for Review' } )
		).toBeVisible();
	} );

	it( 'button when the post is pending and cannot be published but the viewport is >= medium (3)', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			isPending: true,
			hasPublishAction: false,
		} ) );
		render( <PostPublishButtonOrToggle /> );

		expect(
			screen.getByRole( 'button', { name: 'Submit for Review' } )
		).toBeVisible();
	} );

	it( 'toggle when post is not (1), (2), (3), the viewport is <= medium, and the publish sidebar is enabled', () => {
		vi.mocked( useViewportMatch ).mockReturnValue( true );
		( useSelect as Mock ).mockImplementation( () => ( {
			isPublishSidebarEnabled: true,
		} ) );
		// @ts-expect-error Legacy test prop.
		render( <PostPublishButtonOrToggle isPublishSidebarEnabled /> );
		expect(
			screen.getByRole( 'button', { name: 'Publish' } )
		).toBeVisible();
	} );

	it( 'button when post is not (1), (2), (3), the viewport is >= medium, and the publish sidebar is disabled', () => {
		( useSelect as Mock ).mockImplementation( () => ( {
			isPublishSidebarEnabled: false,
		} ) );
		render( <PostPublishButtonOrToggle /> );
		expect(
			screen.getByRole( 'button', { name: 'Submit for Review' } )
		).toBeVisible();
	} );
} );
