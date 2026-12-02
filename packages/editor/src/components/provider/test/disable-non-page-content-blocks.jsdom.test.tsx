import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import DisableNonPageContentBlocks from '../disable-non-page-content-blocks';

const { selectors, actions, registry } = vi.hoisted( () => {
	const fixtureSelectors: {
		getPostBlocksByName: () => string[];
		getBlocksByName: ( name: string ) => string[];
		getBlockOrder: () => string[];
		getBlockEditingModeForInnerBlocks?: () => string;
	} = {
		getPostBlocksByName: () => [ 'content', 'title' ],
		getBlocksByName: ( name ) =>
			name === 'core/post-content' ? [ 'content' ] : [],
		getBlockOrder: () => [],
	};
	const fixtureActions = {
		setBlockEditingMode: vi.fn(),
		unsetBlockEditingMode: vi.fn(),
		__unstableMarkNextChangeAsNotPersistent: vi.fn(),
	};
	return {
		selectors: fixtureSelectors,
		actions: fixtureActions,
		registry: {
			dispatch: () => fixtureActions,
			batch: ( callback: () => void ) => callback(),
		},
	};
} );

vi.mock( '@wordpress/data', async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: ( callback: ( select: () => typeof selectors ) => unknown ) =>
		callback( () => selectors ),
	useRegistry: () => registry,
} ) );

vi.mock( import( '../../../lock-unlock' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		unlock: < T, >( value: unknown ): T =>
			value === selectors
				? ( value as T )
				: original.unlock< T >( value ),
	};
} );

describe( 'DisableNonPageContentBlocks', () => {
	beforeEach( () => {
		delete selectors.getBlockEditingModeForInnerBlocks;
	} );

	it( 'disables only the Post Content wrapper when the block editor supports it', () => {
		selectors.getBlockEditingModeForInnerBlocks = () => 'default';
		render( <DisableNonPageContentBlocks /> );

		expect( actions.setBlockEditingMode ).toHaveBeenCalledWith(
			'content',
			'disabled',
			{ inherited: false }
		);
		expect( actions.setBlockEditingMode ).toHaveBeenCalledWith(
			'title',
			'contentOnly'
		);
	} );

	it( 'keeps Post Content editable with an older block editor', () => {
		render( <DisableNonPageContentBlocks /> );

		expect( actions.setBlockEditingMode ).toHaveBeenCalledWith(
			'content',
			'contentOnly'
		);
	} );

	it( 'keeps existing editing modes when the block tree is unchanged', () => {
		selectors.getBlockEditingModeForInnerBlocks = () => 'default';
		const { rerender } = render( <DisableNonPageContentBlocks /> );
		actions.setBlockEditingMode.mockClear();
		actions.unsetBlockEditingMode.mockClear();

		rerender( <DisableNonPageContentBlocks /> );

		expect( actions.setBlockEditingMode ).not.toHaveBeenCalled();
		expect( actions.unsetBlockEditingMode ).not.toHaveBeenCalled();
	} );

	it( 'updates the editing mode when a block becomes Post Content', () => {
		selectors.getBlockEditingModeForInnerBlocks = () => 'default';
		const getBlocksByName = vi
			.spyOn( selectors, 'getBlocksByName' )
			.mockReturnValue( [] );
		const { rerender } = render( <DisableNonPageContentBlocks /> );
		actions.setBlockEditingMode.mockClear();
		getBlocksByName.mockImplementation( ( name ) =>
			name === 'core/post-content' ? [ 'content' ] : []
		);

		rerender( <DisableNonPageContentBlocks /> );

		expect( actions.setBlockEditingMode ).toHaveBeenCalledWith(
			'content',
			'disabled',
			{ inherited: false }
		);
	} );

	it( 'updates inheritance when a disabled block becomes Post Content', () => {
		selectors.getBlockEditingModeForInnerBlocks = () => 'default';
		const getPostBlocksByName = vi
			.spyOn( selectors, 'getPostBlocksByName' )
			.mockReturnValue( [] );
		vi.spyOn( selectors, 'getBlocksByName' ).mockImplementation(
			( name ) => {
				if ( name === 'core/template-part' ) {
					return [ 'part' ];
				}
				return name === 'core/post-content' ? [ 'content' ] : [];
			}
		);
		vi.spyOn( selectors, 'getBlockOrder' ).mockReturnValue( [ 'content' ] );
		const { rerender } = render( <DisableNonPageContentBlocks /> );
		expect( actions.setBlockEditingMode ).toHaveBeenCalledWith(
			'content',
			'disabled'
		);
		actions.setBlockEditingMode.mockClear();
		getPostBlocksByName.mockReturnValue( [ 'content' ] );

		rerender( <DisableNonPageContentBlocks /> );

		expect( actions.setBlockEditingMode ).toHaveBeenCalledWith(
			'content',
			'disabled',
			{ inherited: false }
		);
	} );
} );
