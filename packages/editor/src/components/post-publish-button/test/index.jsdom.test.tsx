import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import { store as uploadStore } from '@wordpress/upload-media';
import PostPublishButton from '../';
import { store as editorStore } from '../../../store';
import { unlock } from '../../../lock-unlock';

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'PostPublishButton', () => {
	beforeEach( () => {
		vi.spyOn( select( editorStore ), 'getCurrentPost' ).mockReturnValue( {
			_links: {},
		} as never );
		vi.spyOn( dispatch( editorStore ), 'editPost' ).mockImplementation(
			() => Promise.resolve()
		);
		vi.spyOn( dispatch( editorStore ), 'savePost' ).mockImplementation(
			() => Promise.resolve()
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	function mockSelector( name: string, value: unknown ) {
		(
			vi.spyOn( select( editorStore ), name as 'isSavingPost' ) as Mock
		 ).mockReturnValue( value );
	}

	function mockHasPublishAction( hasPublishAction: boolean ) {
		vi.spyOn( select( editorStore ), 'getCurrentPost' ).mockReturnValue( {
			_links: hasPublishAction ? { 'wp:action-publish': true } : {},
		} as never );
	}

	describe( 'aria-disabled', () => {
		it( 'should be true if post is currently saving', () => {
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isSavingPost', true );

			render( <PostPublishButton /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		it( 'should be true if post is not publishable and not forceIsDirty', () => {
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', false );

			render( <PostPublishButton forceIsDirty={ false } /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		it( 'should be true if post is not saveable', () => {
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', false );

			render( <PostPublishButton /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		it( 'should be true if post saving is locked', () => {
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isPostSavingLocked', true );

			render( <PostPublishButton /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		it.each( [ false, true ] )(
			'should be true while media is uploading (isToggle: %s)',
			( isToggle ) => {
				mockSelector( 'isEditedPostPublishable', true );
				mockSelector( 'isEditedPostSaveable', true );
				vi.spyOn(
					select( uploadStore ),
					'isUploading'
				).mockReturnValue( true );

				render( <PostPublishButton isToggle={ isToggle } /> );

				expect( screen.getByRole( 'button' ) ).toHaveAttribute(
					'aria-disabled',
					'true'
				);
			}
		);

		it.each( [ false, true ] )(
			'should be true until interrupted uploads are resumed or discarded (isToggle: %s)',
			async ( isToggle ) => {
				mockSelector( 'isEditedPostPublishable', true );
				mockSelector( 'isEditedPostSaveable', true );
				const { setInterruptedItems, discardInterruptedUploads } =
					unlock( dispatch( uploadStore ) );
				setInterruptedItems( [ { id: 'interrupted' } ] );

				render( <PostPublishButton isToggle={ isToggle } /> );

				const button = screen.getByRole( 'button' );
				expect( button ).toHaveAttribute( 'aria-disabled', 'true' );

				await act( () => discardInterruptedUploads() );

				expect( button ).toHaveAttribute( 'aria-disabled', 'false' );
			}
		);

		it( 'should be true if a non-post entity is being saved', () => {
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isSavingNonPostEntityChanges', true );

			render( <PostPublishButton /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		it( 'should be false if post is saveable but not publishable and forceIsDirty is true', () => {
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', false );

			render( <PostPublishButton forceIsDirty /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'false'
			);
		} );

		it( 'should be false if post is publishave and saveable', () => {
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );

			render( <PostPublishButton /> );

			expect( screen.getByRole( 'button' ) ).toHaveAttribute(
				'aria-disabled',
				'false'
			);
		} );
	} );

	describe( 'publish status', () => {
		it( 'should be pending for contributor', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( false );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', true );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button' ) );

			expect( dispatch( editorStore ).editPost ).toHaveBeenCalledWith(
				{ status: 'pending' },
				{ undoIgnore: true }
			);
		} );

		it( 'should be future for scheduled post', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostBeingScheduled', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', true );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button' ) );

			expect( dispatch( editorStore ).editPost ).toHaveBeenCalledWith(
				{ status: 'future' },
				{ undoIgnore: true }
			);
		} );

		it( 'should be private for private visibility', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'getEditedPostVisibility', 'private' );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', true );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button' ) );

			expect( dispatch( editorStore ).editPost ).toHaveBeenCalledWith(
				{ status: 'private' },
				{ undoIgnore: true }
			);
		} );

		it( 'should be publish otherwise', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', true );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button' ) );

			expect( dispatch( editorStore ).editPost ).toHaveBeenCalledWith(
				{ status: 'publish' },
				{ undoIgnore: true }
			);
		} );
	} );

	describe( 'click', () => {
		it( 'should save with status', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isEditedPostPublishable', true );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button' ) );

			expect( dispatch( editorStore ).editPost ).toHaveBeenCalledWith(
				{ status: 'publish' },
				{ undoIgnore: true }
			);
			expect( dispatch( editorStore ).savePost ).toHaveBeenCalled();
		} );
	} );

	it( 'should have save modifier class', () => {
		mockSelector( 'isSavingPost', true );
		mockSelector( 'isCurrentPostPublished', true );

		render( <PostPublishButton /> );

		expect( screen.getByRole( 'button' ) ).toHaveClass( 'is-busy' );
	} );
} );
