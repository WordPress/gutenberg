import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Block } from '@wordpress/blocks';
import { createRegistry, useSelect } from '@wordpress/data';
import HomepageContentNotice, { hasPostContentBlock } from '..';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

// The mocked `select` returns plain objects, which can't be unlocked.
vi.mock( import( '../../../lock-unlock' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		unlock: ( value: any ) => {
			try {
				return original.unlock( value );
			} catch {
				return value;
			}
		},
	};
} );

function block( name: string, innerBlocks: Block[] = [] ): Block {
	return { name, innerBlocks, attributes: {} } as unknown as Block;
}

function mockEditor( {
	postId = 2,
	homePageId = '2',
	templateSlug = 'front-page',
	templateBlocks = [ block( 'core/group' ) ],
	canEditTemplate = true,
	onNavigateToEntityRecord = vi.fn(),
}: {
	postId?: number;
	homePageId?: string;
	templateSlug?: string;
	templateBlocks?: Block[];
	canEditTemplate?: boolean;
	onNavigateToEntityRecord?: () => void;
} = {} ) {
	vi.mocked( useSelect ).mockImplementation( ( mapSelect ) => {
		if ( typeof mapSelect !== 'function' ) {
			throw new Error( 'Expected a selector callback' );
		}
		return mapSelect(
			vi.fn().mockReturnValue( {
				getCurrentPostId: () => postId,
				getCurrentPostType: () => 'page',
				getCurrentTemplateId: () => 'theme//' + templateSlug,
				getEditorSettings: () => ( { onNavigateToEntityRecord } ),
				getHomePage: () => ( { postType: 'page', postId: homePageId } ),
				getEditedEntityRecord: () => ( {
					slug: templateSlug,
					blocks: templateBlocks,
				} ),
				canUser: () => canEditTemplate,
			} ),
			createRegistry()
		);
	} );
}

const MESSAGE = /This page is set as your homepage/;

describe( 'hasPostContentBlock', () => {
	it( 'finds Post Content at any depth', () => {
		expect(
			hasPostContentBlock( [
				block( 'core/group', [
					block( 'core/columns', [ block( 'core/post-content' ) ] ),
				] ),
			] )
		).toBe( true );
	} );

	it( 'returns false when there is no Post Content', () => {
		expect(
			hasPostContentBlock( [
				block( 'core/group', [ block( 'core/paragraph' ) ] ),
			] )
		).toBe( false );
	} );
} );

describe( 'HomepageContentNotice', () => {
	it( 'warns on the homepage when the Front Page template has no Post Content', async () => {
		const onNavigateToEntityRecord = vi.fn();
		mockEditor( { onNavigateToEntityRecord } );

		render( <HomepageContentNotice /> );

		expect( screen.getByText( MESSAGE ) ).toBeInTheDocument();
		await userEvent.click(
			screen.getByRole( 'button', { name: 'Edit template' } )
		);
		expect( onNavigateToEntityRecord ).toHaveBeenCalledWith( {
			postId: 'theme//front-page',
			postType: 'wp_template',
		} );
	} );

	it( 'does not warn when the Front Page template shows the page content', () => {
		mockEditor( {
			templateBlocks: [
				block( 'core/group', [ block( 'core/post-content' ) ] ),
			],
		} );

		render( <HomepageContentNotice /> );

		expect( screen.queryByText( MESSAGE ) ).not.toBeInTheDocument();
	} );

	it( 'does not warn on pages other than the homepage', () => {
		mockEditor( { homePageId: '5' } );

		render( <HomepageContentNotice /> );

		expect( screen.queryByText( MESSAGE ) ).not.toBeInTheDocument();
	} );

	it( 'does not warn when the homepage uses another template', () => {
		mockEditor( { templateSlug: 'page' } );

		render( <HomepageContentNotice /> );

		expect( screen.queryByText( MESSAGE ) ).not.toBeInTheDocument();
	} );

	it( 'leaves out the action for users who cannot edit templates', () => {
		mockEditor( { canEditTemplate: false } );

		render( <HomepageContentNotice /> );

		expect( screen.getByText( MESSAGE ) ).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Edit template' } )
		).not.toBeInTheDocument();
	} );
} );
