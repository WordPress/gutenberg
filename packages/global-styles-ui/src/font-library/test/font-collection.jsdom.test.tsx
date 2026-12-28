import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { speak } from '@wordpress/a11y';
import { useEntityRecord } from '@wordpress/core-data';
import FontCollection from '../font-collection';
import { FontLibraryContext } from '../context';
import type { FontLibraryState } from '../types';

globalThis.wpVitest.mockMatchMedia();

vi.mock( import( '@wordpress/a11y' ), () => ( {
	speak: vi.fn() as never,
} ) );
vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityRecord: vi.fn() as never,
} ) );
vi.mock( import( '../font-card' ), () => ( {
	default: ( () => null ) as never,
} ) );

function makeFont( name: string, category: string ) {
	const slug = name.toLowerCase().replace( / /g, '-' );
	return {
		font_family_settings: {
			name,
			slug,
			fontFamily: name,
			fontFace: [],
		},
		categories: [ category ],
	};
}

const collection = {
	slug: 'test-collection',
	name: 'Test collection',
	description: '',
	categories: [
		{ name: 'Serif', slug: 'serif' },
		{ name: 'Monospace', slug: 'monospace' },
	],
	font_families: [
		makeFont( 'Roboto Serif', 'serif' ),
		makeFont( 'Noto Serif', 'serif' ),
		makeFont( 'Roboto Mono', 'monospace' ),
	],
};

function renderFontCollection() {
	return render(
		<FontLibraryContext.Provider
			value={
				{
					installFonts: vi.fn(),
					isInstalling: false,
					baseCustomFonts: [],
				} as unknown as FontLibraryState
			}
		>
			<FontCollection slug="test-collection" />
		</FontLibraryContext.Provider>
	);
}

describe( 'FontCollection', () => {
	beforeEach( () => {
		vi.mocked( speak ).mockClear();
		vi.mocked( useEntityRecord ).mockReturnValue( {
			record: collection,
			isResolving: false,
		} as never );
	} );

	it( 'does not announce results before the list is filtered', () => {
		renderFontCollection();

		expect( speak ).not.toHaveBeenCalled();
	} );

	it( 'announces the current page when navigating the font results', () => {
		// Use a larger collection to exercise pagination without mocking layout.
		vi.mocked( useEntityRecord ).mockReturnValue( {
			record: {
				...collection,
				font_families: Array.from( { length: 30 }, ( _, index ) =>
					makeFont( `Font ${ index + 1 }`, 'serif' )
				),
			},
			isResolving: false,
		} as never );
		renderFontCollection();

		const pageCount = screen.getByText( /^of \d+$/ );
		const totalPages = pageCount.textContent?.replace( 'of ', '' );
		expect( Number( totalPages ) ).toBeGreaterThanOrEqual( 3 );
		expect( speak ).not.toHaveBeenCalled();

		const nextPage = screen.getByRole( 'button', { name: 'Next page' } );
		fireEvent.click( nextPage );
		expect( speak ).toHaveBeenLastCalledWith( `Page 2 of ${ totalPages }` );

		fireEvent.click( nextPage );
		expect( speak ).toHaveBeenLastCalledWith( `Page 3 of ${ totalPages }` );

		fireEvent.click(
			screen.getByRole( 'button', { name: 'Previous page' } )
		);
		expect( speak ).toHaveBeenLastCalledWith( `Page 2 of ${ totalPages }` );
		expect( speak ).toHaveBeenCalledTimes( 3 );
	} );

	it( 'announces the number of fonts matching a search', async () => {
		renderFontCollection();

		fireEvent.change( screen.getByRole( 'searchbox' ), {
			target: { value: 'roboto' },
		} );

		await waitFor( () =>
			expect( speak ).toHaveBeenCalledWith( '2 fonts found.' )
		);
		expect( speak ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'announces when a search matches no fonts', async () => {
		renderFontCollection();

		fireEvent.change( screen.getByRole( 'searchbox' ), {
			target: { value: 'helvetica' },
		} );

		await waitFor( () =>
			expect( speak ).toHaveBeenCalledWith(
				'No fonts found. Try with a different search term.'
			)
		);
		expect(
			screen.getByRole( 'button', { name: 'Next page' } )
		).toHaveAttribute( 'aria-disabled', 'true' );
	} );
} );
