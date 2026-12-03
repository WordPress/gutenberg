import {
	afterAll,
	afterEach,
	beforeAll,
	beforeEach,
	describe,
	expect,
	it,
} from 'vitest';
import {
	registerBlockType,
	registerBlockVariation,
	unregisterBlockType,
	unregisterBlockVariation,
} from '@wordpress/blocks';
import { select, dispatch } from '@wordpress/data';
import type { Block, BlockConfiguration } from '@wordpress/blocks';
import { store } from '../';
import { isFiltered } from '../utils';
import type { BlockPattern, TreeBlock } from '../types';

type DeepPartial< T > = T extends ( ...args: never[] ) => unknown
	? T
	: T extends object
		? { [ P in keyof T ]?: DeepPartial< T[ P ] > }
		: T;

/*
 * Fixtures set only the fields the selector under test reads, down to the
 * inner blocks, so this marks the deliberately partial blocks and types.
 */
function partial< T >( fixture: DeepPartial< T > ) {
	return fixture as T;
}

describe( 'selectors', () => {
	beforeEach( () => {
		registerBlockType(
			'core/test-block-a',
			partial< BlockConfiguration >( {
				apiVersion: 3,
				save: ( props ) => props.attributes.text as string,
				category: 'design',
				title: 'Test Block A',
				icon: 'test',
				keywords: [ 'testing' ],
			} )
		);

		registerBlockType(
			'core/test-block-b',
			partial< BlockConfiguration >( {
				apiVersion: 3,
				save: ( props ) => props.attributes.text as string,
				category: 'text',
				title: 'Test Block B',
				icon: 'test',
				keywords: [ 'testing' ],
				supports: {
					multiple: false,
				},
			} )
		);
	} );

	afterEach( async () => {
		unregisterBlockType( 'core/test-block-a' );
		unregisterBlockType( 'core/test-block-b' );
	} );

	describe( '__experimentalGetAllowedPatterns', () => {
		beforeAll( async () => {
			await dispatch( store ).resetBlocks( [
				partial< Block >( {
					clientId: 'block1',
					name: 'core/test-block-a',
					innerBlocks: [],
				} ),
				partial< Block >( {
					clientId: 'block2',
					name: 'core/test-block-b',
					innerBlocks: [],
				} ),
			] );
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [
					{
						name: 'pattern-a',
						title: 'pattern with a',
						content: `<!-- wp:test-block-a --><!-- /wp:test-block-a -->`,
					},
					{
						name: 'pattern-b',
						title: 'pattern with b',
						content:
							'<!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					},
					{
						name: 'pattern-c',
						title: 'pattern hidden from UI',
						inserter: false,
						content:
							'<!-- wp:test-block-a --><!-- /wp:test-block-a -->',
					},
				],
			} );
			await dispatch( store ).updateBlockListSettings( 'block1', {
				allowedBlocks: [ 'core/test-block-b' ],
			} );
		} );

		afterAll( async () => {
			await dispatch( store ).resetBlocks( [] );
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [],
			} );
			await dispatch( store ).updateBlockListSettings( 'block1', {} );
		} );

		it( 'should return all patterns for root level', () => {
			expect(
				select( store ).__experimentalGetAllowedPatterns( null )
			).toHaveLength( 2 );
		} );
		it( 'should return patterns that consists of blocks allowed for the specified client ID', () => {
			expect(
				select( store ).__experimentalGetAllowedPatterns( 'block1' )
			).toHaveLength( 1 );
			expect(
				select( store ).__experimentalGetAllowedPatterns( 'block2' )
			).toHaveLength( 0 );
		} );
		it( 'should return empty array if only patterns hidden from UI exist', async () => {
			const patterns =
				select( store ).getSettings().__experimentalBlockPatterns!;

			try {
				await dispatch( store ).updateSettings( {
					__experimentalBlockPatterns: patterns.filter(
						( { inserter } ) => inserter === false
					),
				} );

				expect(
					select( store ).__experimentalGetAllowedPatterns( null )
				).toHaveLength( 0 );
			} finally {
				await dispatch( store ).updateSettings( {
					__experimentalBlockPatterns: patterns,
				} );
			}
		} );
	} );

	describe( '__experimentalGetParsedPattern', () => {
		beforeAll( async () => {
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [
					{
						name: 'pattern-a',
						title: 'pattern with a',
						content: `<!-- wp:test-block-a --><!-- /wp:test-block-a -->`,
					},
					{
						name: 'pattern-hidden-from-ui',
						title: 'pattern hidden from UI',
						inserter: false,
						content:
							'<!-- wp:test-block-a --><!-- /wp:test-block-a --><!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					},
				],
			} );
		} );

		afterAll( async () => {
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [],
			} );
		} );

		it( 'should return proper results when pattern does not exist', () => {
			expect(
				select( store ).__experimentalGetParsedPattern( 'not there' )
			).toBeNull();
		} );
		it( 'should return existing pattern properly parsed', () => {
			const { name, blocks } =
				select( store ).__experimentalGetParsedPattern( 'pattern-a' )!;
			expect( name ).toEqual( 'pattern-a' );
			expect( blocks ).toHaveLength( 1 );
			expect( blocks[ 0 ] ).toEqual(
				expect.objectContaining( {
					name: 'core/test-block-a',
				} )
			);
		} );
		it( 'should return hidden from UI pattern when requested', () => {
			const { name, blocks, inserter } = select(
				store
			).__experimentalGetParsedPattern( 'pattern-hidden-from-ui' )!;
			expect( name ).toEqual( 'pattern-hidden-from-ui' );
			expect( inserter ).toBeFalsy();
			expect( blocks ).toHaveLength( 2 );
			expect( blocks[ 0 ] ).toEqual(
				expect.objectContaining( {
					name: 'core/test-block-a',
				} )
			);
		} );
	} );

	describe( 'getPatternsByBlockTypes', () => {
		beforeAll( async () => {
			await dispatch( store ).resetBlocks( [
				partial< Block >( {
					clientId: 'block1',
					name: 'core/test-block-a',
					innerBlocks: [],
				} ),
			] );
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [
					{
						name: 'pattern-a',
						blockTypes: [ 'test/block-a' ],
						title: 'pattern a',
						content:
							'<!-- wp:test-block-a --><!-- /wp:test-block-a -->',
					},
					{
						name: 'pattern-b',
						blockTypes: [ 'test/block-b' ],
						title: 'pattern b',
						content:
							'<!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					},
					partial< BlockPattern >( {
						title: 'pattern c',
						blockTypes: [ 'test/block-a' ],
						content:
							'<!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					} ),
				],
			} );
			await dispatch( store ).updateBlockListSettings( 'block1', {
				allowedBlocks: [ 'core/test-block-b' ],
			} );
		} );

		afterAll( async () => {
			await dispatch( store ).resetBlocks( [] );
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [],
			} );
			await dispatch( store ).updateBlockListSettings( 'block1', {} );
		} );

		it( 'should return empty array if no block name is provided', () => {
			expect( select( store ).getPatternsByBlockTypes() ).toEqual( [] );
		} );
		it( 'should return empty array if no match is found', () => {
			const patterns = select( store ).getPatternsByBlockTypes(
				'test/block-not-exists'
			);
			expect( patterns ).toEqual( [] );
		} );
		it( 'should return the same empty array in both empty array cases', () => {
			const patterns1 = select( store ).getPatternsByBlockTypes();
			const patterns2 = select( store ).getPatternsByBlockTypes(
				'test/block-not-exists'
			);
			expect( patterns1 ).toBe( patterns2 );
		} );
		it( 'should return proper results when there are matched block patterns', () => {
			const patterns =
				select( store ).getPatternsByBlockTypes( 'test/block-a' );
			expect( patterns ).toHaveLength( 2 );
			expect( patterns ).toEqual(
				expect.arrayContaining( [
					expect.objectContaining( { title: 'pattern a' } ),
					expect.objectContaining( { title: 'pattern c' } ),
				] )
			);
		} );
		it( 'should return proper result with matched patterns and allowed blocks from rootClientId', () => {
			const patterns = select( store ).getPatternsByBlockTypes(
				'test/block-a',
				'block1'
			);
			expect( patterns ).toHaveLength( 1 );
			expect( patterns[ 0 ] ).toEqual(
				expect.objectContaining( { title: 'pattern c' } )
			);
		} );
	} );

	describe( '__experimentalGetPatternTransformItems', () => {
		beforeAll( async () => {
			await dispatch( store ).resetBlocks( [
				partial< Block >( {
					clientId: 'block1',
					name: 'core/test-block-a',
					innerBlocks: [],
				} ),
				partial< Block >( {
					clientId: 'block2',
					name: 'core/test-block-b',
					innerBlocks: [],
				} ),
			] );
			await dispatch( store ).setHasControlledInnerBlocks(
				'block2-clientId',
				true
			);
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [
					{
						name: 'pattern-a',
						blockTypes: [ 'test/block-a' ],
						title: 'pattern a',
						content:
							'<!-- wp:test-block-a --><!-- /wp:test-block-a -->',
					},
					{
						name: 'pattern-b',
						blockTypes: [ 'test/block-b' ],
						title: 'pattern b',
						content:
							'<!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					},
					{
						name: 'pattern-c',
						title: 'pattern c',
						blockTypes: [ 'test/block-a' ],
						content:
							'<!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					},
					{
						name: 'pattern-mix',
						title: 'pattern mix',
						blockTypes: [
							'core/test-block-a',
							'core/test-block-b',
						],
						content:
							'<!-- wp:test-block-b --><!-- /wp:test-block-b -->',
					},
				],
			} );
		} );

		afterAll( async () => {
			await dispatch( store ).resetBlocks( [] );
			await dispatch( store ).updateSettings( {
				__experimentalBlockPatterns: [],
			} );
			await dispatch( store ).updateBlockListSettings( 'block1', {} );
		} );

		describe( 'should return empty array', () => {
			it( 'when no blocks are selected', () => {
				expect(
					// @ts-expect-error Deliberately no blocks.
					select( store ).__experimentalGetPatternTransformItems()
				).toEqual( [] );
			} );
			it( 'when a selected block has inner blocks', () => {
				const blocks = partial< TreeBlock[] >( [
					{ name: 'core/test-block-a', innerBlocks: [] },
					{
						name: 'core/test-block-b',
						innerBlocks: [ { name: 'some inner block' } ],
					},
				] );
				expect(
					select( store ).__experimentalGetPatternTransformItems(
						blocks
					)
				).toEqual( [] );
			} );
			it( 'when a selected block has controlled inner blocks', () => {
				const blocks = partial< TreeBlock[] >( [
					{ name: 'core/test-block-a', innerBlocks: [] },
					{
						name: 'core/test-block-b',
						clientId: 'block2-clientId',
						innerBlocks: [],
					},
				] );
				expect(
					select( store ).__experimentalGetPatternTransformItems(
						blocks
					)
				).toEqual( [] );
			} );
			it( 'when no patterns are available based on the selected blocks', () => {
				const blocks = partial< TreeBlock[] >( [
					{ name: 'block-with-no-patterns', innerBlocks: [] },
				] );
				expect(
					select( store ).__experimentalGetPatternTransformItems(
						blocks
					)
				).toEqual( [] );
			} );
		} );
		describe( 'should return proper results', () => {
			it( 'when a single block is selected', () => {
				const blocks = partial< TreeBlock[] >( [
					{ name: 'core/test-block-b', innerBlocks: [] },
				] );
				const patterns =
					select( store ).__experimentalGetPatternTransformItems(
						blocks
					);
				expect( patterns ).toHaveLength( 1 );
				expect( patterns[ 0 ] ).toEqual(
					expect.objectContaining( {
						name: 'pattern-mix',
					} )
				);
			} );
			it( 'when different multiple blocks are selected', () => {
				const blocks = partial< TreeBlock[] >( [
					{ name: 'core/test-block-b', innerBlocks: [] },
					{ name: 'test/block-b', innerBlocks: [] },
					{ name: 'some other block', innerBlocks: [] },
				] );
				const patterns =
					select( store ).__experimentalGetPatternTransformItems(
						blocks
					);
				expect( patterns ).toHaveLength( 2 );
				expect( patterns ).toEqual(
					expect.arrayContaining( [
						expect.objectContaining( {
							name: 'pattern-mix',
						} ),
						expect.objectContaining( {
							name: 'pattern-b',
						} ),
					] )
				);
			} );
			it( 'when multiple blocks are selected containing multiple times the same block', () => {
				const blocks = partial< TreeBlock[] >( [
					{ name: 'core/test-block-b', innerBlocks: [] },
					{ name: 'some other block', innerBlocks: [] },
					{ name: 'core/test-block-a', innerBlocks: [] },
					{ name: 'core/test-block-b', innerBlocks: [] },
				] );
				const patterns =
					select( store ).__experimentalGetPatternTransformItems(
						blocks
					);
				expect( patterns ).toHaveLength( 1 );
				expect( patterns[ 0 ] ).toEqual(
					expect.objectContaining( {
						name: 'pattern-mix',
					} )
				);
			} );
		} );
	} );

	describe( 'getInserterItems', () => {
		const options = { [ isFiltered ]: false };
		const getItemIds = () =>
			select( store )
				.getInserterItems( null, options )
				.map( ( { id } ) => id );

		it( 'should reflect registered and unregistered variations', () => {
			expect( getItemIds() ).not.toContain( 'core/test-block-a/foo' );

			registerBlockVariation( 'core/test-block-a', {
				name: 'foo',
				title: 'Foo',
			} );
			expect( getItemIds() ).toContain( 'core/test-block-a/foo' );

			unregisterBlockVariation( 'core/test-block-a', 'foo' );
			expect( getItemIds() ).not.toContain( 'core/test-block-a/foo' );
		} );
	} );

	describe( '__experimentalGetAllowedBlocks', () => {
		const DEPRECATION_MESSAGE =
			'wp.data.select( "core/block-editor" ).__experimentalGetAllowedBlocks is deprecated since version 6.2 and will be removed in version 6.4. Please use wp.data.select( "core/block-editor" ).getAllowedBlocks instead.';

		beforeAll( async () => {
			await dispatch( store ).resetBlocks( [
				partial< Block >( {
					clientId: 'parent-block',
					name: 'core/test-block-a',
					innerBlocks: [],
				} ),
			] );
			await dispatch( store ).updateBlockListSettings( 'parent-block', {
				allowedBlocks: [ 'core/test-block-b' ],
			} );
		} );

		afterAll( async () => {
			await dispatch( store ).resetBlocks( [] );
			await dispatch( store ).updateBlockListSettings(
				'parent-block',
				{}
			);
		} );

		it( 'should return undefined when root client ID is null or missing', () => {
			expect(
				select( store ).__experimentalGetAllowedBlocks( null )
			).toBeUndefined();
			expect( console ).toHaveWarnedWith( DEPRECATION_MESSAGE );
		} );

		it( 'should delegate to getAllowedBlocks and return allowed blocks for a root client ID', () => {
			const allowed =
				select( store ).__experimentalGetAllowedBlocks(
					'parent-block'
				);
			expect( allowed ).toEqual(
				select( store ).getAllowedBlocks( 'parent-block' )
			);
			expect(
				allowed?.map( ( b ) => ( typeof b === 'string' ? b : b.name ) )
			).toEqual( [ 'core/test-block-b' ] );
			expect( console ).toHaveWarnedWith( DEPRECATION_MESSAGE );
		} );
	} );

	describe( 'updateBlock with innerBlocks', () => {
		afterEach( async () => {
			await dispatch( store ).resetBlocks( [] );
		} );

		it( 'should keep block selectors consistent after updating innerBlocks', async () => {
			const existingChild = partial< Block >( {
				clientId: 'child-1',
				name: 'core/test-block-b',
				attributes: { text: 'first' },
				innerBlocks: [],
			} );
			await dispatch( store ).resetBlocks( [
				partial< Block >( {
					clientId: 'parent-1',
					name: 'core/test-block-a',
					attributes: {},
					innerBlocks: [ existingChild ],
				} ),
			] );

			const addedChild = partial< Block >( {
				clientId: 'child-2',
				name: 'core/test-block-b',
				attributes: { text: 'second' },
				innerBlocks: [],
			} );

			await dispatch( store ).updateBlock( 'parent-1', {
				innerBlocks: [ existingChild, addedChild ],
			} );

			expect( select( store ).getBlockOrder( 'parent-1' ) ).toEqual( [
				'child-1',
				'child-2',
			] );
			expect(
				select( store )
					.getBlocks( 'parent-1' )
					.map( ( block ) => block.clientId )
			).toEqual( [ 'child-1', 'child-2' ] );
			expect( select( store ).getBlock( 'child-2' ) ).toMatchObject( {
				clientId: 'child-2',
				name: 'core/test-block-b',
				attributes: { text: 'second' },
			} );
			expect( select( store ).getBlockRootClientId( 'child-2' ) ).toBe(
				'parent-1'
			);
			expect(
				select( store ).getClientIdsOfDescendants( 'parent-1' )
			).toEqual( [ 'child-1', 'child-2' ] );
		} );
	} );
} );
