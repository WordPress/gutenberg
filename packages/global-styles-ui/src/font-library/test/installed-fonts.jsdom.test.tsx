import { useState } from '@wordpress/element';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { speak } from '@wordpress/a11y';
import type { FontFamily } from '@wordpress/core-data';
import InstalledFonts from '../installed-fonts';
import { FontLibraryContext } from '../context';
import type { FontLibraryState } from '../types';

globalThis.wpVitest.mockMatchMedia();

vi.mock( import( '@wordpress/a11y' ), () => ( {
	speak: vi.fn() as never,
} ) );
vi.mock( import( '../../hooks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSetting: ( () => [ undefined, () => {} ] ) as never,
} ) );
vi.mock( import( '../font-demo' ), () => ( {
	default: ( ( { font }: { font: { name: string } } ) => font.name ) as never,
} ) );

const fonts = [ 'Noto Serif', 'Roboto Mono' ].map( ( name ) => ( {
	name,
	slug: name.toLowerCase().replace( / /g, '-' ),
	fontFamily: name,
	source: 'custom',
} ) ) as unknown as FontFamily[];

function InstalledFontsWithContext() {
	const [ selected, setSelected ] = useState< FontFamily | undefined >();
	return (
		<FontLibraryContext.Provider
			value={
				{
					baseCustomFonts: fonts,
					libraryFontSelected: selected,
					handleSetLibraryFontSelected: setSelected,
					isResolvingLibrary: false,
					isInstalling: false,
					getFontFacesActivated: () => [],
					isFontActivated: () => false,
				} as unknown as FontLibraryState
			}
		>
			<InstalledFonts />
		</FontLibraryContext.Provider>
	);
}

describe( 'InstalledFonts', () => {
	beforeEach( () => {
		vi.mocked( speak ).mockClear();
	} );

	it( 'announces the font name when opening its details', async () => {
		render( <InstalledFontsWithContext /> );
		expect( speak ).not.toHaveBeenCalled();

		fireEvent.click( screen.getByRole( 'button', { name: /Noto Serif/ } ) );

		await screen.findByRole( 'heading', { name: 'Noto Serif' } );
		expect( speak ).toHaveBeenCalledTimes( 1 );
		expect( speak ).toHaveBeenCalledWith( 'Noto Serif' );
	} );
} );
