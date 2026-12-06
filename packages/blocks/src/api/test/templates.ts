import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../store';
import { createBlock } from '../factory';
import {
	getBlockTypes,
	unregisterBlockType,
	registerBlockType,
} from '../registration';
import type { Block } from '../../types';
import {
	doBlocksMatchTemplate,
	synchronizeBlocksWithTemplate,
	type TemplateItem,
} from '../templates';

const noop = () => null;

describe( 'templates', () => {
	afterEach( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
	} );

	beforeEach( () => {
		registerBlockType( 'core/test-block', {
			apiVersion: 3,
			attributes: {},
			save: noop,
			category: 'text',
			title: 'test block',
		} );

		registerBlockType( 'core/test-block-2', {
			apiVersion: 3,
			attributes: {},
			save: noop,
			category: 'text',
			title: 'test block',
		} );

		registerBlockType( 'core/missing', {
			apiVersion: 3,
			attributes: {},
			save: noop,
			category: 'text',
			title: 'missing block',
		} );
	} );

	describe( 'doBlocksMatchTemplate', () => {
		it( 'return true if for empty templates and blocks', () => {
			expect( doBlocksMatchTemplate() ).toBe( true );
		} );

		it( 'return true if the template matches the blocks', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2' ],
				[ 'core/test-block-2' ],
			];
			const blockList = [
				createBlock( 'core/test-block' ),
				createBlock( 'core/test-block-2' ),
				createBlock( 'core/test-block-2' ),
			];
			expect( doBlocksMatchTemplate( blockList, template ) ).toBe( true );
		} );

		it( 'return true if the template matches the blocks with nested blocks', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2', {}, [ [ 'core/test-block' ] ] ],
				[ 'core/test-block-2' ],
			];
			const blockList = [
				createBlock( 'core/test-block' ),
				createBlock( 'core/test-block-2', {}, [
					createBlock( 'core/test-block' ),
				] ),
				createBlock( 'core/test-block-2' ),
			];
			expect( doBlocksMatchTemplate( blockList, template ) ).toBe( true );
		} );

		it( "return false if the template length doesn't match the blocks length", () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2' ],
			];
			const blockList = [
				createBlock( 'core/test-block' ),
				createBlock( 'core/test-block-2' ),
				createBlock( 'core/test-block-2' ),
			];
			expect( doBlocksMatchTemplate( blockList, template ) ).toBe(
				false
			);
		} );

		it( "return false if the nested template doesn't match the blocks", () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2', {}, [ [ 'core/test-block' ] ] ],
				[ 'core/test-block-2' ],
			];
			const blockList = [
				createBlock( 'core/test-block' ),
				createBlock( 'core/test-block-2', {}, [
					createBlock( 'core/test-block-2' ),
				] ),
				createBlock( 'core/test-block-2' ),
			];
			expect( doBlocksMatchTemplate( blockList, template ) ).toBe(
				false
			);
		} );
	} );

	describe( 'synchronizeBlocksWithTemplate', () => {
		it( 'should create blocks for each template entry', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2' ],
				[ 'core/test-block-2' ],
			];
			const blockList: Block[] = [];
			expect(
				synchronizeBlocksWithTemplate( blockList, template )
			).toMatchObject( [
				{ name: 'core/test-block' },
				{ name: 'core/test-block-2' },
				{ name: 'core/test-block-2' },
			] );
		} );

		it( 'should create nested blocks', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block', {}, [ [ 'core/test-block-2' ] ] ],
			];
			const blockList: Block[] = [];
			expect(
				synchronizeBlocksWithTemplate( blockList, template )
			).toMatchObject( [
				{
					name: 'core/test-block',
					innerBlocks: [ { name: 'core/test-block-2' } ],
				},
			] );
		} );

		it( 'should append blocks if more blocks in the template', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2' ],
				[ 'core/test-block-2' ],
			];

			const block1 = createBlock( 'core/test-block' );
			const block2 = createBlock( 'core/test-block-2' );
			const blockList = [ block1, block2 ];
			expect(
				synchronizeBlocksWithTemplate( blockList, template )
			).toMatchObject( [
				block1,
				block2,
				{ name: 'core/test-block-2' },
			] );
		} );

		it( 'should replace blocks if not matching blocks are found', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2' ],
				[ 'core/test-block-2' ],
			];

			const block1 = createBlock( 'core/test-block' );
			const block2 = createBlock( 'core/test-block' );
			const blockList = [ block1, block2 ];
			expect(
				synchronizeBlocksWithTemplate( blockList, template )
			).toMatchObject( [
				block1,
				{ name: 'core/test-block-2' },
				{ name: 'core/test-block-2' },
			] );
		} );

		it( 'should return original blocks if no template provided', () => {
			let template;
			const block1 = createBlock( 'core/test-block' );
			const block2 = createBlock( 'core/test-block' );
			const blockList = [ block1, block2 ];
			expect( synchronizeBlocksWithTemplate( blockList, template ) ).toBe(
				blockList
			);
		} );

		it( 'should remove blocks if extra blocks are found', () => {
			const template: TemplateItem[] = [ [ 'core/test-block' ] ];

			const block1 = createBlock( 'core/test-block' );
			const block2 = createBlock( 'core/test-block' );
			const blockList = [ block1, block2 ];
			expect(
				synchronizeBlocksWithTemplate( blockList, template )
			).toEqual( [ block1 ] );
		} );

		it( 'should replace unregistered blocks from template with core/missing block', () => {
			const template: TemplateItem[] = [
				[ 'core/test-block' ],
				[ 'core/test-block-2' ],
				[ 'core/test-faker' ],
			];

			expect(
				synchronizeBlocksWithTemplate( [], template )[ 2 ].name
			).toEqual( 'core/missing' );
		} );

		it( 'should migrate the legacy Cover minimum height', () => {
			registerBlockType( 'core/cover', {
				apiVersion: 3,
				attributes: {
					style: {
						type: 'object',
					},
				},
				save: noop,
				category: 'media',
				title: 'cover block',
			} );

			const [ block ] = synchronizeBlocksWithTemplate( [], [
				[ 'core/cover', { minHeight: 100, minHeightUnit: 'vh' } ],
			] as TemplateItem[] );

			expect( block.attributes ).toEqual( {
				style: { dimensions: { minHeight: '100vh' } },
			} );
		} );

		it( 'should migrate the legacy text alignment', () => {
			registerBlockType( 'core/paragraph', {
				apiVersion: 3,
				attributes: {
					content: { type: 'string' },
					style: { type: 'object' },
				},
				save: noop,
				category: 'text',
				title: 'paragraph block',
			} );

			const [ block ] = synchronizeBlocksWithTemplate( [], [
				[ 'core/paragraph', { content: 'Hello', textAlign: 'center' } ],
			] as TemplateItem[] );

			expect( block!.attributes ).toEqual( {
				content: 'Hello',
				style: { typography: { textAlign: 'center' } },
			} );
		} );

		it( 'should migrate the legacy Button width and border radius', () => {
			registerBlockType( 'core/button', {
				apiVersion: 3,
				attributes: {
					text: { type: 'string' },
					style: { type: 'object' },
				},
				save: noop,
				category: 'design',
				title: 'button block',
			} );

			const [ block ] = synchronizeBlocksWithTemplate( [], [
				[
					'core/button',
					{ text: 'Click', width: 50, borderRadius: 10 },
				],
			] as TemplateItem[] );

			expect( block!.attributes ).toEqual( {
				text: 'Click',
				style: {
					dimensions: { width: '50%' },
					border: { radius: '10px' },
				},
			} );
		} );

		it( 'should migrate the legacy Buttons flex layout', () => {
			registerBlockType( 'core/buttons', {
				apiVersion: 3,
				attributes: {
					layout: { type: 'object' },
				},
				save: noop,
				category: 'design',
				title: 'buttons block',
			} );

			const [ block ] = synchronizeBlocksWithTemplate( [], [
				[ 'core/buttons', { contentJustification: 'center' } ],
			] as TemplateItem[] );

			expect( block!.attributes ).toEqual( {
				layout: { type: 'flex', justifyContent: 'center' },
			} );
		} );

		it( 'should migrate the legacy Latest Posts layout', () => {
			registerBlockType( 'core/latest-posts', {
				apiVersion: 3,
				attributes: {
					layout: { type: 'object' },
				},
				save: noop,
				category: 'widgets',
				title: 'latest posts block',
			} );

			const [ block ] = synchronizeBlocksWithTemplate( [], [
				[ 'core/latest-posts', { postLayout: 'grid', columns: 3 } ],
			] as TemplateItem[] );

			expect( block!.attributes ).toEqual( {
				layout: { type: 'grid', columnCount: 3 },
			} );
		} );
	} );
} );
