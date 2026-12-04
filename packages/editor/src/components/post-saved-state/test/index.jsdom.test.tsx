import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useViewportMatch } from '@wordpress/compose';
import { useSelect } from '@wordpress/data';
import PostSavedState from '../';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

const mockSavePost = vi.fn();

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	return {
		...( await importOriginal() ),
		useDispatch: () => ( { savePost: mockSavePost } ),
		useDispatchWithMap: vi.fn(),
		useSelect: vi.fn(),
	} as Awaited< ReturnType< typeof importOriginal > >;
} );

vi.mock(
	import( '@wordpress/compose' ),
	async ( importOriginal ) =>
		( {
			...( await importOriginal() ),
			useViewportMatch: vi.fn(),
		} ) as unknown as Awaited< ReturnType< typeof importOriginal > >
);

vi.mock(
	import( '@wordpress/icons' ),
	async ( importOriginal ) =>
		( {
			...( await importOriginal() ),
			Icon: () => <div data-testid="test-icon" />,
		} ) as unknown as Awaited< ReturnType< typeof importOriginal > >
);

describe( 'PostSavedState', () => {
	it( 'should display saving while save in progress, even if not saveable', () => {
		vi.mocked( useSelect ).mockImplementation( () => ( {
			isDirty: false,
			isNew: true,
			isSaveable: false,
			isSaving: true,
			postStatus: 'draft',
		} ) );

		render( <PostSavedState /> );

		expect(
			screen.getByRole( 'button', { name: /Saving/i } )
		).toBeVisible();
	} );

	it( 'returns a disabled button if the post is not saveable', () => {
		vi.mocked( useSelect ).mockImplementation( () => ( {
			isDirty: false,
			isNew: true,
			isSaveable: false,
			isSaving: false,
			postStatus: 'draft',
		} ) );

		render( <PostSavedState /> );

		expect( screen.getByRole( 'button' ) ).toMatchSnapshot();
	} );

	it( 'returns a disabled button while a non-post entity is being saved', () => {
		vi.mocked( useSelect ).mockImplementation( () => ( {
			isDirty: true,
			isNew: false,
			isSaveable: true,
			isSaving: false,
			isSavingNonPostEntityChanges: true,
			postStatus: 'draft',
		} ) );

		render( <PostSavedState /> );

		expect( screen.getByRole( 'button' ) ).toHaveAttribute(
			'aria-disabled',
			'true'
		);
	} );

	it( 'should return Saved text if not new and not dirty', () => {
		vi.mocked( useSelect ).mockImplementation( () => ( {
			isDirty: false,
			isNew: false,
			isSaveable: true,
			isSaving: false,
			postStatus: 'draft',
		} ) );

		render( <PostSavedState /> );

		const button = screen.getByRole( 'button' );

		expect( within( button ).getByTestId( 'test-icon' ) ).toBeVisible();
		expect( within( button ).getByText( 'Saved' ) ).toBeVisible();
	} );

	it( 'should return Save button if edits to be saved', async () => {
		const user = userEvent.setup();

		vi.mocked( useSelect ).mockImplementation( () => ( {
			isDirty: true,
			isNew: false,
			isSaveable: true,
			isSaving: false,
			postStatus: 'draft',
		} ) );

		// Simulate the viewport being considered large.
		vi.mocked( useViewportMatch ).mockImplementation( () => true );

		render( <PostSavedState /> );

		const button = screen.getByRole( 'button' );

		expect( button ).toMatchSnapshot();

		await user.click( button );

		expect( mockSavePost ).toHaveBeenCalled();

		// Regression: Verify the event object is not passed to prop callback.
		expect( mockSavePost.mock.calls[ 0 ] ).toEqual( [] );
	} );
} );
