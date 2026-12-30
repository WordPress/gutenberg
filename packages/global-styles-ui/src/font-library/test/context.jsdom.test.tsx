import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render } from '@testing-library/react';
import { useContext } from '@wordpress/element';
import { resolveSelect } from '@wordpress/data';
import type { FontFace } from '@wordpress/core-data';
import FontLibraryProvider, { FontLibraryContext } from '../context';
import { fetchInstallFontFamily } from '../api';
import { batchInstallFontFaces } from '../utils';
import makeFamiliesFromFaces from '../utils/make-families-from-faces';
import type { FontLibraryState } from '../types';

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn( () => ( { globalStylesId: undefined } ) ) as never,
	useDispatch: vi.fn( () => ( {
		saveEntityRecord: vi.fn(),
		deleteEntityRecord: vi.fn(),
	} ) ) as never,
	resolveSelect: vi.fn() as never,
} ) );
vi.mock( import( '@wordpress/core-data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useEntityRecord: vi.fn( () => ( { record: undefined } ) ) as never,
	useEntityRecords: vi.fn( () => ( {
		records: [],
		isResolving: false,
	} ) ) as never,
} ) );
vi.mock( import( '../../hooks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSetting: vi.fn( () => [ {}, vi.fn() ] ) as never,
} ) );
vi.mock( import( '../api' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	fetchInstallFontFamily: vi.fn() as never,
} ) );
vi.mock( import( '../utils' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	batchInstallFontFaces: vi.fn() as never,
} ) );

function makeFontFamilyPost( id: number, name: string, slug: string ) {
	return {
		id,
		font_family_settings: { name, fontFamily: name, slug },
		_embedded: { font_faces: [] },
	};
}

function makeFamilyToUpload( name: string ) {
	const [ fontFamily ] = makeFamiliesFromFaces( [
		{
			fontFamily: name,
			fontStyle: 'normal',
			fontWeight: '400',
			src: 'https://example.com/font.woff2',
		} as FontFace,
	] );
	return fontFamily;
}

function renderProvider() {
	let state = {} as FontLibraryState;
	function Consumer() {
		state = useContext( FontLibraryContext );
		return null;
	}
	render(
		<FontLibraryProvider>
			<Consumer />
		</FontLibraryProvider>
	);
	return state;
}

describe( 'FontLibraryProvider installFonts', () => {
	const getEntityRecords = vi.fn();

	beforeEach( () => {
		getEntityRecords.mockReset();
		vi.mocked( resolveSelect ).mockReturnValue( {
			getEntityRecords,
		} as never );
		vi.mocked( fetchInstallFontFamily ).mockReset();
		vi.mocked( fetchInstallFontFamily ).mockImplementation(
			async ( formData: FormData ) => ( {
				id: '2',
				...JSON.parse(
					formData.get( 'font_family_settings' ) as string
				),
				fontFace: [],
			} )
		);
		vi.mocked( batchInstallFontFaces ).mockReset();
		vi.mocked( batchInstallFontFaces ).mockResolvedValue( {
			successes: [ { fontFamily: 'any', fontWeight: '400' } ],
			errors: [],
		} );
	} );

	it( 'installs a font as a new family when another family already has its slug', async () => {
		getEntityRecords.mockImplementation(
			async ( _kind, _name, { slug } ) =>
				slug === 'sample'
					? [ makeFontFamilyPost( 1, 'Sample 字体 黑', 'sample' ) ]
					: []
		);
		const fontFamily = makeFamilyToUpload( 'Sample 字体 宋' );
		// Both names give the same slug, since it drops non-Latin letters.
		expect( fontFamily.slug ).toBe( 'sample' );

		const { installFonts } = renderProvider();
		await act( () => installFonts( [ fontFamily ] ) );

		expect( fetchInstallFontFamily ).toHaveBeenCalledTimes( 1 );
		const formData = vi.mocked( fetchInstallFontFamily ).mock
			.calls[ 0 ][ 0 ];
		expect(
			JSON.parse( formData.get( 'font_family_settings' ) as string )
		).toMatchObject( { name: 'Sample 字体 宋', slug: 'sample-2' } );
		expect( batchInstallFontFaces ).toHaveBeenCalledWith(
			'2',
			expect.anything(),
			expect.anything()
		);
	} );

	it( 'adds the font faces to the installed family with the same name', async () => {
		getEntityRecords.mockImplementation(
			async ( _kind, _name, { slug } ) =>
				slug === 'sample-sans'
					? [ makeFontFamilyPost( 1, 'Sample Sans', 'sample-sans' ) ]
					: []
		);

		const { installFonts } = renderProvider();
		await act( () =>
			installFonts( [ makeFamilyToUpload( 'Sample Sans' ) ] )
		);

		expect( fetchInstallFontFamily ).not.toHaveBeenCalled();
		expect( batchInstallFontFaces ).toHaveBeenCalledWith(
			1,
			expect.anything(),
			expect.anything()
		);
	} );
} );
