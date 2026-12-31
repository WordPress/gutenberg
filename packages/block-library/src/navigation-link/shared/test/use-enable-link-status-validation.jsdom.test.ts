import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSelect } from '@wordpress/data';
import { useEnableLinkStatusValidation } from '../use-enable-link-status-validation';

// Mock useSelect directly at the implementation level to avoid loading complex dependencies
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

describe( 'useEnableLinkStatusValidation', () => {
	const mockClientId = 'test-client-id';
	const mockRootNavigationId = 'root-navigation-id';
	const mockSelectedBlockId = 'selected-block-id';

	beforeEach( () => {
		vi.clearAllMocks();
	} );

	it( 'should return true when root navigation block is selected', () => {
		vi.mocked( useSelect ).mockImplementation( ( (
			callback: ( select: () => unknown ) => unknown
		) => {
			return callback( () => ( {
				getSelectedBlockClientId: () => mockRootNavigationId,
				hasSelectedInnerBlock: () => false,
				getBlockParentsByBlockName: () => [ mockRootNavigationId ],
			} ) );
		} ) as never );

		const { result } = renderHook( () =>
			useEnableLinkStatusValidation( mockClientId )
		);

		expect( result.current ).toBe( true );
	} );

	it( 'should return true when an inner block of root navigation is selected', () => {
		vi.mocked( useSelect ).mockImplementation( ( (
			callback: ( select: () => unknown ) => unknown
		) => {
			return callback( () => ( {
				getSelectedBlockClientId: () => mockSelectedBlockId,
				hasSelectedInnerBlock: ( clientId: string, deep: boolean ) =>
					clientId === mockRootNavigationId && deep === true,
				getBlockParentsByBlockName: () => [ mockRootNavigationId ],
			} ) );
		} ) as never );

		const { result } = renderHook( () =>
			useEnableLinkStatusValidation( mockClientId )
		);

		expect( result.current ).toBe( true );
	} );

	it( 'should return false when neither root navigation nor its inner blocks are selected', () => {
		vi.mocked( useSelect ).mockImplementation( ( (
			callback: ( select: () => unknown ) => unknown
		) => {
			return callback( () => ( {
				getSelectedBlockClientId: () => 'other-block-id',
				hasSelectedInnerBlock: () => false,
				getBlockParentsByBlockName: () => [ mockRootNavigationId ],
			} ) );
		} ) as never );

		const { result } = renderHook( () =>
			useEnableLinkStatusValidation( mockClientId )
		);

		expect( result.current ).toBe( false );
	} );

	it( 'should handle case when root navigation id is not found', () => {
		vi.mocked( useSelect ).mockImplementation( ( (
			callback: ( select: () => unknown ) => unknown
		) => {
			return callback( () => ( {
				getSelectedBlockClientId: () => mockSelectedBlockId,
				hasSelectedInnerBlock: () => false,
				getBlockParentsByBlockName: () => [],
			} ) );
		} ) as never );

		const { result } = renderHook( () =>
			useEnableLinkStatusValidation( mockClientId )
		);

		// When rootNavigationId is undefined (empty array),
		// both conditions will be false
		expect( result.current ).toBe( false );
	} );

	it( 'should update when clientId changes', () => {
		const newClientId = 'new-client-id';
		const newRootNavigationId = 'new-root-navigation-id';

		vi.mocked( useSelect ).mockImplementation( ( (
			callback: ( select: () => unknown ) => unknown
		) => {
			return callback( () => ( {
				getSelectedBlockClientId: () => newRootNavigationId,
				hasSelectedInnerBlock: () => false,
				getBlockParentsByBlockName: ( clientId: string ) => {
					return clientId === newClientId
						? [ newRootNavigationId ]
						: [ mockRootNavigationId ];
				},
			} ) );
		} ) as never );

		const { result, rerender } = renderHook(
			( { clientId } ) => useEnableLinkStatusValidation( clientId ),
			{
				initialProps: { clientId: mockClientId },
			}
		);

		// Initially false (different IDs)
		expect( result.current ).toBe( false );

		// Rerender with new clientId
		rerender( { clientId: newClientId } );

		// Should now be true (matching IDs)
		expect( result.current ).toBe( true );
	} );
} );
