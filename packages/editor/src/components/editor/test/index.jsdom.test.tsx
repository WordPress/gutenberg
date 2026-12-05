import type { ComponentProps } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { speak } from '@wordpress/a11y';
import { useSelect } from '@wordpress/data';
import Editor from '..';

type ProviderModule = typeof import( '../../provider' );

vi.hoisted( () => globalThis.wpVitest.mockMatchMedia() );

vi.mock( import( '@wordpress/a11y' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	speak: vi.fn(),
} ) );

vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

// Only the notice for a missing item is under test, not the editor around a
// loaded one.
vi.mock( import( '../../provider' ), () => ( {
	ExperimentalEditorProvider: ( () =>
		null ) as unknown as ProviderModule[ 'ExperimentalEditorProvider' ],
} ) );

const MISSING_ITEM =
	"You attempted to edit an item that doesn't exist. Perhaps it was deleted?";

function selectPost( post?: { id: number }, hasLoadedPost = true ) {
	vi.mocked( useSelect ).mockReturnValue( {
		post,
		template: undefined,
		hasLoadedPost,
		error: undefined,
		isBlockTheme: true,
		showGlobalStyles: false,
	} );
}

// `Editor` is written in JavaScript, so its props are all inferred as required.
type EditorProps = ComponentProps< typeof Editor >;
function getProps( postId: string ) {
	return { postType: 'page', postId, settings: {} } as EditorProps;
}

describe( 'Editor', () => {
	beforeEach( () => {
		vi.mocked( speak ).mockClear();
	} );

	it( 'announces that an item does not exist', () => {
		selectPost( undefined );
		render( <Editor { ...getProps( '1' ) } /> );

		expect( screen.getByText( MISSING_ITEM ) ).toBeVisible();
		expect( speak ).toHaveBeenCalledWith( MISSING_ITEM, 'polite' );
	} );

	it( 'shows but does not announce that an item deleted while open does not exist', () => {
		selectPost( { id: 1 } );
		const { rerender } = render( <Editor { ...getProps( '1' ) } /> );

		selectPost( undefined );
		rerender( <Editor { ...getProps( '1' ) } /> );

		expect( screen.getByText( MISSING_ITEM ) ).toBeVisible();
		expect( speak ).not.toHaveBeenCalled();
	} );

	it( 'announces that an item does not exist when returning to it from another missing item', () => {
		selectPost( { id: 1 } );
		const { rerender } = render( <Editor { ...getProps( '1' ) } /> );

		selectPost( undefined );
		rerender( <Editor { ...getProps( '2' ) } /> );
		vi.mocked( speak ).mockClear();

		// Item 1 was deleted elsewhere in the meantime.
		selectPost( undefined, false );
		rerender( <Editor { ...getProps( '1' ) } /> );
		selectPost( undefined );
		rerender( <Editor { ...getProps( '1' ) } /> );

		expect( speak ).toHaveBeenCalledWith( MISSING_ITEM, 'polite' );
	} );

	it( 'announces that another item does not exist after one was loaded', () => {
		selectPost( { id: 1 } );
		const { rerender } = render( <Editor { ...getProps( '1' ) } /> );

		selectPost( undefined );
		rerender( <Editor { ...getProps( '2' ) } /> );

		expect( speak ).toHaveBeenCalledWith( MISSING_ITEM, 'polite' );
	} );
} );
