import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import deepFreeze from 'deep-freeze';
import { addFilter, removeFilter } from '@wordpress/hooks';
import type { Block, BlockTransform } from '../../types';
import '../../store';
import {
	createBlock,
	createBlocksFromInnerBlocksTemplate,
	cloneBlock,
	cloneSanitizedBlock,
	__experimentalCloneSanitizedBlock,
	getPossibleBlockTransformations,
	switchToBlockType,
	getBlockTransforms,
	findTransform,
	isWildcardBlockTransform,
	isContainerGroupBlock,
	getBlockFromExample,
} from '../factory';
import {
	getBlockType,
	getBlockTypes,
	registerBlockType,
	unregisterBlockType,
	setGroupingBlockName,
} from '../registration';
import { logged as warningLoggedSet } from '../../../../warning/src/utils';
import { partial } from '../../store/test/fixtures/types';

const noop = () => null;
const transformNoop = () => [] as Block[];

describe( 'block factory', () => {
	const defaultBlockSettings = {
		apiVersion: 3,
		attributes: {
			value: {
				type: 'string',
			},
		},
		save: noop,
		category: 'text',
		title: 'block title',
	};

	beforeEach( () => {
		// Reset warning logging so deduped warnings fire within each test.
		warningLoggedSet.clear();
	} );

	afterEach( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	describe( 'createBlock()', () => {
		it( 'should create a block given its blockType, attributes, inner blocks', () => {
			registerBlockType( 'core/test-block', {
				apiVersion: 3,
				attributes: {
					align: {
						type: 'string',
					},
					includesDefault: {
						type: 'boolean',
						default: true,
					},
					includesFalseyDefault: {
						type: 'number',
						default: 0,
					},
				},
				save: noop,
				category: 'text',
				title: 'test block',
			} );
			const block = createBlock( 'core/test-block', { align: 'left' }, [
				createBlock( 'core/test-block' ),
			] );

			expect( block.name ).toEqual( 'core/test-block' );
			expect( block.attributes ).toEqual( {
				includesDefault: true,
				includesFalseyDefault: 0,
				align: 'left',
			} );
			expect( block.isValid ).toBe( true );
			expect( block.innerBlocks ).toHaveLength( 1 );
			expect( block.innerBlocks[ 0 ].name ).toBe( 'core/test-block' );
			expect( typeof block.clientId ).toBe( 'string' );
		} );

		it( 'should cast children and node source attributes with default undefined', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					content: {
						type: 'array',
						source: 'children',
					},
				},
			} );

			const block = createBlock( 'core/test-block' );

			expect( block.attributes ).toEqual( {
				content: [],
			} );
		} );

		it( 'should cast children and node source attributes with string as default', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					content: {
						type: 'array',
						source: 'children',
						default: 'test',
					},
				},
			} );

			const block = createBlock( 'core/test-block' );

			expect( block.attributes ).toEqual( {
				content: [ 'test' ],
			} );
		} );

		it( 'should cast children and node source attributes with unknown type as default', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					content: {
						type: 'array',
						source: 'children',
						default: 1,
					},
				},
			} );

			const block = createBlock( 'core/test-block' );

			expect( block.attributes ).toEqual( {
				content: [],
			} );
		} );

		it( 'should cast rich-text source attributes', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					content: {
						source: 'html',
					},
				},
			} );

			const block = createBlock( 'core/test-block', {
				content: 'test',
			} );

			expect( block.attributes ).toEqual( {
				content: 'test',
			} );
		} );

		it( 'should sanitize attributes not defined in the block type', () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					align: {
						type: 'string',
					},
				},
			} );

			const block = createBlock( 'core/test-block', {
				notDefined: 'not-defined',
			} );

			expect( block.attributes ).toEqual( {} );
		} );

		it( 'should attach innerContent for the Custom HTML block', () => {
			registerBlockType( 'core/html', defaultBlockSettings );

			const block = createBlock( 'core/html', {}, [], [ '<div></div>' ] );

			expect( block.innerContent ).toEqual( [ '<div></div>' ] );
		} );

		it( 'should ignore innerContent and warn for other blocks', () => {
			registerBlockType( 'core/test-block', defaultBlockSettings );

			const block = createBlock(
				'core/test-block',
				{},
				[],
				[ '<div></div>' ]
			);

			expect( block.innerContent ).toBeUndefined();
			expect( console ).toHaveWarned();
		} );
	} );

	describe( 'createBlocksFromInnerBlocksTemplate', () => {
		it( 'should create a block without InnerBlocks', () => {
			const blockName = 'core/test-block';
			registerBlockType( blockName, { ...defaultBlockSettings } );
			const res = createBlock(
				blockName,
				{ ...defaultBlockSettings },
				createBlocksFromInnerBlocksTemplate()
			);
			expect( res ).toEqual(
				expect.objectContaining( {
					name: blockName,
					innerBlocks: [],
				} )
			);
		} );
		describe( 'create block with InnerBlocks', () => {
			beforeEach( () => {
				registerBlockType( 'core/test-block', {
					...defaultBlockSettings,
				} );
				registerBlockType( 'core/test-other', {
					...defaultBlockSettings,
				} );
				registerBlockType( 'core/test-paragraph', {
					...defaultBlockSettings,
					attributes: {
						content: {
							type: 'string',
							default: 'hello',
						},
					},
				} );
			} );
			it( 'should create block with InnerBlocks from template', () => {
				const res = createBlock(
					'core/test-block',
					defaultBlockSettings,
					createBlocksFromInnerBlocksTemplate( [
						[ 'core/test-other' ],
						[ 'core/test-paragraph', { content: 'fromTemplate' } ],
						[ 'core/test-paragraph' ],
					] )
				);
				expect( res.innerBlocks ).toHaveLength( 3 );
				expect( res.innerBlocks ).toEqual(
					expect.arrayContaining( [
						expect.objectContaining( {
							name: 'core/test-other',
						} ),
						expect.objectContaining( {
							name: 'core/test-paragraph',
							attributes: { content: 'fromTemplate' },
						} ),
						expect.objectContaining( {
							name: 'core/test-paragraph',
							attributes: { content: 'hello' },
						} ),
					] )
				);
			} );
			it( 'should create blocks with InnerBlocks template and InnerBlock objects', () => {
				const nestedInnerBlocks = [
					createBlock( 'core/test-other' ),
					createBlock( 'core/test-paragraph' ),
				];
				const res = createBlock(
					'core/test-block',
					defaultBlockSettings,
					createBlocksFromInnerBlocksTemplate( [
						[ 'core/test-other' ],
						[
							'core/test-paragraph',
							{ content: 'fromTemplate' },
							nestedInnerBlocks,
						],
					] )
				);
				expect( res.innerBlocks ).toHaveLength( 2 );
				expect( res.innerBlocks ).toEqual(
					expect.arrayContaining( [
						expect.objectContaining( {
							name: 'core/test-other',
						} ),
						expect.objectContaining( {
							name: 'core/test-paragraph',
							attributes: { content: 'fromTemplate' },
							innerBlocks: expect.arrayContaining( [
								expect.objectContaining( {
									name: 'core/test-other',
								} ),
								expect.objectContaining( {
									name: 'core/test-other',
								} ),
							] ),
						} ),
					] )
				);
			} );
		} );
	} );

	describe( 'cloneBlock()', () => {
		it( 'should merge attributes into the existing block', () => {
			registerBlockType( 'core/test-block', {
				apiVersion: 3,
				attributes: {
					align: {
						type: 'string',
					},
					isDifferent: {
						type: 'boolean',
						default: false,
					},
					includesDefault: {
						type: 'boolean',
						default: true,
					},
					includesFalseyDefault: {
						type: 'number',
						default: 0,
					},
					content: {
						type: 'string',
						source: 'html',
					},
					defaultContent: {
						type: 'string',
						source: 'html',
						default: 'test',
					},
					unknownDefaultContent: {
						type: 'string',
						source: 'html',
						default: 1,
					},
					htmlContent: {
						source: 'html',
					},
				},
				save: noop,
				category: 'text',
				title: 'test block',
			} );
			const block = deepFreeze(
				createBlock( 'core/test-block', { align: 'left' }, [
					createBlock( 'core/test-block' ),
				] )
			);

			const clonedBlock = cloneBlock( block as Block, {
				isDifferent: true,
				htmlContent: 'test',
			} );

			expect( clonedBlock.name ).toEqual( block.name );
			expect( clonedBlock.attributes ).toEqual( {
				includesDefault: true,
				includesFalseyDefault: 0,
				align: 'left',
				isDifferent: true,
				defaultContent: 'test',
				unknownDefaultContent: 1,
				htmlContent: 'test',
			} );
			expect( clonedBlock.innerBlocks ).toHaveLength( 1 );
			expect( typeof clonedBlock.clientId ).toBe( 'string' );
			expect( clonedBlock.clientId ).not.toBe( block.clientId );
		} );

		it( 'should replace inner blocks of the existing block', () => {
			registerBlockType( 'core/test-block', {
				apiVersion: 3,
				attributes: {
					align: {
						type: 'string',
					},
					isDifferent: {
						type: 'boolean',
						default: false,
					},
				},
				save: noop,
				category: 'text',
				title: 'test block',
			} );
			const block = deepFreeze(
				createBlock( 'core/test-block', { align: 'left' }, [
					createBlock( 'core/test-block', { align: 'right' } ),
					createBlock( 'core/test-block', { align: 'left' } ),
				] )
			);

			const clonedBlock = cloneBlock( block as Block, undefined, [
				createBlock( 'core/test-block' ),
			] );

			expect( clonedBlock.innerBlocks ).toHaveLength( 1 );
			expect(
				clonedBlock.innerBlocks[ 0 ].attributes
			).not.toHaveProperty( 'align' );
		} );

		it( 'should clone innerBlocks if innerBlocks are not passed', () => {
			registerBlockType( 'core/test-block', {
				apiVersion: 3,
				attributes: {
					align: {
						type: 'string',
					},
					isDifferent: {
						type: 'boolean',
						default: false,
					},
				},
				save: noop,
				category: 'text',
				title: 'test block',
			} );
			const block = deepFreeze(
				createBlock( 'core/test-block', { align: 'left' }, [
					createBlock( 'core/test-block', { align: 'right' } ),
					createBlock( 'core/test-block', { align: 'left' } ),
				] )
			);

			const clonedBlock = cloneBlock( block as Block );

			expect( clonedBlock.innerBlocks ).toHaveLength( 2 );
			expect( clonedBlock.innerBlocks[ 0 ].clientId ).not.toBe(
				block.innerBlocks[ 0 ].clientId
			);
			expect( clonedBlock.innerBlocks[ 0 ].attributes ).not.toBe(
				block.innerBlocks[ 0 ].attributes
			);
			expect( clonedBlock.innerBlocks[ 0 ].attributes ).toEqual(
				block.innerBlocks[ 0 ].attributes
			);
			expect( clonedBlock.innerBlocks[ 1 ].clientId ).not.toBe(
				block.innerBlocks[ 1 ].clientId
			);
			expect( clonedBlock.innerBlocks[ 1 ].attributes ).not.toBe(
				block.innerBlocks[ 1 ].attributes
			);
			expect( clonedBlock.innerBlocks[ 1 ].attributes ).toEqual(
				block.innerBlocks[ 1 ].attributes
			);
		} );
	} );

	describe( 'cloneSanitizedBlock', () => {
		beforeEach( () => {
			registerBlockType( 'core/test-block', {
				...defaultBlockSettings,
				attributes: {
					align: {
						type: 'string',
					},
				},
			} );
		} );

		it( 'sanitizes attributes not defined in the block type', () => {
			const block = createBlock( 'core/test-block', {
				notDefined: 'not-defined',
			} );

			const clonedBlock = cloneSanitizedBlock( block, {
				notDefined2: 'not-defined-2',
			} );

			expect( clonedBlock.attributes ).toEqual( {} );
		} );

		it( 'keeps the experimental function as a deprecated alias', () => {
			const block = createBlock( 'core/test-block', {
				notDefined: 'not-defined',
			} );

			const clonedBlock = __experimentalCloneSanitizedBlock( block, {
				notDefined2: 'not-defined-2',
			} );

			expect( clonedBlock.attributes ).toEqual( {} );
			expect( console ).toHaveWarnedWith(
				'__experimentalCloneSanitizedBlock is deprecated since version 7.1. Please use cloneSanitizedBlock instead.'
			);
		} );
	} );

	describe( 'getPossibleBlockTransformations()', () => {
		it( 'should show as available a simple "from" transformation"', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ].name ).toBe(
				'core/updated-text-block'
			);
		} );

		it( 'should show as available a simple "to" transformation"', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/updated-text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ].name ).toBe( 'core/text-block' );
		} );

		it( 'should preserve variation metadata for possible transformations', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							variationName: 'grid',
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/updated-text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ] ).toMatchObject( {
				name: 'core/text-block',
				variationName: 'grid',
			} );
		} );

		it( 'should not show a transformation if multiple blocks are passed and the transformation is not multi block (for a "from" transform)', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block1 = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const block2 = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block1,
				block2,
			] );

			expect( availableBlocks ).toEqual( [] );
		} );

		it( 'should not show a transformation if multiple blocks are passed and the transformation is not multi block (for a "to" transform)', () => {
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);

			const block1 = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const block2 = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block1,
				block2,
			] );

			expect( availableBlocks ).toEqual( [] );
		} );

		it( 'should show a transformation as available if multiple blocks are passed and the transformation accepts multiple blocks (for a "from" transform)', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMultiBlock: true,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block1 = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const block2 = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block1,
				block2,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ].name ).toBe(
				'core/updated-text-block'
			);
		} );

		it( 'should show a transformation as available if multiple blocks are passed and the transformation accepts multiple blocks (for a "to" transform)', () => {
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							transform: transformNoop,
							isMultiBlock: true,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);

			const block1 = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const block2 = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block1,
				block2,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ].name ).toBe(
				'core/updated-text-block'
			);
		} );

		it( 'should show multiple possible transformations', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMultiBlock: true,
						},
						{
							type: 'block',
							blocks: [ 'core/another-text-block' ],
							transform: transformNoop,
							isMultiBlock: true,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );
			registerBlockType(
				'core/another-text-block',
				defaultBlockSettings
			);

			const block = createBlock( 'core/updated-text-block', {
				value: 'chicken',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 2 );
			expect( availableBlocks[ 0 ].name ).toBe( 'core/text-block' );
			expect( availableBlocks[ 1 ].name ).toBe(
				'core/another-text-block'
			);
		} );

		it( 'should show multiple possible transformations when multiple blocks have a matching `from` transform', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMultiBlock: false,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/another-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMultiBlock: true,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'another text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 2 );
			expect( availableBlocks[ 0 ].name ).toBe(
				'core/updated-text-block'
			);
			expect( availableBlocks[ 1 ].name ).toBe(
				'core/another-text-block'
			);
		} );

		it( 'should show multiple possible transformations for a single `to` transform object with multiple block names', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [
								'core/text-block',
								'core/another-text-block',
							],
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );
			registerBlockType(
				'core/another-text-block',
				defaultBlockSettings
			);

			const block = createBlock( 'core/updated-text-block', {
				value: 'chicken',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 2 );
			expect( availableBlocks[ 0 ].name ).toBe( 'core/text-block' );
			expect( availableBlocks[ 1 ].name ).toBe(
				'core/another-text-block'
			);
		} );

		it( 'returns a single transformation for a "from" transform that has a `isMatch` function returning `true`', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMatch: () => true,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ].name ).toBe(
				'core/updated-text-block'
			);
		} );

		it( 'returns no transformations for a "from" transform with a `isMatch` function returning `false`', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMatch: () => false,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'chicken',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toEqual( [] );
		} );

		it( 'returns a single transformation for a "to" transform that has a `isMatch` function returning `true`', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMatch: () => true,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/updated-text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toHaveLength( 1 );
			expect( availableBlocks[ 0 ].name ).toBe( 'core/text-block' );
		} );

		it( 'returns no transformations for a "to" transform with a `isMatch` function returning `false`', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMatch: () => false,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/updated-text-block', {
				value: 'ribs',
			} );

			const availableBlocks = getPossibleBlockTransformations( [
				block,
			] );

			expect( availableBlocks ).toEqual( [] );
		} );

		it( 'for a non multiblock transform, the isMatch function receives the source block’s attributes object and the block object as its arguments', () => {
			const isMatch = vi.fn();

			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMatch,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/updated-text-block', {
				value: 'ribs',
			} );

			getPossibleBlockTransformations( [ block ] );

			expect( isMatch ).toHaveBeenCalledWith( { value: 'ribs' }, block );
		} );

		it( 'for a multiblock transform, the isMatch function receives an array containing every source block’s attributes and an array of source blocks as its arguments', () => {
			const isMatch = vi.fn();

			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: transformNoop,
							isMultiBlock: true,
							isMatch,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const meatBlock = createBlock( 'core/updated-text-block', {
				value: 'ribs',
			} );

			const cheeseBlock = createBlock( 'core/updated-text-block', {
				value: 'halloumi',
			} );

			getPossibleBlockTransformations( [ meatBlock, cheeseBlock ] );

			expect( isMatch ).toHaveBeenCalledWith(
				[ { value: 'ribs' }, { value: 'halloumi' } ],
				[ meatBlock, cheeseBlock ]
			);
		} );

		describe( 'wildcard block transforms', () => {
			beforeEach( () => {
				registerBlockType( 'core/group', {
					apiVersion: 3,
					attributes: {
						value: {
							type: 'string',
						},
					},
					transforms: {
						from: [
							{
								type: 'block',
								blocks: [ '*' ],
								transform: transformNoop,
							},
						],
					},
					save: noop,
					category: 'text',
					title: 'A block that groups other blocks.',
				} );
			} );

			it( 'should show wildcard "from" transformation as available for multiple blocks of the same type', () => {
				registerBlockType( 'core/text-block', defaultBlockSettings );
				registerBlockType( 'core/image-block', defaultBlockSettings );

				const textBlocks = [ ...Array( 4 ).keys() ].map( ( index ) => {
					return createBlock( 'core/text-block', {
						value: `textBlock${ index + 1 }`,
					} );
				} );

				const availableBlocks =
					getPossibleBlockTransformations( textBlocks );

				expect( availableBlocks ).toHaveLength( 1 );
				expect( availableBlocks[ 0 ].name ).toBe( 'core/group' );
			} );

			it( 'should show wildcard "from" transformation as available for multiple blocks of different types', () => {
				registerBlockType( 'core/text-block', defaultBlockSettings );
				registerBlockType( 'core/image-block', defaultBlockSettings );

				const textBlocks = [ ...Array( 2 ).keys() ].map( ( index ) => {
					return createBlock( 'core/text-block', {
						value: `textBlock${ index + 1 }`,
					} );
				} );

				const imageBlocks = [ ...Array( 2 ).keys() ].map( ( index ) => {
					return createBlock( 'core/image-block', {
						value: `imageBlock${ index + 1 }`,
					} );
				} );

				const availableBlocks = getPossibleBlockTransformations( [
					...textBlocks,
					...imageBlocks,
				] );

				expect( availableBlocks ).toHaveLength( 1 );
				expect( availableBlocks[ 0 ].name ).toBe( 'core/group' );
			} );

			it( 'should show wildcard "from" transformation as available for single blocks', () => {
				registerBlockType( 'core/text-block', defaultBlockSettings );

				const blocks = [ ...Array( 1 ).keys() ].map( ( index ) => {
					return createBlock( 'core/text-block', {
						value: `textBlock${ index + 1 }`,
					} );
				} );

				const availableBlocks =
					getPossibleBlockTransformations( blocks );

				expect( availableBlocks ).toHaveLength( 1 );
				expect( availableBlocks[ 0 ].name ).toBe( 'core/group' );
			} );
		} );
	} );

	describe( 'switchToBlockType()', () => {
		it( 'should switch the blockType of a block using the "transform form"', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/text-block' ],
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return createBlock( 'core/updated-text-block', {
									value: 'chicken ' + value,
								} );
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( transformedBlocks![ 0 ] ).toHaveProperty( 'clientId' );
			expect( transformedBlocks![ 0 ].name ).toBe(
				'core/updated-text-block'
			);
			expect( transformedBlocks![ 0 ].isValid ).toBe( true );
			expect( transformedBlocks![ 0 ].attributes ).toEqual( {
				value: 'chicken ribs',
			} );
		} );

		it( 'should switch the blockType of a block using the "transform to"', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return createBlock( 'core/updated-text-block', {
									value: 'chicken ' + value,
								} );
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'text-block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( transformedBlocks![ 0 ] ).toHaveProperty( 'clientId' );
			expect( transformedBlocks![ 0 ].name ).toBe(
				'core/updated-text-block'
			);
			expect( transformedBlocks![ 0 ].isValid ).toBe( true );
			expect( transformedBlocks![ 0 ].attributes ).toEqual( {
				value: 'chicken ribs',
			} );
		} );

		it( 'should switch the blockType of a block using a variation transform', () => {
			registerBlockType( 'core/group-block', {
				...defaultBlockSettings,
				attributes: {
					layout: {
						type: 'object',
					},
				},
			} );
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						{
							type: 'block',
							blocks: [ 'core/group-block' ],
							transform: () =>
								createBlock( 'core/group-block', {
									layout: { type: 'constrained' },
								} ),
						},
						{
							type: 'block',
							blocks: [ 'core/group-block' ],
							variationName: 'grid',
							transform: () =>
								createBlock( 'core/group-block', {
									layout: { type: 'grid' },
								} ),
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'text-block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/group-block',
				'grid'
			);
			const defaultTransformedBlocks = switchToBlockType(
				block,
				'core/group-block'
			);

			expect( transformedBlocks![ 0 ].attributes ).toEqual( {
				layout: { type: 'grid' },
			} );
			expect( defaultTransformedBlocks![ 0 ].attributes ).toEqual( {
				layout: { type: 'constrained' },
			} );
		} );

		it( 'should return null if no transformation is found', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should reject transformations that return null', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/text-block' ],
							// @ts-expect-error Deliberately returning null from transform.
							transform: () => null,
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should accept transformations that have an isMatch method that returns true', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					matches: {
						type: 'boolean',
						default: true,
					},
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							isMatch: ( { matches }: { matches?: boolean } ) =>
								matches === true,
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return createBlock( 'core/updated-text-block', {
									value: 'chicken ' + value,
								} );
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'text-block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
		} );

		it( 'should reject transformations that have an isMatch method that returns false', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					matches: {
						type: 'boolean',
						default: false,
					},
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							isMatch: ( { matches }: { matches?: boolean } ) =>
								matches === true,
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return createBlock( 'core/updated-text-block', {
									value: 'chicken ' + value,
								} );
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'text-block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should reject transformations that return an empty array', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ 'core/text-block' ],
							transform: () => [],
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should reject single transformations that do not include block types', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/text-block' ],
							// @ts-expect-error Deliberately returning object without Block properties.
							transform: ( { value }: { value: string } ) => {
								return {
									attributes: {
										value: 'chicken ' + value,
									},
								};
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should reject array transformations that do not include block types', () => {
			registerBlockType( 'core/updated-text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/text-block' ],
							// @ts-expect-error Deliberately returning non-block object in array.
							transform: ( { value }: { value: string } ) => {
								return [
									createBlock( 'core/updated-text-block', {
										value: 'chicken ' + value,
									} ),
									{
										attributes: {
											value: 'smoked ' + value,
										},
									},
								];
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'updated text block',
			} );
			registerBlockType( 'core/text-block', defaultBlockSettings );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should reject single transformations with unexpected block types', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return createBlock( 'core/text-block', {
									value: 'chicken ' + value,
								} );
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'text block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toBeNull();
		} );

		it( 'should reject array transformations with unexpected block types', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return [
									createBlock( 'core/text-block', {
										value: 'chicken ' + value,
									} ),
									createBlock( 'core/text-block', {
										value: 'smoked ' + value,
									} ),
								];
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'text block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			expect( transformedBlocks ).toEqual( null );
		} );

		it( 'should accept valid array transformations', () => {
			registerBlockType(
				'core/updated-text-block',
				defaultBlockSettings
			);
			registerBlockType( 'core/text-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					to: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/updated-text-block' ],
							// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
							transform: ( { value }: { value: string } ) => {
								return [
									createBlock( 'core/text-block', {
										value: 'chicken ' + value,
									} ),
									createBlock( 'core/updated-text-block', {
										value: 'smoked ' + value,
									} ),
								];
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'text block',
			} );

			const block = createBlock( 'core/text-block', {
				value: 'ribs',
			} );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-text-block'
			);

			// Make sure the block client IDs are set as expected: the first
			// transformed block whose type matches the "destination" type gets
			// to keep the existing block's client ID.
			expect( transformedBlocks ).toHaveLength( 2 );
			expect( transformedBlocks![ 0 ] ).toHaveProperty( 'clientId' );
			expect( transformedBlocks![ 0 ].name ).toBe( 'core/text-block' );
			expect( transformedBlocks![ 0 ].isValid ).toBe( true );
			expect( transformedBlocks![ 0 ].attributes ).toEqual( {
				value: 'chicken ribs',
			} );
			expect( transformedBlocks![ 1 ] ).toHaveProperty( 'clientId' );
			expect( transformedBlocks![ 1 ].name ).toBe(
				'core/updated-text-block'
			);
			expect( transformedBlocks![ 1 ].isValid ).toBe( true );
			expect( transformedBlocks![ 1 ].attributes ).toEqual( {
				value: 'smoked ribs',
			} );
		} );

		it( 'should pass through inner blocks to transform', () => {
			registerBlockType( 'core/updated-columns-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/columns-block' ],
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							transform(
								attributes: Record< string, unknown >,
								innerBlocks: Block[]
							) {
								return createBlock(
									'core/updated-columns-block',
									attributes,
									innerBlocks.map( ( innerBlock ) => {
										return cloneBlock( innerBlock, {
											value: 'after',
										} );
									} )
								);
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'updated columns block',
			} );
			registerBlockType( 'core/columns-block', defaultBlockSettings );
			registerBlockType( 'core/column-block', defaultBlockSettings );

			const block = createBlock( 'core/columns-block', {}, [
				createBlock( 'core/column-block', { value: 'before' } ),
			] );

			const transformedBlocks = switchToBlockType(
				block,
				'core/updated-columns-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( transformedBlocks![ 0 ].innerBlocks ).toHaveLength( 1 );
			expect(
				(
					transformedBlocks![ 0 ].innerBlocks[ 0 ].attributes as {
						value?: string;
					}
				 ).value
			).toBe( 'after' );
		} );

		it( 'should pass through inner blocks to transform (multi)', () => {
			registerBlockType( 'core/updated-columns-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/columns-block' ],
							isMultiBlock: true,
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							transform(
								blocksAttributes: Array<
									Record< string, unknown >
								>,
								blocksInnerBlocks: Block[][]
							) {
								return blocksAttributes.map(
									( attributes, i ) => {
										return createBlock(
											'core/updated-columns-block',
											attributes,
											blocksInnerBlocks[ i ].map(
												( innerBlock ) => {
													return cloneBlock(
														innerBlock,
														{
															value: 'after' + i,
														}
													);
												}
											)
										);
									}
								);
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'updated columns block',
			} );
			registerBlockType( 'core/columns-block', defaultBlockSettings );
			registerBlockType( 'core/column-block', defaultBlockSettings );

			const blocks = [
				createBlock( 'core/columns-block', {}, [
					createBlock( 'core/column-block', { value: 'before' } ),
				] ),
				createBlock( 'core/columns-block', {}, [
					createBlock( 'core/column-block', { value: 'before' } ),
				] ),
			];

			const transformedBlocks = switchToBlockType(
				blocks,
				'core/updated-columns-block'
			);

			expect( transformedBlocks ).toHaveLength( 2 );
			expect( transformedBlocks![ 0 ].innerBlocks ).toHaveLength( 1 );
			expect(
				(
					transformedBlocks![ 0 ].innerBlocks[ 0 ].attributes as {
						value?: string;
					}
				 ).value
			).toBe( 'after0' );
			expect( transformedBlocks![ 1 ].innerBlocks ).toHaveLength( 1 );
			expect(
				(
					transformedBlocks![ 1 ].innerBlocks[ 0 ].attributes as {
						value?: string;
					}
				 ).value
			).toBe( 'after1' );
		} );

		it( 'should pass entire block object(s) to the "__experimentalConvert" method if defined', () => {
			registerBlockType( 'core/test-group-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ '*' ],
							isMultiBlock: true,
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							__experimentalConvert( blocks: Block[] ) {
								const groupInnerBlocks = blocks.map(
									( { name, attributes, innerBlocks } ) => {
										return createBlock(
											name,
											attributes,
											innerBlocks
										);
									}
								);

								return createBlock(
									'core/test-group-block',
									{},
									groupInnerBlocks
								);
							},
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'Test Group Block',
			} );

			registerBlockType( 'core/text-block', defaultBlockSettings );

			const numOfBlocksToGroup = 4;
			const blocks = [ ...Array( numOfBlocksToGroup ).keys() ].map(
				( index ) => {
					return createBlock( 'core/text-block', {
						value: `textBlock${ index + 1 }`,
					} );
				}
			);

			const transformedBlocks = switchToBlockType(
				blocks,
				'core/test-group-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( transformedBlocks![ 0 ].name ).toBe(
				'core/test-group-block'
			);
			expect( transformedBlocks![ 0 ].innerBlocks ).toHaveLength(
				numOfBlocksToGroup
			);
		} );

		it( 'should call "__experimentalConvert" with mixed block types and wildcard', () => {
			const convertSpy = vi.fn( ( blocks: Block[] ) => {
				const groupInnerBlocks = blocks.map(
					( { name, attributes, innerBlocks } ) => {
						return createBlock( name, attributes, innerBlocks );
					}
				);

				return createBlock(
					'core/test-group-block',
					{},
					groupInnerBlocks
				);
			} );
			const transformSpy = vi.fn();

			registerBlockType( 'core/test-group-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ '*' ],
							isMultiBlock: true,
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							__experimentalConvert: convertSpy,
							transform: transformSpy,
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'Test Group Block',
			} );

			registerBlockType( 'core/text-block', defaultBlockSettings );
			registerBlockType( 'core/image-block', defaultBlockSettings );

			const numOfBlocksToGroup = 4;
			const blocks = [ ...Array( numOfBlocksToGroup ).keys() ].map(
				( index ) => {
					return createBlock(
						index % 2 ? 'core/text-block' : 'core/image-block',
						{
							value: `block-value-${ index + 1 }`,
						}
					);
				}
			);

			const transformedBlocks = switchToBlockType(
				blocks,
				'core/test-group-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( convertSpy.mock.calls ).toHaveLength( 1 );
			expect( transformSpy.mock.calls ).toHaveLength( 0 );
		} );

		it( 'should call "__experimentalConvert" with same block types', () => {
			const convertSpy = vi.fn( ( blocks: Block[] ) => {
				const groupInnerBlocks = blocks.map(
					( { name, attributes, innerBlocks } ) => {
						return createBlock( name, attributes, innerBlocks );
					}
				);

				return createBlock(
					'core/test-group-block',
					{},
					groupInnerBlocks
				);
			} );
			const transformSpy = vi.fn();

			registerBlockType( 'core/test-group-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/text-block' ],
							isMultiBlock: true,
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							__experimentalConvert: convertSpy,
							transform: transformSpy,
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'Test Group Block',
			} );

			registerBlockType( 'core/text-block', defaultBlockSettings );
			registerBlockType( 'core/image-block', defaultBlockSettings );

			const numOfBlocksToGroup = 4;
			const blocks = [ ...Array( numOfBlocksToGroup ).keys() ].map(
				( index ) => {
					return createBlock( 'core/text-block', {
						value: `block-value-${ index + 1 }`,
					} );
				}
			);

			const transformedBlocks = switchToBlockType(
				blocks,
				'core/test-group-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( convertSpy.mock.calls ).toHaveLength( 1 );
			expect( transformSpy.mock.calls ).toHaveLength( 0 );
		} );

		it( 'should not call "__experimentalConvert" with non-matching block types', () => {
			const convertSpy = vi.fn( ( blocks: Block[] ) => {
				const groupInnerBlocks = blocks.map(
					( { name, attributes, innerBlocks } ) => {
						return createBlock( name, attributes, innerBlocks );
					}
				);

				return createBlock(
					'core/test-group-block',
					{},
					groupInnerBlocks
				);
			} );
			const transformSpy = vi.fn();

			registerBlockType( 'core/test-group-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ 'core/image-block' ],
							isMultiBlock: true,
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							__experimentalConvert: convertSpy,
							transform: transformSpy,
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'Test Group Block',
			} );

			registerBlockType( 'core/text-block', defaultBlockSettings );
			registerBlockType( 'core/image-block', defaultBlockSettings );

			const numOfBlocksToGroup = 4;
			const blocks = [ ...Array( numOfBlocksToGroup ).keys() ].map(
				( index ) => {
					return createBlock( 'core/text-block', {
						value: `block-value-${ index + 1 }`,
					} );
				}
			);

			const transformedBlocks = switchToBlockType(
				blocks,
				'core/test-group-block'
			);

			expect( transformedBlocks ).toEqual( null );
			expect( convertSpy.mock.calls ).toHaveLength( 0 );
			expect( transformSpy.mock.calls ).toHaveLength( 0 );
		} );

		it( 'should prefer "__experimentalConvert" method over "transform" method when running a transformation', () => {
			const convertSpy = vi.fn( ( blocks: Block[] ) => {
				const groupInnerBlocks = blocks.map(
					( { name, attributes, innerBlocks } ) => {
						return createBlock( name, attributes, innerBlocks );
					}
				);

				return createBlock(
					'core/test-group-block',
					{},
					groupInnerBlocks
				);
			} );
			const transformSpy = vi.fn();

			registerBlockType( 'core/test-group-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						partial< BlockTransform >( {
							type: 'block',
							blocks: [ '*' ],
							isMultiBlock: true,
							// @ts-expect-error BlockBlockTransform does not narrow on isMultiBlock.
							__experimentalConvert: convertSpy,
							transform: transformSpy,
						} ),
					],
				},
				save: noop,
				category: 'text',
				title: 'Test Group Block',
			} );

			registerBlockType( 'core/text-block', defaultBlockSettings );

			const numOfBlocksToGroup = 4;
			const blocks = [ ...Array( numOfBlocksToGroup ).keys() ].map(
				( index ) => {
					return createBlock( 'core/text-block', {
						value: `textBlock${ index + 1 }`,
					} );
				}
			);

			const transformedBlocks = switchToBlockType(
				blocks,
				'core/test-group-block'
			);

			expect( transformedBlocks ).toHaveLength( 1 );
			expect( convertSpy.mock.calls ).toHaveLength( 1 );
			expect( transformSpy.mock.calls ).toHaveLength( 0 );
		} );

		describe( 'blocks.switchToBlockType.transformedBlock filter', () => {
			const FILTER_NAMESPACE = 'test/factory/keep-class-name';

			beforeEach( () => {
				registerBlockType( 'core/updated-text-block', {
					...defaultBlockSettings,
					attributes: {
						value: { type: 'string' },
						className: { type: 'string' },
					},
				} );
				registerBlockType( 'core/text-block', {
					...defaultBlockSettings,
					attributes: {
						value: { type: 'string' },
						className: { type: 'string' },
					},
					transforms: {
						to: [
							partial< BlockTransform >( {
								type: 'block',
								blocks: [ 'core/updated-text-block' ],
								// @ts-expect-error The fixture types attributes narrower than Record< string, unknown >.
								transform: ( { value }: { value: string } ) =>
									createBlock( 'core/updated-text-block', {
										value,
									} ),
							} ),
						],
					},
				} );

				// Reads the source blocks the way the core block supports
				// callbacks do: as an array, by the index of the result.
				addFilter(
					'blocks.switchToBlockType.transformedBlock',
					FILTER_NAMESPACE,
					( ( result: Block, source: Block[], index: number ) => {
						const className =
							source[ index ]?.attributes?.className;
						return className
							? {
									...result,
									attributes: {
										...result.attributes,
										className,
									},
								}
							: result;
					} ) as ( ...args: unknown[] ) => unknown
				);
			} );

			afterEach( () => {
				removeFilter(
					'blocks.switchToBlockType.transformedBlock',
					FILTER_NAMESPACE
				);
			} );

			it( 'should pass the original blocks as an array when given one block object', () => {
				const filterSpy = vi.fn( ( ...args: unknown[] ) => args[ 0 ] );
				addFilter(
					'blocks.switchToBlockType.transformedBlock',
					'test/factory/spy',
					filterSpy
				);

				const block = createBlock( 'core/text-block', {
					value: 'ribs',
				} );
				switchToBlockType( block, 'core/updated-text-block' );

				removeFilter(
					'blocks.switchToBlockType.transformedBlock',
					'test/factory/spy'
				);

				expect( filterSpy ).toHaveBeenCalledTimes( 1 );
				expect( filterSpy.mock.calls[ 0 ][ 1 ] ).toEqual( [ block ] );
			} );

			it( 'should give the same result for one block object and a one-item array', () => {
				const make = () =>
					createBlock( 'core/text-block', {
						value: 'ribs',
						className: 'extra',
					} );

				const fromObject = switchToBlockType(
					make(),
					'core/updated-text-block'
				);
				const fromArray = switchToBlockType(
					[ make() ],
					'core/updated-text-block'
				);

				expect( fromArray![ 0 ].attributes ).toEqual( {
					value: 'ribs',
					className: 'extra',
				} );
				expect( fromObject![ 0 ].attributes ).toEqual(
					fromArray![ 0 ].attributes
				);
			} );
		} );
	} );

	describe( 'getBlockTransforms', () => {
		beforeEach( () => {
			registerBlockType( 'core/text-block', defaultBlockSettings );
			registerBlockType(
				'core/transform-from-text-block-1',
				partial< Parameters< typeof registerBlockType >[ 1 ] >( {
					apiVersion: 3,
					transforms: {
						from: [
							{
								blocks: [ 'core/text-block' ],
							},
						],
					},
					save: noop,
					category: 'text',
					title: 'updated text block',
				} )
			);
			registerBlockType(
				'core/transform-from-text-block-2',
				partial< Parameters< typeof registerBlockType >[ 1 ] >( {
					apiVersion: 3,
					transforms: {
						from: [
							{
								blocks: [ 'core/text-block' ],
							},
						],
					},
					save: noop,
					category: 'text',
					title: 'updated text block',
				} )
			);
		} );

		it( 'should return all block types of direction', () => {
			const transforms = getBlockTransforms( 'from' );

			expect( transforms ).toEqual( [
				{
					blocks: [ 'core/text-block' ],
					blockName: 'core/transform-from-text-block-1',
				},
				{
					blocks: [ 'core/text-block' ],
					blockName: 'core/transform-from-text-block-2',
				},
			] );
		} );

		it( 'should return empty array if no block type by name', () => {
			const transforms = getBlockTransforms( 'from', 'core/not-exists' );

			expect( transforms ).toEqual( [] );
		} );

		it( 'should return empty array if no defined transforms', () => {
			const transforms = getBlockTransforms(
				'to',
				'core/transform-from-text-block-1'
			);

			expect( transforms ).toEqual( [] );
		} );

		it( 'should return single block type transforms of direction', () => {
			const transforms = getBlockTransforms(
				'from',
				'core/transform-from-text-block-1'
			);

			expect( transforms ).toEqual( [
				{
					blocks: [ 'core/text-block' ],
					blockName: 'core/transform-from-text-block-1',
				},
			] );
		} );

		it( 'should return single block type transforms when passed as an object', () => {
			const transforms = getBlockTransforms(
				'from',
				getBlockType( 'core/transform-from-text-block-1' )
			);

			expect( transforms ).toEqual( [
				{
					blocks: [ 'core/text-block' ],
					blockName: 'core/transform-from-text-block-1',
				},
			] );
		} );
	} );

	describe( 'findTransform', () => {
		const transforms = partial<
			Array< BlockTransform & { blockName: string } >
		>( [
			{
				blocks: [ 'core/text-block' ],
				priority: 20,
				blockName: 'core/transform-from-text-block-1',
			},
			{
				blocks: [ 'core/text-block' ],
				blockName: 'core/transform-from-text-block-3',
				priority: 5,
			},
			{
				blocks: [ 'core/text-block' ],
				blockName: 'core/transform-from-text-block-2',
			},
		] );

		it( 'should return highest priority (lowest numeric value) transform', () => {
			const transform = findTransform( transforms, () => true );

			expect( transform ).toEqual( {
				blocks: [ 'core/text-block' ],
				blockName: 'core/transform-from-text-block-3',
				priority: 5,
			} );
		} );

		it( 'should return null if no matching transform', () => {
			const transform = findTransform( transforms, () => false );

			expect( transform ).toBe( null );
		} );
	} );

	describe( 'isWildcardBlockTransform', () => {
		it( 'should return true for transforms with type of block and "*" alias as blocks', () => {
			const validWildcardBlockTransform = {
				type: 'block',
				blocks: [
					'core/some-other-block-first', // Unlikely to happen but...
					'*',
				],
				blockName: 'core/test-block',
			};

			expect(
				isWildcardBlockTransform(
					validWildcardBlockTransform as BlockTransform
				)
			).toBe( true );
		} );

		it( 'should return false for transforms with a type which is not "block"', () => {
			const invalidWildcardBlockTransform = {
				type: 'file',
				blocks: [ '*' ],
				blockName: 'core/test-block',
			};

			expect(
				isWildcardBlockTransform(
					invalidWildcardBlockTransform as BlockTransform
				)
			).toBe( false );
		} );

		it( 'should return false for transforms which do not include "*" alias in "block" array', () => {
			const invalidWildcardBlockTransform = {
				type: 'block',
				blocks: [ 'core/some-block', 'core/another-block' ],
				blockName: 'core/test-block',
			};

			expect(
				isWildcardBlockTransform(
					invalidWildcardBlockTransform as BlockTransform
				)
			).toBe( false );
		} );

		it( 'should return false for transforms which do not provide an array as the "blocks" option', () => {
			const invalidWildcardBlockTransform = {
				type: 'block',
				blocks: noop,
				blockName: 'core/test-block',
			};

			expect(
				isWildcardBlockTransform(
					invalidWildcardBlockTransform as BlockTransform
				)
			).toBe( false );
		} );
	} );

	describe( 'isContainerGroupBlock', () => {
		beforeEach( () => {
			registerBlockType( 'core/registered-grouping-block', {
				apiVersion: 3,
				attributes: {
					value: {
						type: 'string',
					},
				},
				transforms: {
					from: [
						{
							type: 'block',
							blocks: [ '*' ],
							transform: transformNoop,
						},
					],
				},
				save: noop,
				category: 'text',
				title: 'A Block with InnerBlocks that supports grouping',
			} );
		} );

		it( 'should return true when passed block name that matches the registered "Grouping" Block', () => {
			setGroupingBlockName( 'registered-grouping-block' );
			expect( isContainerGroupBlock( 'registered-grouping-block' ) ).toBe(
				true
			);
		} );

		it( 'should return false when passed block name does not match the registered "Grouping" Block', () => {
			setGroupingBlockName( 'registered-grouping-block' );
			expect( isContainerGroupBlock( 'core/group' ) ).toBe( false );
		} );
	} );

	describe( 'getBlockFromExample', () => {
		it( 'should replace unregistered block with core/missing block', () => {
			registerBlockType( 'core/missing', {
				apiVersion: 3,
				title: 'Unsupported',
				category: 'text',
				attributes: {},
				save: () => null,
			} );
			registerBlockType( 'core/paragraph', {
				apiVersion: 3,
				title: 'Paragraph',
				category: 'text',
				attributes: {},
				save: () => null,
			} );
			registerBlockType( 'core/group', {
				apiVersion: 3,
				title: 'A block that groups other blocks.',
				category: 'text',
				attributes: {},
				save: () => null,
			} );
			const example = {
				innerBlocks: [
					{ name: 'core/paragraph' },
					{ name: 'core/image' },
				],
			};
			expect(
				getBlockFromExample( 'core/group', example )
			).toMatchObject( {
				name: 'core/group',
				innerBlocks: [
					{ name: 'core/paragraph' },
					{ name: 'core/missing' },
				],
			} );
		} );
	} );
} );
