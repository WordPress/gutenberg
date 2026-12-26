import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import {
	useBlockBindingsUtils,
	useBlockEditingMode,
} from '@wordpress/block-editor';
import { useSelect } from '@wordpress/data';
import {
	useEntityBinding,
	buildNavigationLinkEntityBinding,
} from '../use-entity-binding';

// Mock the entire @wordpress/block-editor module
vi.mock( import( '@wordpress/block-editor' ), () => ( {
	useBlockBindingsUtils: vi.fn(),
	useBlockEditingMode: vi.fn(),
} ) );

// Mock useSelect specifically to avoid needing to set up full data store
vi.mock( import( '@wordpress/data' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	useSelect: vi.fn(),
} ) );

describe( 'useEntityBinding', () => {
	const mockUpdateBlockBindings = vi.fn();

	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( useBlockBindingsUtils ).mockReturnValue( {
			updateBlockBindings: mockUpdateBlockBindings,
		} as never );
		vi.mocked( useBlockEditingMode ).mockReturnValue( 'default' );
		vi.mocked( useSelect ).mockReturnValue( true as never );
	} );

	describe( 'hasUrlBinding', () => {
		it( 'should return false when no binding exists', () => {
			const attributes = {
				metadata: {},
				id: null,
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			expect( result.current.hasUrlBinding ).toBe( false );
		} );

		it( 'should return true when core/post-data binding exists with id for post-type', () => {
			const attributes = {
				metadata: {
					bindings: {
						url: {
							source: 'core/post-data',
							args: { field: 'link' },
						},
					},
				},
				id: 123,
				kind: 'post-type',
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			expect( result.current.hasUrlBinding ).toBe( true );
		} );

		it( 'should return true when core/term-data binding exists with id for taxonomy', () => {
			const attributes = {
				metadata: {
					bindings: {
						url: {
							source: 'core/term-data',
							args: { field: 'link' },
						},
					},
				},
				id: 123,
				kind: 'taxonomy',
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			expect( result.current.hasUrlBinding ).toBe( true );
		} );

		it( 'should return false when source is not core/post-data or core/term-data', () => {
			const attributes = {
				metadata: {
					bindings: {
						url: {
							source: 'some-other-source',
							args: { field: 'url' },
						},
					},
				},
				id: 123,
				kind: 'post-type',
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			expect( result.current.hasUrlBinding ).toBe( false );
		} );

		it( 'should return false when core/post-data binding exists but no id', () => {
			const attributes = {
				metadata: {
					bindings: {
						url: {
							source: 'core/post-data',
							args: { field: 'link' },
						},
					},
				},
				id: null,
				kind: 'post-type',
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			expect( result.current.hasUrlBinding ).toBe( false );
		} );

		it( 'should return false when binding source is null', () => {
			const attributes = {
				metadata: {
					bindings: {
						url: {
							source: null,
							args: null,
						},
					},
				},
				id: 123,
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			expect( result.current.hasUrlBinding ).toBe( false );
		} );
	} );

	it( 'should clear binding when clearBinding is called and binding exists', () => {
		const attributes = {
			metadata: {
				bindings: {
					url: {
						source: 'core/post-data',
						args: { field: 'link' },
					},
				},
			},
			id: 123,
			kind: 'post-type',
		};

		const { result } = renderHook( () =>
			useEntityBinding( {
				clientId: 'test-client-id',
				attributes,
			} )
		);

		act( () => {
			result.current.clearBinding();
		} );

		expect( mockUpdateBlockBindings ).toHaveBeenCalledWith( {
			url: undefined,
		} );
	} );

	it( 'should NOT call updateBlockBindings when clearBinding is called and no binding exists', () => {
		const attributes = {
			metadata: {},
			id: null,
		};

		const { result } = renderHook( () =>
			useEntityBinding( {
				clientId: 'test-client-id',
				attributes,
			} )
		);

		act( () => {
			result.current.clearBinding();
		} );

		expect( mockUpdateBlockBindings ).not.toHaveBeenCalled();
	} );

	it( 'should call updateBlockBindings when clearBinding is called and binding exists even with null source', () => {
		const attributes = {
			metadata: {
				bindings: {
					url: {
						source: null,
						args: null,
					},
				},
			},
			id: 123,
		};

		const { result } = renderHook( () =>
			useEntityBinding( {
				clientId: 'test-client-id',
				attributes,
			} )
		);

		act( () => {
			result.current.clearBinding();
		} );

		expect( mockUpdateBlockBindings ).toHaveBeenCalledWith( {
			url: undefined,
		} );
	} );

	it( 'should create core/post-data binding when createBinding is called for post-type', () => {
		const attributes = {
			metadata: {},
			id: null,
			kind: 'post-type',
		};

		const { result } = renderHook( () =>
			useEntityBinding( {
				clientId: 'test-client-id',
				attributes,
			} )
		);

		act( () => {
			result.current.createBinding();
		} );

		expect( mockUpdateBlockBindings ).toHaveBeenCalledWith( {
			url: {
				source: 'core/post-data',
				args: {
					field: 'link',
				},
			},
		} );
	} );

	describe( 'isEntityHomepage', () => {
		const frontPageId = 7;

		function boundAttributes( attributes: Record< string, unknown > ) {
			return {
				metadata: {
					bindings: {
						url: {
							source:
								attributes.kind === 'taxonomy'
									? 'core/term-data'
									: 'core/post-data',
							args: { field: 'link' },
						},
					},
				},
				...attributes,
			};
		}

		function mockStore( {
			record,
			site = { show_on_front: 'page', page_on_front: frontPageId },
			hasResolved = true,
		}: {
			record?: Record< string, unknown >;
			site?: Record< string, unknown >;
			hasResolved?: boolean;
		} ) {
			vi.mocked( useSelect ).mockImplementation( ( (
				callback: ( select: unknown ) => unknown
			) =>
				callback( () => ( {
					getEntityRecord: ( kind: string, name: string ) =>
						kind === 'root' && name === '__unstableBase'
							? site
							: record,
					hasFinishedResolution: () => hasResolved,
				} ) ) ) as never );
		}

		function renderBinding( attributes: Record< string, unknown > ) {
			return renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			).result.current;
		}

		it( 'is true for a page set as the static front page', () => {
			mockStore( { record: { id: frontPageId, status: 'publish' } } );

			expect(
				renderBinding(
					boundAttributes( {
						id: frontPageId,
						kind: 'post-type',
						type: 'page',
					} )
				).isEntityHomepage
			).toBe( true );
		} );

		it( 'is false for a draft page that is not the front page', () => {
			mockStore( { record: { id: 123, status: 'draft' } } );

			expect(
				renderBinding(
					boundAttributes( {
						id: 123,
						kind: 'post-type',
						type: 'page',
					} )
				).isEntityHomepage
			).toBe( false );
		} );

		it( 'is false when the front page shows the latest posts', () => {
			mockStore( {
				record: { id: frontPageId, status: 'publish' },
				// A stale value left over from an earlier static front page.
				site: { show_on_front: 'posts', page_on_front: frontPageId },
			} );

			expect(
				renderBinding(
					boundAttributes( {
						id: frontPageId,
						kind: 'post-type',
						type: 'page',
					} )
				).isEntityHomepage
			).toBe( false );
		} );

		it( 'is false for a term whose ID matches the front page', () => {
			mockStore( { record: { id: frontPageId, name: 'News' } } );

			expect(
				renderBinding(
					boundAttributes( {
						id: frontPageId,
						kind: 'taxonomy',
						type: 'category',
					} )
				).isEntityHomepage
			).toBe( false );
		} );

		it( 'is undefined while the entity is loading, so the URL decides', () => {
			mockStore( { record: undefined, hasResolved: false } );

			expect(
				renderBinding(
					boundAttributes( {
						id: frontPageId,
						kind: 'post-type',
						type: 'page',
					} )
				).isEntityHomepage
			).toBeUndefined();
		} );

		it( 'is undefined for a link that is not bound to an entity', () => {
			mockStore( { record: undefined } );

			expect(
				renderBinding( {
					metadata: {},
					id: null,
					url: '/',
				} ).isEntityHomepage
			).toBeUndefined();
		} );
	} );

	describe( 'buildNavigationLinkEntityBinding', () => {
		it( 'returns correct binding for post-type', () => {
			const binding = buildNavigationLinkEntityBinding( 'post-type' );
			expect( binding ).toEqual( {
				url: {
					source: 'core/post-data',
					args: { field: 'link' },
				},
			} );
		} );

		it( 'returns correct binding for taxonomy', () => {
			const binding = buildNavigationLinkEntityBinding( 'taxonomy' );
			expect( binding ).toEqual( {
				url: {
					source: 'core/term-data',
					args: { field: 'link' },
				},
			} );
		} );

		it( 'throws error when called without parameter', () => {
			expect( () => {
				buildNavigationLinkEntityBinding();
			} ).toThrow(
				'buildNavigationLinkEntityBinding requires a kind parameter'
			);
		} );

		it( 'throws error for invalid kind', () => {
			expect( () => {
				buildNavigationLinkEntityBinding( 'invalid-kind' );
			} ).toThrow( 'Invalid kind "invalid-kind"' );
		} );

		it( 'throws error for null kind', () => {
			expect( () => {
				buildNavigationLinkEntityBinding( null as unknown as string );
			} ).toThrow( 'Invalid kind "null"' );
		} );

		it( 'throws error for empty string', () => {
			expect( () => {
				buildNavigationLinkEntityBinding( '' );
			} ).toThrow( 'Invalid kind ""' );
		} );

		it( 'handles invalid kind gracefully in createBinding', () => {
			const attributes = {
				metadata: {},
				id: null,
				kind: 'invalid-kind',
			};

			const { result } = renderHook( () =>
				useEntityBinding( {
					clientId: 'test-client-id',
					attributes,
				} )
			);

			act( () => {
				result.current.createBinding();
			} );

			expect( console ).toHaveWarnedWith(
				'Failed to create entity binding:',
				expect.stringContaining( 'Invalid kind "invalid-kind"' )
			);

			// Should not call updateBlockBindings when validation fails
			expect( mockUpdateBlockBindings ).not.toHaveBeenCalled();
		} );
	} );
} );
