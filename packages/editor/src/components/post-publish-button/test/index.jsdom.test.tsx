import {
	afterAll,
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from 'vitest';
import type { Mock } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { store as coreStore } from '@wordpress/core-data';
import { dispatch, select } from '@wordpress/data';
import PostPublishButton from '../';
import { store as editorStore } from '../../../store';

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

describe( 'PostPublishButton for a user who can edit but not publish the post', () => {
	const POST_ID = 1;

	beforeEach( () => {
		dispatch( coreStore ).addEntities( [
			{ kind: 'postType', name: 'post', baseURL: '/wp/v2/posts' },
		] );
		vi.spyOn( dispatch( editorStore ), 'savePost' ).mockImplementation(
			() => Promise.resolve()
		);
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	afterAll( () => {
		// The other tests in this file expect no current post.
		dispatch( coreStore ).clearEntityRecordEdits(
			'postType',
			'post',
			POST_ID
		);
		dispatch( editorStore ).setEditedPost( null, null );
	} );

	function setupPost( status: string, edits: Record< string, unknown > ) {
		dispatch( coreStore ).clearEntityRecordEdits(
			'postType',
			'post',
			POST_ID
		);
		dispatch( coreStore ).receiveEntityRecords( 'postType', 'post', {
			id: POST_ID,
			type: 'post',
			status,
			title: { raw: 'Title' },
			content: { raw: '' },
			excerpt: { raw: '' },
			date:
				status === 'future'
					? '2100-01-01T00:00:00'
					: '2020-01-01T00:00:00',
			_links: {},
		} );
		dispatch( editorStore ).setEditedPost( 'post', POST_ID );
		dispatch( editorStore ).editPost( edits );
	}

	it.each( [ 'publish', 'private', 'future' ] )(
		'should save without changing the status if it is %s',
		async ( status ) => {
			const user = userEvent.setup();
			setupPost( status, { title: 'New title' } );

			render( <PostPublishButton /> );
			await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

			expect( select( editorStore ).getPostEdits() ).toEqual( {
				title: 'New title',
			} );
			expect( dispatch( editorStore ).savePost ).toHaveBeenCalled();
		}
	);

	it( 'should respect an explicitly changed status', async () => {
		const user = userEvent.setup();
		setupPost( 'publish', { status: 'draft' } );

		render( <PostPublishButton /> );
		await user.click( screen.getByRole( 'button', { name: 'Save' } ) );

		expect( select( editorStore ).getPostEdits() ).toEqual( {
			status: 'draft',
		} );
		expect( dispatch( editorStore ).savePost ).toHaveBeenCalled();
	} );

	it.each( [ 'auto-draft', 'draft', 'pending' ] )(
		'should submit for review if the status is %s',
		async ( status ) => {
			const user = userEvent.setup();
			setupPost( status, { title: 'New title' } );

			render( <PostPublishButton /> );
			await user.click(
				screen.getByRole( 'button', { name: 'Submit for Review' } )
			);

			expect(
				select( editorStore ).getEditedPostAttribute( 'status' )
			).toBe( 'pending' );
			expect( dispatch( editorStore ).savePost ).toHaveBeenCalled();
		}
	);
} );
