import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render } from '@testing-library/react';
import { useEntityRecords } from '@wordpress/core-data';
import TermTemplateEdit from '../edit';
import type { TermTemplateBlockContext } from '../types';

vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityRecords: vi.fn(),
} ) );

globalThis.wpVitest.mockMatchMedia();

// The default `termQuery` attribute of the Terms Query block.
const defaultTermQuery = {
	perPage: 10,
	taxonomy: 'category',
	order: 'asc',
	orderBy: 'name',
	include: [],
	hideEmpty: true,
	showNested: false,
	inherit: false,
};

function renderEdit( termQuery: TermTemplateBlockContext[ 'termQuery' ] ) {
	const props = {
		clientId: 'term-template-test',
		attributes: {},
		setAttributes: vi.fn(),
		context: { termQuery },
	} as unknown as Parameters< typeof TermTemplateEdit >[ 0 ];
	return render( <TermTemplateEdit { ...props } /> );
}

describe( 'TermTemplateEdit', () => {
	beforeEach( () => {
		vi.mocked( useEntityRecords ).mockReturnValue( {
			records: [],
		} as unknown as ReturnType< typeof useEntityRecords > );
	} );

	test( 'requests only the REST API args derived from the default term query', () => {
		renderEdit( defaultTermQuery );

		expect( useEntityRecords ).toHaveBeenLastCalledWith(
			'taxonomy',
			'category',
			{
				hide_empty: true,
				order: 'asc',
				orderby: 'name',
				per_page: 10,
				parent: 0,
			}
		);
	} );

	test( 'passes custom term query args to the REST API request', () => {
		renderEdit( {
			...defaultTermQuery,
			featuredOnly: true,
			exclude: [ 4, 5 ],
		} );

		expect( useEntityRecords ).toHaveBeenLastCalledWith(
			'taxonomy',
			'category',
			{
				hide_empty: true,
				order: 'asc',
				orderby: 'name',
				per_page: 10,
				parent: 0,
				featuredOnly: true,
				exclude: [ 4, 5 ],
			}
		);
	} );

	test( 'lets custom term query args override the derived REST API args', () => {
		renderEdit( { ...defaultTermQuery, parent: 3 } );

		expect( useEntityRecords ).toHaveBeenLastCalledWith(
			'taxonomy',
			'category',
			expect.objectContaining( { parent: 3 } )
		);
	} );
} );
