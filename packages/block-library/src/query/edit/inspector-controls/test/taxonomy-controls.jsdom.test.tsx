import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSelect } from '@wordpress/data';
import { speak } from '@wordpress/a11y';
import { TaxonomyControls } from '../taxonomy-controls';
import { useTaxonomies } from '../../../utils';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return { ...actual, useSelect: vi.fn() };
} );

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return { ...actual, speak: vi.fn() };
} );

vi.mock( import( '../../../utils' ), async ( importOriginal ) => {
	const actual = await importOriginal();
	return { ...actual, useTaxonomies: vi.fn() };
} );

const categories = {
	slug: 'category',
	name: 'Categories',
	hierarchical: true,
	labels: { singular_name: 'Category' },
};

const tags = {
	slug: 'post_tag',
	name: 'Tags',
	hierarchical: false,
	labels: { singular_name: 'Tag' },
};

const categoryTerms = [
	{ id: 1, name: 'News', parent: 0 },
	{ id: 2, name: 'Sports', parent: 0 },
];

const tagTerms = [ { id: 10, name: 'Featured' } ];

/**
 * Mocks the store the controls read the terms from.
 *
 * @param options
 * @param options.isResolved Whether the term requests have finished.
 * @param options.hasFailed  Whether the term requests have failed.
 */
function mockTermsStore( { isResolved = true, hasFailed = false } = {} ) {
	// Like the real store, return the same records for the same query.
	const cache = new Map< string, unknown >();
	vi.mocked( useSelect ).mockImplementation( ( mapSelect ) =>
		( mapSelect as ( select: unknown ) => unknown )( () => ( {
			getEntityRecords: (
				_kind: string,
				taxonomy: string,
				query: { include?: number[] }
			) => {
				if ( ! isResolved || hasFailed ) {
					return null;
				}
				const key = JSON.stringify( [ taxonomy, query.include ] );
				if ( ! cache.has( key ) ) {
					const terms =
						taxonomy === 'category' ? categoryTerms : tagTerms;
					cache.set(
						key,
						query.include
							? terms.filter( ( term ) =>
									query.include!.includes( term.id )
								)
							: terms
					);
				}
				return cache.get( key );
			},
			getEntityRecordsTotalItems: () => null,
			hasFinishedResolution: () => isResolved,
		} ) )
	);
}

function renderControls( taxQuery: Record< string, unknown > ) {
	const onChange = vi.fn();
	render(
		<TaxonomyControls
			onChange={ onChange }
			query={ { postType: 'post', taxQuery } as never }
		/>
	);
	return { onChange };
}

describe( 'TaxonomyControls', () => {
	beforeEach( () => {
		vi.mocked( useTaxonomies ).mockReturnValue( [
			categories,
			tags,
		] as never );
		vi.mocked( speak ).mockClear();
		mockTermsStore();
	} );

	it( 'does not show a warning when all the selected terms exist', () => {
		renderControls( {
			include: { category: [ 1 ], post_tag: [ 10 ] },
		} );

		expect( screen.getByText( 'News' ) ).toBeInTheDocument();
		expect( screen.getByText( 'Featured' ) ).toBeInTheDocument();
		expect(
			screen.queryByRole( 'button', { name: /Remove deleted term/ } )
		).not.toBeInTheDocument();
	} );

	it( 'removes deleted terms of a hierarchical taxonomy, keeping the others', async () => {
		const user = userEvent.setup();
		const { onChange } = renderControls( {
			include: { category: [ 1, 99 ] },
		} );

		expect(
			screen.getByText( '1 selected term no longer exists.' )
		).toBeInTheDocument();

		await user.click(
			screen.getByRole( 'button', { name: 'Remove deleted term' } )
		);

		expect( onChange ).toHaveBeenCalledWith( {
			taxQuery: { include: { category: [ 1 ] } },
		} );
		expect( speak ).toHaveBeenCalledWith(
			'1 deleted term removed.',
			'assertive'
		);
	} );

	it( 'removes the filter when all its terms of a flat taxonomy were deleted', async () => {
		const user = userEvent.setup();
		const { onChange } = renderControls( {
			include: { category: [ 1 ] },
			exclude: { post_tag: [ 98, 99 ] },
		} );

		expect(
			screen.getByText( '2 selected terms no longer exist.' )
		).toBeInTheDocument();

		await user.click(
			screen.getByRole( 'button', { name: 'Remove deleted terms' } )
		);

		expect( onChange ).toHaveBeenCalledWith( {
			taxQuery: { include: { category: [ 1 ] }, exclude: undefined },
		} );
	} );

	it( 'does not show a warning while the terms are loading', () => {
		mockTermsStore( { isResolved: false } );
		renderControls( { include: { category: [ 99 ], post_tag: [ 98 ] } } );

		expect(
			screen.queryByRole( 'button', { name: /Remove deleted term/ } )
		).not.toBeInTheDocument();
	} );

	it( 'does not show a warning when the terms failed to load', () => {
		mockTermsStore( { hasFailed: true } );
		renderControls( { include: { category: [ 1 ], post_tag: [ 10 ] } } );

		expect(
			screen.queryByRole( 'button', { name: /Remove deleted term/ } )
		).not.toBeInTheDocument();
	} );
} );
