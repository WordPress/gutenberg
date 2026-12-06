import {
	describe,
	expect,
	test,
	vi,
	beforeAll,
	afterAll,
	beforeEach,
} from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import QueryInspectorControls from '../index';
import type { QueryAttributes } from '../../../types';

const mockGetEntityRecord = vi.fn();
const mockGetBlockAttributes = vi.fn();

vi.mock( '@wordpress/data', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '@wordpress/data' ) >();
	return {
		...actual,
		useRegistry: () => ( {
			resolveSelect: () => ( {
				getEntityRecord: mockGetEntityRecord,
			} ),
			select: () => ( {
				getBlockAttributes: mockGetBlockAttributes,
			} ),
		} ),
	};
} );

vi.mock( '../../../utils', async ( importOriginal ) => {
	const actual = await importOriginal< typeof import( '../../../utils' ) >();
	return {
		...actual,
		usePostTypes: () => ( {
			postTypesSelectOptions: [
				{ label: 'Post', value: 'post' },
				{ label: 'Page', value: 'page' },
				{ label: 'Portfolio', value: 'portfolio' },
			],
		} ),
		useTaxonomies: () => [],
		useIsPostTypeHierarchical: () => false,
		useAllowedControls: () => undefined,
		useOrderByOptions: () => [
			{ label: 'Newest to oldest', value: 'date/desc' },
			{ label: 'A → Z', value: 'title/asc' },
			{ label: 'Ascending by order', value: 'menu_order/asc' },
		],
	};
} );

vi.mock( '@wordpress/block-editor', async ( importOriginal ) => {
	const actual =
		await importOriginal< typeof import( '@wordpress/block-editor' ) >();
	return {
		...actual,
		InspectorControls: ( { children }: { children: React.ReactNode } ) => (
			<div>{ children }</div>
		),
	};
} );

function createAttributes(
	overrides: Partial< QueryAttributes[ 'query' ] > = {}
): QueryAttributes {
	return {
		queryId: 1,
		tagName: 'div',
		enhancedPagination: false,
		query: {
			perPage: 10,
			pages: 0,
			offset: 0,
			postType: 'page',
			order: 'asc',
			orderBy: 'menu_order',
			author: '',
			search: '',
			exclude: [],
			sticky: '',
			inherit: false,
			taxQuery: null,
			parents: [],
			format: [],
			excludeCurrent: null,
			...overrides,
		},
	};
}

describe( 'QueryInspectorControls post type change', () => {
	const originalResizeObserver = global.ResizeObserver;

	beforeAll( () => {
		global.ResizeObserver = class ResizeObserver {
			observe() {}
			unobserve() {}
			disconnect() {}
		};
	} );

	afterAll( () => {
		global.ResizeObserver = originalResizeObserver;
	} );

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	test( 'resets menu_order sort to date/desc when switching to a post type without page-attributes support', async () => {
		const user = userEvent.setup();
		const attributes = createAttributes();
		const setQuery = vi.fn();
		mockGetBlockAttributes.mockReturnValue( attributes );
		mockGetEntityRecord.mockResolvedValue( {
			slug: 'post',
			taxonomies: [ 'category', 'post_tag' ],
			supports: { 'post-formats': true },
		} );

		render(
			<QueryInspectorControls
				name="core/query"
				attributes={ attributes }
				setQuery={ setQuery }
				setAttributes={ vi.fn() }
				clientId="client-1"
				isSingular={ false }
				shouldExcludeCurrentPost={ false }
			/>
		);

		const select = screen.getByRole( 'combobox', { name: 'Post type' } );
		await user.click( select );
		await user.click(
			await screen.findByRole( 'option', { name: 'Post' } )
		);

		await waitFor( () => {
			expect( setQuery ).toHaveBeenCalledWith(
				expect.objectContaining( {
					postType: 'post',
					orderBy: 'date',
					order: 'desc',
				} )
			);
		} );
	} );

	test( 'preserves menu_order sort when switching to a post type that supports page-attributes', async () => {
		const user = userEvent.setup();
		const attributes = createAttributes();
		const setQuery = vi.fn();
		mockGetBlockAttributes.mockReturnValue( attributes );
		mockGetEntityRecord.mockResolvedValue( {
			slug: 'portfolio',
			taxonomies: [],
			supports: { 'page-attributes': true },
		} );

		render(
			<QueryInspectorControls
				name="core/query"
				attributes={ attributes }
				setQuery={ setQuery }
				setAttributes={ vi.fn() }
				clientId="client-1"
				isSingular={ false }
				shouldExcludeCurrentPost={ false }
			/>
		);

		const select = screen.getByRole( 'combobox', { name: 'Post type' } );
		await user.click( select );
		await user.click(
			await screen.findByRole( 'option', { name: 'Portfolio' } )
		);

		await waitFor( () => {
			expect( setQuery ).toHaveBeenCalledTimes( 1 );
		} );

		const updateArg = setQuery.mock.calls[ 0 ][ 0 ];
		expect( updateArg.postType ).toBe( 'portfolio' );
		expect( updateArg.orderBy ).toBeUndefined();
		expect( updateArg.order ).toBeUndefined();
	} );

	test( 'preserves non-menu_order sort when switching to a post type without page-attributes support', async () => {
		const user = userEvent.setup();
		const attributes = createAttributes( {
			orderBy: 'title',
			order: 'asc',
		} );
		const setQuery = vi.fn();
		mockGetBlockAttributes.mockReturnValue( attributes );
		mockGetEntityRecord.mockResolvedValue( {
			slug: 'post',
			taxonomies: [ 'category', 'post_tag' ],
			supports: {},
		} );

		render(
			<QueryInspectorControls
				name="core/query"
				attributes={ attributes }
				setQuery={ setQuery }
				setAttributes={ vi.fn() }
				clientId="client-1"
				isSingular={ false }
				shouldExcludeCurrentPost={ false }
			/>
		);

		const select = screen.getByRole( 'combobox', { name: 'Post type' } );
		await user.click( select );
		await user.click(
			await screen.findByRole( 'option', { name: 'Post' } )
		);

		await waitFor( () => {
			expect( setQuery ).toHaveBeenCalledTimes( 1 );
		} );

		const updateArg = setQuery.mock.calls[ 0 ][ 0 ];
		expect( updateArg.postType ).toBe( 'post' );
		expect( updateArg.orderBy ).toBeUndefined();
		expect( updateArg.order ).toBeUndefined();
	} );
} );
