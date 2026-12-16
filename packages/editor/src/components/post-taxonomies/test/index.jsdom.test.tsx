import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { select } from '@wordpress/data';
import { store as coreStore } from '@wordpress/core-data';
import { store as editorStore } from '@wordpress/editor';
import PostTaxonomies from '../';

vi.mock( import( '@wordpress/api-fetch' ) );

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

describe( 'PostTaxonomies', () => {
	const genresTaxonomy = {
		name: 'Genres',
		slug: 'genre',
		types: [ 'book' ],
		hierarchical: true,
		rest_base: 'genres',
		visibility: {
			show_ui: true,
		},
		labels: {
			add_new_item: 'Add Genre',
		},
	};

	const categoriesTaxonomy = {
		name: 'Categories',
		slug: 'category',
		types: [ 'post', 'page' ],
		hierarchical: true,
		rest_base: 'categories',
		visibility: {
			show_ui: true,
		},
		labels: {
			add_new_item: 'Add Category',
		},
	};

	const allTaxonomies = [ genresTaxonomy, categoriesTaxonomy ];

	const hidesUI = [
		genresTaxonomy,
		{
			...categoriesTaxonomy,
			types: [ 'post', 'page', 'book' ],
			visibility: {
				show_ui: false,
			},
		},
	];

	beforeEach( () => {
		vi.spyOn( select( editorStore ), 'getCurrentPost' ).mockReturnValue( {
			_links: {
				'wp:action-create-categories': [
					{
						href: 'http://localhost:8889/index.php?rest_route=/wp/v2/foo/create-categories',
					},
				],
				'wp:action-create-genres': [
					{
						href: 'http://localhost:8889/index.php?rest_route=/wp/v2/create-genres',
					},
				],
				'wp:action-assign-categories': [
					{
						href: 'http://localhost:8889/index.php?rest_route=/wp/v2/foo/assign-categories',
					},
				],
				'wp:action-assign-genres': [
					{
						href: 'http://localhost:8889/index.php?rest_route=/wp/v2/assign-genres',
					},
				],
			},
		} );

		vi.spyOn( select( coreStore ), 'getEntityRecord' ).mockImplementation(
			( _kind, _name, slug ) => {
				switch ( slug ) {
					case 'category': {
						return categoriesTaxonomy;
					}
					case 'genre': {
						return genresTaxonomy;
					}
					default: {
						return undefined;
					}
				}
			}
		);
	} );

	it( 'should render no children if taxonomy data not available', () => {
		const taxonomies = null;

		vi.spyOn( select( editorStore ), 'getCurrentPostType' ).mockReturnValue(
			'page'
		);
		vi.spyOn( select( coreStore ), 'getEntityRecords' ).mockImplementation(
			( kind, name ) =>
				kind === 'root' && name === 'taxonomy' ? taxonomies : null
		);

		const { container } = render( <PostTaxonomies /> );

		expect( container ).toBeEmptyDOMElement();
	} );

	it( 'should render taxonomy components for taxonomies assigned to post type', () => {
		vi.spyOn( select( editorStore ), 'getCurrentPostType' ).mockReturnValue(
			'book'
		);
		vi.spyOn( select( coreStore ), 'getEntityRecords' ).mockImplementation(
			( kind, name ) =>
				kind === 'root' && name === 'taxonomy' ? allTaxonomies : null
		);

		render( <PostTaxonomies /> );

		expect( screen.getByRole( 'group', { name: 'Genres' } ) ).toBeVisible();
		expect(
			screen.queryByRole( 'group', { name: 'Categories' } )
		).not.toBeInTheDocument();
		expect(
			screen.getByRole( 'button', { name: 'Add Genre' } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'button', { name: 'Add Category' } )
		).not.toBeInTheDocument();
	} );

	it( 'should not render taxonomy components that hide their ui', () => {
		vi.spyOn( select( editorStore ), 'getCurrentPostType' ).mockReturnValue(
			'book'
		);
		vi.spyOn( select( coreStore ), 'getEntityRecords' ).mockImplementation(
			( kind, name ) =>
				kind === 'root' && name === 'taxonomy' ? hidesUI : null
		);

		render( <PostTaxonomies /> );

		expect( screen.getByRole( 'group', { name: 'Genres' } ) ).toBeVisible();
		expect(
			screen.getByRole( 'button', { name: 'Add Genre' } )
		).toBeVisible();
		expect(
			screen.queryByRole( 'group', { name: 'Categories' } )
		).not.toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: 'Add Category' } )
		).not.toBeInTheDocument();
	} );
} );
