import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	__unstableGetInnerBlocksProps as getInnerBlocksProps,
	createBlock,
	registerBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import { createElement } from '@wordpress/element';
import {
	applyInnerBlocksOverrides,
	createOverrideBlocks,
	getInnerBlocksOverrides,
	getOverridesFromOverrideBlocks,
	hasOverrideBlocks,
	getSerializedOverrideAreas,
	isInnerBlocksOverrideArea,
	updateInnerBlocksOverrides,
} from '../inner-blocks-overrides';

const overridesMetadata = {
	name: 'Main',
	bindings: { __default: { source: 'core/pattern-overrides' } },
};

function createPatternBlocks( text = 'Pattern content' ) {
	return [
		createBlock( 'core/paragraph', { content: 'Header' } ),
		createBlock( 'core/group', { metadata: overridesMetadata }, [
			createBlock( 'core/paragraph', { content: text } ),
		] ),
	];
}

describe( 'inner blocks overrides', () => {
	beforeAll( () => {
		registerBlockType( 'core/paragraph', {
			apiVersion: 3,
			title: 'Paragraph',
			category: 'text',
			attributes: {
				content: { type: 'string', source: 'html', selector: 'p' },
			},
			save: ( { attributes } ) =>
				createElement( 'p', {
					dangerouslySetInnerHTML: { __html: attributes.content },
				} ),
		} );
		registerBlockType( 'core/override', {
			apiVersion: 3,
			title: 'Override',
			category: 'theme',
			attributes: { name: { type: 'string' } },
			save: () => createElement( 'div', getInnerBlocksProps() ),
		} );
		registerBlockType( 'core/group', {
			apiVersion: 3,
			title: 'Group',
			category: 'design',
			attributes: { metadata: { type: 'object' } },
			save: () => createElement( 'div', getInnerBlocksProps() ),
		} );
	} );

	afterAll( () => {
		unregisterBlockType( 'core/paragraph' );
		unregisterBlockType( 'core/group' );
		unregisterBlockType( 'core/override' );
	} );

	it( 'recognizes a Group with the pattern overrides binding', () => {
		const [ paragraph, group ] = createPatternBlocks();
		expect( isInnerBlocksOverrideArea( group ) ).toBe( true );
		expect( isInnerBlocksOverrideArea( paragraph ) ).toBe( false );
		expect(
			isInnerBlocksOverrideArea( createBlock( 'core/group', {} ) )
		).toBe( false );
	} );

	it( 'reads only the inner blocks overrides from the content attribute', () => {
		expect(
			getInnerBlocksOverrides( {
				Main: { innerBlocks: '<!-- wp:paragraph /-->' },
				Title: { content: 'Hello' },
			} )
		).toEqual( { Main: '<!-- wp:paragraph /-->' } );
		expect( getInnerBlocksOverrides( undefined ) ).toEqual( {} );
	} );

	it( 'returns the same blocks when there are no overrides', () => {
		const blocks = createPatternBlocks();
		expect( applyInnerBlocksOverrides( blocks, {} ) ).toBe( blocks );
	} );

	it( 'replaces the inner blocks of an area with its override', () => {
		const blocks = createPatternBlocks();
		const override = getSerializedOverrideAreas(
			createPatternBlocks( 'Instance content' )
		).Main;
		const result = applyInnerBlocksOverrides( blocks, { Main: override } );

		expect( result[ 0 ] ).toBe( blocks[ 0 ] );
		expect( result[ 1 ].innerBlocks ).toHaveLength( 1 );
		expect( result[ 1 ].innerBlocks[ 0 ].attributes.content ).toBe(
			'Instance content'
		);
	} );

	it( 'stores the inner blocks of an edited area and keeps other overrides', () => {
		const original = getSerializedOverrideAreas( createPatternBlocks() );
		const content = updateInnerBlocksOverrides(
			{ Title: { content: 'Hello' } },
			createPatternBlocks( 'Instance content' ),
			original
		);

		expect( content?.Title ).toEqual( { content: 'Hello' } );
		expect( content?.Main?.innerBlocks ).toEqual(
			expect.stringContaining( 'Instance content' )
		);
	} );

	it( 'removes the override when the area matches the pattern again', () => {
		const original = getSerializedOverrideAreas( createPatternBlocks() );
		expect(
			updateInnerBlocksOverrides(
				{ Main: { innerBlocks: 'old' } },
				createPatternBlocks(),
				original
			)
		).toBeUndefined();
	} );

	it( 'reads the Override blocks of a Template Part block', () => {
		const overrideBlocks = [
			createBlock( 'core/override', { name: 'Main' }, [
				createBlock( 'core/paragraph', {
					content: 'Instance content',
				} ),
			] ),
		];

		expect( hasOverrideBlocks( overrideBlocks ) ).toBe( true );
		expect( hasOverrideBlocks( createPatternBlocks() ) ).toBe( false );
		expect(
			getOverridesFromOverrideBlocks( overrideBlocks )?.Main?.innerBlocks
		).toEqual( expect.stringContaining( 'Instance content' ) );
		expect( getOverridesFromOverrideBlocks( [] ) ).toBeUndefined();
	} );

	it( 'creates Override blocks from the overrides', () => {
		const content = getOverridesFromOverrideBlocks( [
			createBlock( 'core/override', { name: 'Main' }, [
				createBlock( 'core/paragraph', {
					content: 'Instance content',
				} ),
			] ),
		] );
		const [ overrideBlock, ...rest ] = createOverrideBlocks( content );

		expect( rest ).toHaveLength( 0 );
		expect( overrideBlock.name ).toBe( 'core/override' );
		expect( overrideBlock.attributes.name ).toBe( 'Main' );
		expect( overrideBlock.innerBlocks[ 0 ].attributes.content ).toBe(
			'Instance content'
		);
		expect( createOverrideBlocks( undefined ) ).toEqual( [] );
	} );
} );
