import { afterEach, describe, expect, it } from 'vitest';
import { createBlock } from '../factory';
import {
	getBlockTypes,
	registerBlockType,
	setDefaultBlockName,
	unregisterBlockType,
} from '../registration';
import { getInsertableBlocks } from '../get-insertable-blocks';
import type { Block } from '../../types';

const noop = () => null;

interface PickedBlock {
	name: string;
	attributes: Block[ 'attributes' ];
	innerBlocks: PickedBlock[];
}

function pick( blocks: Block[] ): PickedBlock[];
function pick( blocks: Block[] | null ): PickedBlock[] | null;
function pick( blocks: Block[] | null ): PickedBlock[] | null {
	return (
		blocks?.map( ( { name, attributes, innerBlocks } ) => ( {
			name,
			attributes,
			innerBlocks: pick( innerBlocks ),
		} ) ) ?? null
	);
}

const paragraphSettings = {
	apiVersion: 3,
	title: 'Test Paragraph',
	category: 'text',
	attributes: { content: { type: 'string' } },
	save: noop,
};

const listItemSettings = {
	apiVersion: 3,
	title: 'Test List Item',
	category: 'text',
	attributes: { content: { type: 'string' } },
	save: noop,
};

describe( 'getInsertableBlocks', () => {
	afterEach( () => {
		getBlockTypes().forEach( ( block ) => {
			unregisterBlockType( block.name );
		} );
		setDefaultBlockName( '' );
	} );

	it( 'should return the blocks as they are when they can all be inserted', () => {
		registerBlockType( 'core/test-paragraph', paragraphSettings );
		const blocks = [
			createBlock( 'core/test-paragraph', { content: 'One' } ),
			createBlock( 'core/test-paragraph', { content: 'Two' } ),
		];

		expect( getInsertableBlocks( blocks, null, () => true ) ).toEqual(
			blocks
		);
	} );

	it( 'should convert a block that cannot be inserted to the inner blocks of the parent type', () => {
		registerBlockType( 'core/test-paragraph', paragraphSettings );
		registerBlockType( 'core/test-list-item', listItemSettings );
		registerBlockType( 'core/test-list', {
			apiVersion: 3,
			title: 'Test List',
			category: 'text',
			save: noop,
			transforms: {
				from: [
					{
						type: 'block',
						blocks: [ 'core/test-paragraph' ],
						transform: ( attributes ) =>
							createBlock( 'core/test-list', {}, [
								createBlock( 'core/test-list-item', {
									content: attributes.content,
								} ),
							] ),
					},
				],
			},
		} );
		const canInsert = ( { name }: Block ) =>
			! [ 'core/test-paragraph', 'core/test-list' ].includes( name );

		const blocks = getInsertableBlocks(
			[ createBlock( 'core/test-paragraph', { content: 'One' } ) ],
			'core/test-list',
			canInsert
		);

		expect( pick( blocks ) ).toEqual( [
			{
				name: 'core/test-list-item',
				attributes: { content: 'One' },
				innerBlocks: [],
			},
		] );
	} );

	it( 'should convert the inner blocks of a block that has the parent type', () => {
		registerBlockType( 'core/test-list-item', listItemSettings );
		registerBlockType( 'core/test-list', {
			apiVersion: 3,
			title: 'Test List',
			category: 'text',
			save: noop,
		} );
		const canInsert = ( { name }: Block ) => name === 'core/test-list-item';

		const blocks = getInsertableBlocks(
			[
				createBlock( 'core/test-list', {}, [
					createBlock( 'core/test-list-item', { content: 'One' } ),
				] ),
			],
			'core/test-list',
			canInsert
		);

		expect( pick( blocks ) ).toEqual( [
			{
				name: 'core/test-list-item',
				attributes: { content: 'One' },
				innerBlocks: [],
			},
		] );
	} );

	it( 'should fall back to the default block when the block cannot be inserted', () => {
		registerBlockType( 'core/test-paragraph', paragraphSettings );
		registerBlockType( 'core/test-embed', {
			apiVersion: 3,
			title: 'Test Embed',
			category: 'text',
			attributes: { url: { type: 'string' } },
			save: noop,
			transforms: {
				to: [
					{
						type: 'block',
						blocks: [ 'core/test-paragraph' ],
						transform: ( attributes ) =>
							createBlock( 'core/test-paragraph', {
								content: attributes.url,
							} ),
					},
				],
			},
		} );
		setDefaultBlockName( 'core/test-paragraph' );
		const canInsert = ( { name }: Block ) => name !== 'core/test-embed';

		const blocks = getInsertableBlocks(
			[
				createBlock( 'core/test-embed', {
					url: 'https://example.com',
				} ),
			],
			null,
			canInsert
		);

		expect( pick( blocks ) ).toEqual( [
			{
				name: 'core/test-paragraph',
				attributes: { content: 'https://example.com' },
				innerBlocks: [],
			},
		] );
	} );

	it( 'should keep the order of inserted and converted blocks', () => {
		registerBlockType( 'core/test-paragraph', paragraphSettings );
		registerBlockType( 'core/test-embed', {
			apiVersion: 3,
			title: 'Test Embed',
			category: 'text',
			attributes: { url: { type: 'string' } },
			save: noop,
			transforms: {
				to: [
					{
						type: 'block',
						blocks: [ 'core/test-paragraph' ],
						transform: ( attributes ) =>
							createBlock( 'core/test-paragraph', {
								content: attributes.url,
							} ),
					},
				],
			},
		} );
		setDefaultBlockName( 'core/test-paragraph' );
		const canInsert = ( { name }: Block ) => name !== 'core/test-embed';

		const blocks = getInsertableBlocks(
			[
				createBlock( 'core/test-paragraph', { content: 'Before' } ),
				createBlock( 'core/test-embed', {
					url: 'https://example.com',
				} ),
				createBlock( 'core/test-paragraph', { content: 'After' } ),
			],
			null,
			canInsert
		);

		expect( pick( blocks ) ).toEqual( [
			{
				name: 'core/test-paragraph',
				attributes: { content: 'Before' },
				innerBlocks: [],
			},
			{
				name: 'core/test-paragraph',
				attributes: { content: 'https://example.com' },
				innerBlocks: [],
			},
			{
				name: 'core/test-paragraph',
				attributes: { content: 'After' },
				innerBlocks: [],
			},
		] );
	} );

	it( 'should return null when a block has no insertable form', () => {
		registerBlockType( 'core/test-paragraph', paragraphSettings );
		registerBlockType( 'core/test-gallery', {
			apiVersion: 3,
			title: 'Test Gallery',
			category: 'text',
			save: noop,
		} );
		setDefaultBlockName( 'core/test-paragraph' );
		const canInsert = ( { name }: Block ) => name !== 'core/test-gallery';

		expect(
			getInsertableBlocks(
				[ createBlock( 'core/test-gallery' ) ],
				null,
				canInsert
			)
		).toBeNull();
	} );

	it( 'should return null when the default block cannot be inserted', () => {
		registerBlockType( 'core/test-paragraph', paragraphSettings );
		registerBlockType( 'core/test-embed', {
			apiVersion: 3,
			title: 'Test Embed',
			category: 'text',
			attributes: { url: { type: 'string' } },
			save: noop,
			transforms: {
				to: [
					{
						type: 'block',
						blocks: [ 'core/test-paragraph' ],
						transform: ( attributes ) =>
							createBlock( 'core/test-paragraph', {
								content: attributes.url,
							} ),
					},
				],
			},
		} );
		setDefaultBlockName( 'core/test-paragraph' );

		expect(
			getInsertableBlocks(
				[
					createBlock( 'core/test-embed', {
						url: 'https://example.com',
					} ),
				],
				null,
				() => false
			)
		).toBeNull();
	} );
} );
