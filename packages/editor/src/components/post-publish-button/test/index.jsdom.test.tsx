import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { dispatch, select } from '@wordpress/data';
import PostPublishButton from '../';
import { store as editorStore } from '../../../store';
import {
	EDITOR_INTENT_EDIT,
	EDITOR_INTENT_SUGGEST,
} from '../../../store/constants';
import { unlock } from '../../../lock-unlock';

function setEditorIntent( intent: string ) {
	unlock( dispatch( editorStore ) ).setEditorIntent( intent );
}

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

// Suggesting is only offered with the Suggestion mode experiment on.
window.__experimentalSuggestionMode = true;

describe( 'PostPublishButton', () => {
	beforeEach( () => {
		// The intent is registry state, not a mock, so restoring the spies
		// doesn't reset what a previous test left behind. Reset it before
		// rendering, while nothing is mounted to react to the change.
		setEditorIntent( EDITOR_INTENT_EDIT );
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
			vi.spyOn(
				select( editorStore ),
				name as 'isSavingPost'
			) as unknown as Mock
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

		it( 'should be false while suggesting', () => {
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton /> );

			// The click opens the reason, so the control stays operable.
			expect( screen.getByRole( 'button' ) ).not.toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );

		it( 'should be false for the toggle while suggesting', () => {
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton isToggle /> );

			// The click opens the reason, so the control stays operable.
			expect( screen.getByRole( 'button' ) ).not.toHaveAttribute(
				'aria-disabled',
				'true'
			);
		} );
	} );

	describe( 'suggesting', () => {
		it( 'should not save the post when clicked', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button' ) );

			// `editPost` would drop the status but `savePost` would still
			// write the post to the server as a draft.
			expect( dispatch( editorStore ).editPost ).not.toHaveBeenCalled();
			expect( dispatch( editorStore ).savePost ).not.toHaveBeenCalled();
		} );

		it( 'should not open the entities save panel when clicked', async () => {
			const user = userEvent.setup();
			const setEntitiesSavedStatesCallback = vi.fn();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'hasNonPostEntityChanges', true );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render(
				<PostPublishButton
					setEntitiesSavedStatesCallback={
						setEntitiesSavedStatesCallback
					}
				/>
			);

			await user.click( screen.getByRole( 'button' ) );

			// A dirty non-post entity would otherwise send the click straight
			// into the "Are you ready to save?" dialog.
			expect( setEntitiesSavedStatesCallback ).not.toHaveBeenCalled();
			expect( dispatch( editorStore ).savePost ).not.toHaveBeenCalled();
		} );

		it( 'should keep its visible label as its accessible name', () => {
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton /> );

			expect(
				screen.getByRole( 'button', { name: 'Publish' } )
			).toBeVisible();
		} );

		it( 'should say where to change the status when clicked', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton /> );

			// The reason opens on click rather than in a tooltip, so it is
			// reachable by touch and assistive technology alike.
			const button = screen.getByRole( 'button', { name: 'Publish' } );
			expect( button ).not.toHaveAttribute( 'aria-disabled', 'true' );

			await user.click( button );

			expect( button ).toHaveAttribute( 'aria-expanded', 'true' );
			expect(
				screen.getByText(
					'Switch to Editing to change the post status.'
				)
			).toBeVisible();
		} );

		it( 'should stay enabled when the click would only save', () => {
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isCurrentPostPublished', true );
			mockSelector( 'getEditedPostAttribute', 'publish' );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton /> );

			// Suggestions write their markers into the post content, and
			// there is no save lock while suggesting, so a published post
			// has to stay saveable or the suggester is trapped behind an
			// unsaved-changes warning.
			const button = screen.getByRole( 'button', { name: 'Save' } );
			expect( button ).toHaveAttribute( 'aria-disabled', 'false' );
			expect( button ).not.toHaveAccessibleDescription();
		} );

		it( 'should save a published post when clicked', async () => {
			const user = userEvent.setup();
			mockHasPublishAction( true );
			mockSelector( 'isEditedPostPublishable', true );
			mockSelector( 'isEditedPostSaveable', true );
			mockSelector( 'isCurrentPostPublished', true );
			mockSelector( 'getEditedPostAttribute', 'publish' );
			setEditorIntent( EDITOR_INTENT_SUGGEST );

			render( <PostPublishButton /> );

			await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

			expect( dispatch( editorStore ).savePost ).toHaveBeenCalled();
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
