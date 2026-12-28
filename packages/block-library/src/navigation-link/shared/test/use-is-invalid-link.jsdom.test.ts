import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useBlockEditingMode } from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import { useIsInvalidLink } from '../use-is-invalid-link';

vi.mock( import( '@wordpress/block-editor' ), () => ( {
	useBlockEditingMode: vi.fn(),
} ) );

// Mock useSelect so the selector runs against a fake core-data store.
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

const getEntityRecord = vi.fn();
const hasFinishedResolution = vi.fn();

function mockStore( {
	record,
	hasResolved = true,
}: {
	record?: Record< string, unknown >;
	hasResolved?: boolean;
} ) {
	getEntityRecord.mockReturnValue( record );
	hasFinishedResolution.mockReturnValue( hasResolved );
}

describe( 'useIsInvalidLink', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( useBlockEditingMode ).mockReturnValue( 'default' );
		vi.mocked( useSelect ).mockImplementation( ( ( mapSelect: Function ) =>
			mapSelect( () => ( {
				getEntityRecord,
				hasFinishedResolution,
			} ) ) ) as never );
	} );

	it( 'is valid when a post exists and is published', () => {
		mockStore( { record: { id: 1, status: 'publish' } } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'post-type', 'page', 1, true )
		);
		expect( result.current ).toEqual( [ false, false ] );
		expect( getEntityRecord ).toHaveBeenCalledWith( 'postType', 'page', 1 );
	} );

	it( 'is invalid when a post is trashed', () => {
		mockStore( { record: { id: 1, status: 'trash' } } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'post-type', 'post', 1, true )
		);
		expect( result.current ).toEqual( [ true, false ] );
	} );

	it( 'is a draft when a post is a draft', () => {
		mockStore( { record: { id: 1, status: 'draft' } } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'post-type', 'page', 1, true )
		);
		expect( result.current ).toEqual( [ false, true ] );
	} );

	it( 'is invalid when a custom post type entry is deleted', () => {
		mockStore( { record: undefined } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'post-type', 'book', 7, true )
		);
		expect( result.current ).toEqual( [ true, false ] );
		expect( getEntityRecord ).toHaveBeenCalledWith( 'postType', 'book', 7 );
	} );

	it( 'is invalid when a category is deleted', () => {
		mockStore( { record: undefined } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'category', 3, true )
		);
		expect( result.current ).toEqual( [ true, false ] );
		expect( getEntityRecord ).toHaveBeenCalledWith(
			'taxonomy',
			'category',
			3
		);
	} );

	it( 'maps tag links to the post_tag taxonomy', () => {
		mockStore( { record: undefined } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'tag', 4, true )
		);
		expect( result.current ).toEqual( [ true, false ] );
		expect( getEntityRecord ).toHaveBeenCalledWith(
			'taxonomy',
			'post_tag',
			4
		);
	} );

	it( 'is invalid when a custom taxonomy term is deleted', () => {
		mockStore( { record: undefined } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'genre', 5, true )
		);
		expect( result.current ).toEqual( [ true, false ] );
		expect( getEntityRecord ).toHaveBeenCalledWith(
			'taxonomy',
			'genre',
			5
		);
	} );

	it( 'is valid when a term exists', () => {
		mockStore( { record: { id: 3, name: 'News' } } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'category', 3, true )
		);
		expect( result.current ).toEqual( [ false, false ] );
	} );

	it( 'is valid while the record is still resolving', () => {
		mockStore( { record: undefined, hasResolved: false } );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'category', 3, true )
		);
		expect( result.current ).toEqual( [ false, false ] );
	} );

	it( 'does not fetch custom links', () => {
		const { result } = renderHook( () =>
			useIsInvalidLink( 'custom', undefined, undefined, true )
		);
		expect( result.current ).toEqual( [ false, false ] );
		expect( getEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'does not fetch when validation is not enabled', () => {
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'category', 3, false )
		);
		expect( result.current ).toEqual( [ false, false ] );
		expect( getEntityRecord ).not.toHaveBeenCalled();
	} );

	it( 'does not fetch when the block editing mode is disabled', () => {
		vi.mocked( useBlockEditingMode ).mockReturnValue( 'disabled' );
		const { result } = renderHook( () =>
			useIsInvalidLink( 'taxonomy', 'category', 3, true )
		);
		expect( result.current ).toEqual( [ false, false ] );
		expect( getEntityRecord ).not.toHaveBeenCalled();
	} );
} );
