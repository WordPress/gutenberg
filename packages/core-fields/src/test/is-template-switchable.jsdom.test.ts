import { describe, expect, it, vi } from 'vitest';
import { createReduxStore, createRegistry } from '@wordpress/data';
import { unlock } from '../lock-unlock';
import { isTemplateSwitchable } from '../post_type_supports/template/is-template-switchable';

const FRONT_PAGE_ID = 1;
const POSTS_PAGE_ID = 2;
const OTHER_PAGE_ID = 3;

function createTestRegistry( {
	isBlockTheme,
	templates,
}: {
	isBlockTheme: boolean;
	templates: string[];
} ) {
	const getEntityRecords = vi.fn( () =>
		templates.map( ( slug ) => ( { id: `theme//${ slug }`, slug } ) )
	);
	// Like the `/wp/v2/templates/lookup` endpoint, falls back through the
	// template hierarchy, so an ID doesn't mean a `front-page` template exists.
	const getDefaultTemplateId = vi.fn( () => {
		const slug = [ 'front-page', 'home', 'index' ].find( ( candidate ) =>
			templates.includes( candidate )
		);
		return slug ? `theme//${ slug }` : '';
	} );
	const store = createReduxStore( 'core', {
		reducer: ( state = {} ) => state,
		selectors: {
			getCurrentTheme: () => ( { is_block_theme: isBlockTheme } ),
			getEntityRecords,
			getDefaultTemplateId,
		},
	} );
	unlock( store ).registerPrivateSelectors( {
		getHomePage: () => ( {
			postType: 'page',
			postId: String( FRONT_PAGE_ID ),
		} ),
		getPostsPageId: () => String( POSTS_PAGE_ID ),
	} );
	const registry = createRegistry();
	registry.register( store );
	return { registry, getEntityRecords, getDefaultTemplateId };
}

describe( 'isTemplateSwitchable', () => {
	it.each( [
		{
			theme: 'a classic theme',
			isBlockTheme: false,
			templates: [],
			expected: true,
		},
		{
			theme: 'a classic theme with a front-page block template',
			isBlockTheme: false,
			templates: [ 'front-page' ],
			expected: false,
		},
		{
			theme: 'a block theme without a front-page template',
			isBlockTheme: true,
			templates: [ 'index', 'home', 'page' ],
			expected: true,
		},
		{
			theme: 'a block theme with a front-page template',
			isBlockTheme: true,
			templates: [ 'index', 'front-page' ],
			expected: false,
		},
	] )(
		'returns $expected for the front page of $theme',
		( { isBlockTheme, templates, expected } ) => {
			const { registry } = createTestRegistry( {
				isBlockTheme,
				templates,
			} );
			expect(
				isTemplateSwitchable( registry.select, 'page', FRONT_PAGE_ID )
			).toBe( expected );
		}
	);

	it.each( [ true, false ] )(
		'returns false for the posts page (block theme: %s)',
		( isBlockTheme ) => {
			const { registry } = createTestRegistry( {
				isBlockTheme,
				templates: isBlockTheme ? [ 'index' ] : [],
			} );
			expect(
				isTemplateSwitchable( registry.select, 'page', POSTS_PAGE_ID )
			).toBe( false );
		}
	);

	it( 'returns true for any other page without requesting templates', () => {
		const { registry, getEntityRecords, getDefaultTemplateId } =
			createTestRegistry( {
				isBlockTheme: true,
				templates: [ 'index', 'front-page' ],
			} );
		expect(
			isTemplateSwitchable( registry.select, 'page', OTHER_PAGE_ID )
		).toBe( true );
		expect( getEntityRecords ).not.toHaveBeenCalled();
		expect( getDefaultTemplateId ).not.toHaveBeenCalled();
	} );
} );
