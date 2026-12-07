import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { select } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '@wordpress/editor';
import PostPublishPanel from '../index';

vi.mock( import( '@wordpress/api-fetch' ) );

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'PostPublishPanel', () => {
	beforeEach( () => {
		vi.spyOn( select( coreStore ), 'getPostType' ).mockReturnValue( {
			labels: {
				singular_name: 'post',
			},
		} as never );

		vi.spyOn( select( editorStore ), 'getCurrentPost' ).mockReturnValue( {
			id: 123,
			link: `${ window.location.origin }/sample-page/`,
		} as never );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'should render the pre-publish panel if the post is not saving, published or scheduled', () => {
		render( <PostPublishPanel /> );

		expect(
			screen.getByText( 'Are you ready to submit for review?' )
		).toBeInTheDocument();
	} );

	it( 'should render the pre-publish panel if post status is scheduled but date is before now', () => {
		vi.spyOn(
			select( editorStore ),
			'isCurrentPostScheduled'
		).mockReturnValue( true );

		render( <PostPublishPanel /> );

		expect(
			screen.getByText( 'Are you ready to submit for review?' )
		).toBeInTheDocument();
	} );

	it( 'should render the spinner if the post is being saved', () => {
		vi.spyOn( select( editorStore ), 'isSavingPost' ).mockReturnValue(
			true
		);

		render( <PostPublishPanel /> );

		expect(
			screen.getByTestId( 'post-publish-panel-spinner' )
		).toBeInTheDocument();
	} );

	it( 'should render the post-publish panel if the post is published', () => {
		vi.spyOn(
			select( editorStore ),
			'isCurrentPostPublished'
		).mockReturnValue( true );

		render( <PostPublishPanel /> );

		expect( screen.getByText( /is now live/ ) ).toBeInTheDocument();
	} );

	it( 'targets the post-specific window from both front-end links', () => {
		// See https://github.com/WordPress/gutenberg/issues/28479.
		vi.spyOn(
			select( editorStore ),
			'isCurrentPostPublished'
		).mockReturnValue( true );
		vi.spyOn( select( coreStore ), 'getPostType' ).mockReturnValue( {
			labels: { singular_name: 'post', view_item: 'View Post' },
		} as never );

		render( <PostPublishPanel /> );

		expect(
			screen.getByRole( 'link', { name: /no title/ } )
		).toHaveAttribute( 'target', 'wp-post-123' );
		expect(
			screen.getByRole( 'link', { name: /View Post/ } )
		).toHaveAttribute( 'target', 'wp-post-123' );
	} );

	it( 'opens a plain new tab when the permalink points elsewhere', () => {
		// See https://github.com/WordPress/gutenberg/issues/28479.
		vi.spyOn(
			select( editorStore ),
			'isCurrentPostPublished'
		).mockReturnValue( true );
		vi.spyOn( select( editorStore ), 'getCurrentPost' ).mockReturnValue( {
			id: 123,
			link: 'https://elsewhere.test/sample-page/',
		} );

		render( <PostPublishPanel /> );

		expect(
			screen.getByRole( 'link', { name: /no title/ } )
		).toHaveAttribute( 'target', '_blank' );
	} );

	it( 'should render the post-publish panel if the post is scheduled', () => {
		vi.spyOn(
			select( editorStore ),
			'isCurrentPostScheduled'
		).mockReturnValue( true );
		vi.spyOn(
			select( editorStore ),
			'isEditedPostBeingScheduled'
		).mockReturnValue( true );
		// Scheduled for tomorrow, which the short label calls "Tomorrow".
		vi.useFakeTimers( { toFake: [ 'Date' ] } );
		vi.setSystemTime( new Date( '2030-03-14T12:00:00Z' ) );
		const getEditedPostAttribute =
			select( editorStore ).getEditedPostAttribute;
		vi.spyOn(
			select( editorStore ),
			'getEditedPostAttribute'
		).mockImplementation( ( name: string ) =>
			name === 'date'
				? '2030-03-15T10:00:00'
				: getEditedPostAttribute( name )
		);

		render( <PostPublishPanel /> );
		vi.useRealTimers();

		expect( screen.getByText( /is now scheduled/ ) ).toHaveTextContent(
			'(no title) is now scheduled. It will go live on March 15, 2030 10:00 am UTC+0.'
		);
	} );
} );
