import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Y } from '@wordpress/sync';
import { RichTextData } from '@wordpress/rich-text';
import {
	mergeCrdtBlocks,
	mergeRichTextUpdate,
	type Block,
	type YBlock,
	type YBlocks,
	type YBlockAttributes,
} from '../crdt-blocks';
import { getCachedRichTextData, createRichTextDataCache } from '../crdt-text';
import { asHtmlStringIndex, asRichTextOffset } from '../crdt-utils';
import { type WPBlockSelection } from '../../types';
/**
 * Mock uuid module
 */
vi.mock( import( 'uuid' ), () => ( {
	v4: () => 'mocked-uuid-' + Math.random(),
} ) );

/**
 * Mock `@wordpress/blocks` module
 */
vi.mock( import( '@wordpress/blocks' ), async ( importOriginal ) => ( {
	...( await importOriginal() ),
	getBlockTypes: ( () => [
		{
			name: 'core/paragraph',
			attributes: { content: { type: 'rich-text' } },
		},
		{
			name: 'core/image',
			attributes: {
				blob: { type: 'string', role: 'local' },
				url: { type: 'string' },
			},
		},
		{
			name: 'core/test-object-query',
			attributes: {
				metadata: {
					type: 'object',
					query: {
						title: { type: 'rich-text' },
						value: { type: 'string' },
					},
				},
			},
		},
		{
			name: 'core/table',
			attributes: {
				hasFixedLayout: { type: 'boolean' },
				caption: { type: 'rich-text' },
				head: {
					type: 'array',
					query: {
						cells: {
							type: 'array',
							query: {
								content: { type: 'rich-text' },
								tag: { type: 'string' },
								scope: { type: 'string' },
								align: { type: 'string' },
							},
						},
					},
				},
				body: {
					type: 'array',
					query: {
						cells: {
							type: 'array',
							query: {
								content: { type: 'rich-text' },
								tag: { type: 'string' },
								scope: { type: 'string' },
								align: { type: 'string' },
							},
						},
					},
				},
				foot: {
					type: 'array',
					query: {
						cells: {
							type: 'array',
							query: {
								content: { type: 'rich-text' },
								tag: { type: 'string' },
								scope: { type: 'string' },
								align: { type: 'string' },
							},
						},
					},
				},
			},
		},
	] ) as unknown as typeof import( '@wordpress/blocks' ).getBlockTypes,
} ) );

function createCursorSelection( offset: number ): WPBlockSelection {
	return {
		attributeKey: 'content',
		clientId: 'block-1',
		offset: asRichTextOffset( offset ),
	};
}

describe( 'crdt-blocks', () => {
	let doc: Y.Doc;
	let yblocks: Y.Array< YBlock >;

	beforeEach( () => {
		doc = new Y.Doc();
		yblocks = doc.getArray< YBlock >();
		vi.clearAllMocks();
	} );

	afterEach( () => {
		doc.destroy();
	} );

	describe( 'mergeCrdtBlocks', () => {
		it( 'inserts new blocks into empty Y.Array', () => {
			const incomingBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello World' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, incomingBlocks, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			expect( block.get( 'name' ) ).toBe( 'core/paragraph' );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Hello World' );
		} );

		it( 'syncs innerContent of static inner-content blocks into the Y.Doc', () => {
			const incomingBlocks: Block[] = [
				{
					name: 'core/html',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: { content: 'Editable' },
							innerBlocks: [],
							clientId: 'inner-1',
						},
					],
					innerContent: [ '<div class="banner">', null, '</div>' ],
					clientId: 'html-1',
				},
			];

			mergeCrdtBlocks( yblocks, incomingBlocks, null );

			const block = yblocks.get( 0 );
			expect( block.get( 'innerContent' ) ).toEqual( [
				'<div class="banner">',
				null,
				'</div>',
			] );
		} );

		it( 'updates innerContent when the static markup changes', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/html',
					attributes: {},
					innerBlocks: [],
					innerContent: [ '<p>one</p>' ],
					clientId: 'html-1',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/html',
					attributes: {},
					innerBlocks: [],
					innerContent: [ '<p>two</p>' ],
					clientId: 'html-1',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.get( 0 ).get( 'innerContent' ) ).toEqual( [
				'<p>two</p>',
			] );
		} );

		it( 'updates existing blocks when content changes', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Initial content' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Updated content' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Updated content' );
		} );

		it( 'updates the clientId when an updated block arrives with a different clientId', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Initial content' },
					innerBlocks: [],
					clientId: 'initial-id',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );
			expect( yblocks.get( 0 ).get( 'clientId' ) ).toBe( 'initial-id' );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Updated content' },
					innerBlocks: [],
					clientId: 'updated-id',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			expect( block.get( 'clientId' ) ).toBe( 'updated-id' );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Updated content' );
		} );

		it( 'preserves the local clientId when requested for reparsed content blocks', () => {
			// Simulates the Code Editor flow: the sender re-parses raw HTML on
			// every keystroke, which mints a fresh clientId for every block.
			// The Y.Doc's clientId should stay stable so remote peers don't
			// remount the block (and any embed iframe within it).
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Initial content' },
					innerBlocks: [],
					clientId: 'stable-id',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );
			expect( yblocks.get( 0 ).get( 'clientId' ) ).toBe( 'stable-id' );

			const reparsedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Updated content' },
					innerBlocks: [],
					clientId: 'freshly-parsed-id',
				},
			];

			mergeCrdtBlocks( yblocks, reparsedBlocks, null, {
				preserveClientIds: true,
			} );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			expect( block.get( 'clientId' ) ).toBe( 'stable-id' );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Updated content' );
		} );

		it( 'deletes blocks that are removed', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 1' },
					innerBlocks: [],
					clientId: 'block-1',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 2' },
					innerBlocks: [],
					clientId: 'block-2',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );
			expect( yblocks.length ).toBe( 2 );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 1' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Block 1' );
		} );

		it( 'handles innerBlocks recursively', () => {
			const blocksWithInner: Block[] = [
				{
					name: 'core/group',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/paragraph',
							attributes: { content: 'Inner paragraph' },
							innerBlocks: [],
						},
					],
				},
			];

			mergeCrdtBlocks( yblocks, blocksWithInner, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			const innerBlocks = block.get( 'innerBlocks' ) as YBlocks;
			expect( innerBlocks.length ).toBe( 1 );
			const innerBlock = innerBlocks.get( 0 );
			expect( innerBlock.get( 'name' ) ).toBe( 'core/paragraph' );
		} );

		it( 'strips local attributes when syncing blocks', () => {
			const imageWithBlob: Block[] = [
				{
					name: 'core/image',
					attributes: {
						url: 'http://example.com/image.jpg',
						blob: 'blob:...',
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, imageWithBlob, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			expect( block.get( 'name' ) ).toBe( 'core/image' );
			const attrs = block.get( 'attributes' ) as YBlockAttributes;
			expect( attrs.get( 'url' ) ).toBe( 'http://example.com/image.jpg' );
			expect( attrs.has( 'blob' ) ).toBe( false );
		} );

		it( 'strips local attributes from inner blocks', () => {
			const galleryWithBlobs: Block[] = [
				{
					name: 'core/gallery',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/image',
							attributes: {
								url: 'http://example.com/image.jpg',
								blob: 'blob:...',
							},
							innerBlocks: [],
						},
					],
				},
			];

			mergeCrdtBlocks( yblocks, galleryWithBlobs, null );

			expect( yblocks.length ).toBe( 1 );
			const gallery = yblocks.get( 0 );
			expect( gallery.get( 'name' ) ).toBe( 'core/gallery' );
			const innerBlocks = gallery.get( 'innerBlocks' ) as YBlocks;
			expect( innerBlocks.length ).toBe( 1 );
			const image = innerBlocks.get( 0 );
			const attrs = image.get( 'attributes' ) as YBlockAttributes;
			expect( attrs.get( 'url' ) ).toBe( 'http://example.com/image.jpg' );
			expect( attrs.has( 'blob' ) ).toBe( false );
		} );

		it( 'handles block reordering', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'First' },
					innerBlocks: [],
					clientId: 'block-1',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Second' },
					innerBlocks: [],
					clientId: 'block-2',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Reorder blocks
			const reorderedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Second' },
					innerBlocks: [],
					clientId: 'block-2',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'First' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, reorderedBlocks, null );

			expect( yblocks.length ).toBe( 2 );
			const block0 = yblocks.get( 0 );
			const content0 = (
				block0.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content0.toString() ).toBe( 'Second' );

			const block1 = yblocks.get( 1 );
			const content1 = (
				block1.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content1.toString() ).toBe( 'First' );
		} );

		it( 'creates Y.Text for rich-text attributes', () => {
			const blocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Rich text content' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const block = yblocks.get( 0 );
			const contentAttr = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( contentAttr ).toBeInstanceOf( Y.Text );
			expect( contentAttr.toString() ).toBe( 'Rich text content' );
		} );

		it( 'creates Y.Text for rich-text attributes even when the block name changes', () => {
			const blocks: Block[] = [
				{
					name: 'core/freeform',
					attributes: { content: 'Freeform text' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const block = yblocks.get( 0 );
			const contentAttr = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' );
			expect( block.get( 'name' ) ).toBe( 'core/freeform' );
			expect( typeof contentAttr ).toBe( 'string' );
			expect( contentAttr ).toBe( 'Freeform text' );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Updated text' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.length ).toBe( 1 );

			const updatedBlock = yblocks.get( 0 );
			const updatedContentAttr = (
				updatedBlock.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( updatedBlock.get( 'name' ) ).toBe( 'core/paragraph' );
			expect( updatedContentAttr ).toBeInstanceOf( Y.Text );
			expect( updatedContentAttr.toString() ).toBe( 'Updated text' );
		} );

		it( 'removes duplicate clientIds', () => {
			const blocksWithDuplicateIds: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'First' },
					innerBlocks: [],
					clientId: 'duplicate-id',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Second' },
					innerBlocks: [],
					clientId: 'duplicate-id',
				},
			];

			mergeCrdtBlocks( yblocks, blocksWithDuplicateIds, null );

			const block0 = yblocks.get( 0 );
			const clientId1 = block0.get( 'clientId' );
			const block1 = yblocks.get( 1 );
			const clientId2 = block1.get( 'clientId' );

			expect( clientId1 ).not.toBe( clientId2 );
		} );

		it( 'handles attribute deletion', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/heading',
					attributes: {
						content: 'Heading',
						level: 2,
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/heading',
					attributes: {
						content: 'Heading',
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const block = yblocks.get( 0 );
			const attributes = block.get( 'attributes' ) as YBlockAttributes;
			expect( attributes.has( 'level' ) ).toBe( false );
			expect( attributes.has( 'content' ) ).toBe( true );
		} );

		it( 'preserves blocks that match from both left and right', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'First' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Middle' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Last' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Update only the middle block
			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'First' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Updated Middle' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Last' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.length ).toBe( 3 );
			const block = yblocks.get( 1 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Updated Middle' );
		} );

		it( 'adds new rich-text attribute to existing block without that attribute', () => {
			// Start with a block that has NO content attribute
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { level: 1 },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Now add the content attribute (rich-text)
			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: {
						level: 1,
						content: 'New content added',
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			const attributes = block.get( 'attributes' ) as YBlockAttributes;

			// The content attribute should now exist
			expect( attributes.has( 'content' ) ).toBe( true );
			const content = attributes.get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'New content added' );

			// The level attribute should still exist
			expect( attributes.get( 'level' ) ).toBe( 1 );
		} );

		it( 'handles block type changes from non-rich-text to rich-text', () => {
			// Start with freeform block (content is non-rich-text)
			const freeformBlocks: Block[] = [
				{
					name: 'core/freeform',
					attributes: { content: 'Freeform content' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, freeformBlocks, null );

			const block1 = yblocks.get( 0 );
			const content1 = (
				block1.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' );
			expect( block1.get( 'name' ) ).toBe( 'core/freeform' );
			expect( typeof content1 ).toBe( 'string' );
			expect( content1 ).toBe( 'Freeform content' );

			// Change to paragraph block (content becomes rich-text)
			const paragraphBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Freeform content' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, paragraphBlocks, null );

			expect( yblocks.length ).toBe( 1 );
			const block2 = yblocks.get( 0 );
			const content2 = (
				block2.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( block2.get( 'name' ) ).toBe( 'core/paragraph' );
			expect( content2 ).toBeInstanceOf( Y.Text );
			expect( content2.toString() ).toBe( 'Freeform content' );
		} );

		it( 'strips local attributes from deeply nested blocks', () => {
			const nestedGallery: Block[] = [
				{
					name: 'core/group',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/gallery',
							attributes: {},
							innerBlocks: [
								{
									name: 'core/image',
									attributes: {
										url: 'http://example.com/image.jpg',
										blob: 'blob:...',
									},
									innerBlocks: [],
								},
							],
						},
					],
				},
			];

			mergeCrdtBlocks( yblocks, nestedGallery, null );

			expect( yblocks.length ).toBe( 1 );
			const groupBlock = yblocks.get( 0 );
			expect( groupBlock.get( 'name' ) ).toBe( 'core/group' );

			const innerBlocks = groupBlock.get( 'innerBlocks' ) as YBlocks;
			expect( innerBlocks.length ).toBe( 1 );
			const gallery = innerBlocks.get( 0 );
			const galleryInner = gallery.get( 'innerBlocks' ) as YBlocks;
			expect( galleryInner.length ).toBe( 1 );
			const image = galleryInner.get( 0 );
			const attrs = image.get( 'attributes' ) as YBlockAttributes;
			expect( attrs.get( 'url' ) ).toBe( 'http://example.com/image.jpg' );
			expect( attrs.has( 'blob' ) ).toBe( false );
		} );

		it( 'handles complex block reordering', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'A' },
					innerBlocks: [],
					clientId: 'block-a',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'B' },
					innerBlocks: [],
					clientId: 'block-b',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'C' },
					innerBlocks: [],
					clientId: 'block-c',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'D' },
					innerBlocks: [],
					clientId: 'block-d',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'E' },
					innerBlocks: [],
					clientId: 'block-e',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );
			expect( yblocks.length ).toBe( 5 );

			// Reorder: [A, B, C, D, E] -> [C, A, E, B, D]
			const reorderedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'C' },
					innerBlocks: [],
					clientId: 'block-c',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'A' },
					innerBlocks: [],
					clientId: 'block-a',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'E' },
					innerBlocks: [],
					clientId: 'block-e',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'B' },
					innerBlocks: [],
					clientId: 'block-b',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'D' },
					innerBlocks: [],
					clientId: 'block-d',
				},
			];

			mergeCrdtBlocks( yblocks, reorderedBlocks, null );

			expect( yblocks.length ).toBe( 5 );
			const contents = [ 'C', 'A', 'E', 'B', 'D' ];
			contents.forEach( ( expectedContent, i ) => {
				const block = yblocks.get( i );
				const content = (
					block.get( 'attributes' ) as YBlockAttributes
				 ).get( 'content' ) as Y.Text;
				expect( content.toString() ).toBe( expectedContent );
			} );
		} );

		it( 'handles many deletions (10 blocks to 2 blocks)', () => {
			const manyBlocks: Block[] = Array.from(
				{ length: 10 },
				( _, i ) => ( {
					name: 'core/paragraph',
					attributes: { content: `Block ${ i }` },
					innerBlocks: [],
					clientId: `block-${ i }`,
				} )
			);

			mergeCrdtBlocks( yblocks, manyBlocks, null );
			expect( yblocks.length ).toBe( 10 );

			const fewBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 0' },
					innerBlocks: [],
					clientId: 'block-0',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 9' },
					innerBlocks: [],
					clientId: 'block-9',
				},
			];

			mergeCrdtBlocks( yblocks, fewBlocks, null );

			expect( yblocks.length ).toBe( 2 );
			const content0 = (
				yblocks.get( 0 ).get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content0.toString() ).toBe( 'Block 0' );
			const content1 = (
				yblocks.get( 1 ).get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content1.toString() ).toBe( 'Block 9' );
		} );

		it( 'handles many insertions (2 blocks to 10 blocks)', () => {
			const fewBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 0' },
					innerBlocks: [],
					clientId: 'block-0',
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'Block 9' },
					innerBlocks: [],
					clientId: 'block-9',
				},
			];

			mergeCrdtBlocks( yblocks, fewBlocks, null );
			expect( yblocks.length ).toBe( 2 );

			const manyBlocks: Block[] = Array.from(
				{ length: 10 },
				( _, i ) => ( {
					name: 'core/paragraph',
					attributes: { content: `Block ${ i }` },
					innerBlocks: [],
					clientId: `block-${ i }`,
				} )
			);

			mergeCrdtBlocks( yblocks, manyBlocks, null );

			expect( yblocks.length ).toBe( 10 );
			manyBlocks.forEach( ( block, i ) => {
				const yblock = yblocks.get( i );
				const content = (
					yblock.get( 'attributes' ) as YBlockAttributes
				 ).get( 'content' ) as Y.Text;
				expect( content.toString() ).toBe( `Block ${ i }` );
			} );
		} );

		it( 'handles changes with all different block content', () => {
			const blocksA: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'A1' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'A2' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'A3' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocksA, null );
			expect( yblocks.length ).toBe( 3 );

			const blocksB: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'B1' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'B2' },
					innerBlocks: [],
				},
				{
					name: 'core/paragraph',
					attributes: { content: 'B3' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocksB, null );

			expect( yblocks.length ).toBe( 3 );
			[ 'B1', 'B2', 'B3' ].forEach( ( expected, i ) => {
				const content = (
					yblocks.get( i ).get( 'attributes' ) as YBlockAttributes
				 ).get( 'content' ) as Y.Text;
				expect( content.toString() ).toBe( expected );
			} );
		} );

		it( 'clears all blocks when syncing empty array', () => {
			const blocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Content' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );
			expect( yblocks.length ).toBe( 1 );

			mergeCrdtBlocks( yblocks, [], null );
			expect( yblocks.length ).toBe( 0 );
		} );

		it( 'handles deeply nested blocks', () => {
			const deeplyNested: Block[] = [
				{
					name: 'core/group',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/group',
							attributes: {},
							innerBlocks: [
								{
									name: 'core/group',
									attributes: {},
									innerBlocks: [
										{
											name: 'core/group',
											attributes: {},
											innerBlocks: [
												{
													name: 'core/paragraph',
													attributes: {
														content: 'Deep content',
													},
													innerBlocks: [],
												},
											],
										},
									],
								},
							],
						},
					],
				},
			];

			mergeCrdtBlocks( yblocks, deeplyNested, null );

			// Navigate to the deepest block
			let current: YBlocks | YBlock = yblocks;
			for ( let i = 0; i < 4; i++ ) {
				expect( ( current as YBlocks ).length ).toBe( 1 );
				current = ( current as YBlocks ).get( 0 );
				current = ( current as YBlock ).get( 'innerBlocks' ) as YBlocks;
			}

			expect( ( current as YBlocks ).length ).toBe( 1 );
			const deepBlock = ( current as YBlocks ).get( 0 );
			const content = (
				deepBlock.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Deep content' );

			// Update innermost block
			const updatedDeep: Block[] = [
				{
					name: 'core/group',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/group',
							attributes: {},
							innerBlocks: [
								{
									name: 'core/group',
									attributes: {},
									innerBlocks: [
										{
											name: 'core/group',
											attributes: {},
											innerBlocks: [
												{
													name: 'core/paragraph',
													attributes: {
														content: 'Updated deep',
													},
													innerBlocks: [],
												},
											],
										},
									],
								},
							],
						},
					],
				},
			];

			mergeCrdtBlocks( yblocks, updatedDeep, null );

			// Verify update propagated
			current = yblocks;
			for ( let i = 0; i < 4; i++ ) {
				current = ( current as YBlocks ).get( 0 );
				current = ( current as YBlock ).get( 'innerBlocks' ) as YBlocks;
			}
			const updatedBlock = ( current as YBlocks ).get( 0 );
			const updatedContent = (
				updatedBlock.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( updatedContent.toString() ).toBe( 'Updated deep' );
		} );

		it( 'handles null and undefined attribute values', () => {
			const blocksWithNullAttrs: Block[] = [
				{
					name: 'core/paragraph',
					attributes: {
						content: 'Content',
						customAttr: null,
						otherAttr: undefined,
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocksWithNullAttrs, null );

			expect( yblocks.length ).toBe( 1 );
			const block = yblocks.get( 0 );
			const attributes = block.get( 'attributes' ) as YBlockAttributes;
			expect( attributes.get( 'content' ) ).toBeInstanceOf( Y.Text );
			expect( attributes.get( 'customAttr' ) ).toBe( null );
		} );

		it( 'handles rich-text updates with cursor at start', () => {
			const blocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'XHello World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 0 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'XHello World' );
		} );

		it( 'handles rich-text updates with cursor at end', () => {
			const blocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello World!' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 11 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Hello World!' );
		} );

		it( 'handles rich-text updates with cursor beyond text length', () => {
			const blocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 999 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Hello World' );
		} );

		it( 'deletes extra block properties not in incoming blocks', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Content' },
					innerBlocks: [],
					clientId: 'block-1',
					isValid: true,
					originalContent: 'Original',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const block1 = yblocks.get( 0 );
			expect( block1.get( 'isValid' ) ).toBe( true );
			expect( block1.get( 'originalContent' ) ).toBe( 'Original' );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Content' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const block2 = yblocks.get( 0 );
			expect( block2.has( 'isValid' ) ).toBe( false );
			expect( block2.has( 'originalContent' ) ).toBe( false );
		} );

		describe( 'when a saved post is loaded again', () => {
			const createParagraph = (
				content: string,
				attributes: Block[ 'attributes' ] = {}
			): Block => ( {
				clientId: `stored-${ content }`,
				name: 'core/paragraph',
				isValid: true,
				attributes: { content, ...attributes },
				innerBlocks: [],
			} );

			// The parser gives a block a new clientId, sets `originalContent`
			// and leaves out attributes without a value.
			const reload = ( block: Block ): Block => ( {
				...block,
				clientId: `reloaded-${ block.clientId }`,
				originalContent: `<p>${ block.attributes.content }</p>`,
				attributes: Object.fromEntries(
					Object.entries( block.attributes ).filter(
						( [ , value ] ) => undefined !== value
					)
				),
				innerBlocks: block.innerBlocks.map( reload ),
			} );

			const getContents = ( blocks: YBlocks ) =>
				blocks
					.toArray()
					.map( ( block ) =>
						String( block.get( 'attributes' )?.get( 'content' ) )
					);

			it( 'keeps the other blocks in place when a block is added', () => {
				const stored = [ 'A', 'B', 'C', 'D' ].map( ( content ) =>
					createParagraph( content )
				);
				mergeCrdtBlocks( yblocks, stored, null );
				const [ a, b, c, d ] = yblocks.toArray();

				const reloaded = stored.map( reload );
				reloaded.splice( 1, 0, createParagraph( 'New' ) );
				mergeCrdtBlocks( yblocks, reloaded, null );

				const after = yblocks.toArray();
				expect( getContents( yblocks ) ).toEqual( [
					'A',
					'New',
					'B',
					'C',
					'D',
				] );
				expect( after[ 0 ] ).toBe( a );
				expect( after[ 2 ] ).toBe( b );
				expect( after[ 3 ] ).toBe( c );
				expect( after[ 4 ] ).toBe( d );
			} );

			it( 'keeps the other blocks in place when an attribute was cleared before', () => {
				const stored = [
					createParagraph( 'A' ),
					createParagraph( 'B' ),
					createParagraph( 'C', { align: undefined } ),
				];
				mergeCrdtBlocks( yblocks, stored, null );
				const [ , b, c ] = yblocks.toArray();

				mergeCrdtBlocks(
					yblocks,
					stored.map( reload ).slice( 1 ),
					null
				);

				expect( getContents( yblocks ) ).toEqual( [ 'B', 'C' ] );
				expect( yblocks.get( 0 ) ).toBe( b );
				expect( yblocks.get( 1 ) ).toBe( c );
			} );

			it( 'stores the new originalContent of blocks and inner blocks', () => {
				const stored = [
					{
						...createParagraph( 'Outer' ),
						innerBlocks: [ createParagraph( 'Inner' ) ],
					},
					{
						...createParagraph( 'A' ),
						originalContent: '<p>Old</p>',
					},
				];
				mergeCrdtBlocks( yblocks, stored, null );
				mergeCrdtBlocks( yblocks, stored.map( reload ), null );

				const outer = yblocks.get( 0 );
				expect( outer.get( 'originalContent' ) ).toBe( '<p>Outer</p>' );
				expect(
					outer
						.get( 'innerBlocks' )
						?.get( 0 )
						.get( 'originalContent' )
				).toBe( '<p>Inner</p>' );
				expect( yblocks.get( 1 ).get( 'originalContent' ) ).toBe(
					'<p>A</p>'
				);
			} );

			it( 'does not treat invalid blocks with different originalContent as equal', () => {
				// The content of an invalid block is its `originalContent`.
				const createInvalid = ( originalContent: string ): Block => ( {
					...createParagraph( '' ),
					isValid: false,
					originalContent,
				} );
				mergeCrdtBlocks(
					yblocks,
					[
						createInvalid( '<b>1</b>' ),
						createInvalid( '<b>2</b>' ),
					],
					null
				);
				const second = yblocks.get( 1 );

				mergeCrdtBlocks(
					yblocks,
					[ createInvalid( '<b>2</b>' ) ],
					null
				);

				expect( yblocks.length ).toBe( 1 );
				expect( yblocks.get( 0 ) ).toBe( second );
			} );

			it( 'keeps the text of a collaborator when a block is removed at the same time', () => {
				const stored = [ 'A', 'B', 'C', 'D' ].map( ( content ) =>
					createParagraph( content )
				);
				mergeCrdtBlocks( yblocks, stored, null );

				const otherDoc = new Y.Doc();
				Y.applyUpdate( otherDoc, Y.encodeStateAsUpdate( doc ) );
				const otherYBlocks = otherDoc.getArray< YBlock >();
				const otherText = otherYBlocks
					.get( 3 )
					.get( 'attributes' )
					?.get( 'content' ) as Y.Text;
				otherText.insert( 1, ' typed' );

				mergeCrdtBlocks(
					yblocks,
					stored.map( reload ).filter( ( _, index ) => 1 !== index ),
					null
				);

				Y.applyUpdate( doc, Y.encodeStateAsUpdate( otherDoc ) );
				Y.applyUpdate( otherDoc, Y.encodeStateAsUpdate( doc ) );

				const expected = [ 'A', 'C', 'D typed' ];
				expect( getContents( yblocks ) ).toEqual( expected );
				expect( getContents( otherYBlocks ) ).toEqual( expected );

				otherDoc.destroy();
			} );
		} );

		it( 'deletes rich-text attributes when removed from block', () => {
			const blocksWithRichText: Block[] = [
				{
					name: 'core/paragraph',
					attributes: {
						content: 'Rich text content',
						caption: 'Caption text',
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocksWithRichText, null );

			const block1 = yblocks.get( 0 );
			const attrs1 = block1.get( 'attributes' ) as YBlockAttributes;
			expect( attrs1.has( 'content' ) ).toBe( true );
			expect( attrs1.has( 'caption' ) ).toBe( true );

			const blocksWithoutCaption: Block[] = [
				{
					name: 'core/paragraph',
					attributes: {
						content: 'Rich text content',
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocksWithoutCaption, null );

			const block2 = yblocks.get( 0 );
			const attrs2 = block2.get( 'attributes' ) as YBlockAttributes;
			expect( attrs2.has( 'content' ) ).toBe( true );
			expect( attrs2.has( 'caption' ) ).toBe( false );
		} );
	} );

	describe( 'table block', () => {
		it( 'preserves table cell content through CRDT round-trip', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						hasFixedLayout: true,
						body: [
							{
								cells: [
									{
										content:
											RichTextData.fromPlainText( '1' ),
										tag: 'td',
									},
									{
										content:
											RichTextData.fromPlainText( '2' ),
										tag: 'td',
									},
								],
							},
							{
								cells: [
									{
										content:
											RichTextData.fromPlainText( '3' ),
										tag: 'td',
									},
									{
										content:
											RichTextData.fromPlainText( '4' ),
										tag: 'td',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			// Simulate a CRDT encode/decode cycle (persistence or sync).
			const encoded = Y.encodeStateAsUpdate( doc );
			const doc2 = new Y.Doc();
			Y.applyUpdate( doc2, encoded );

			const yblocks2 = doc2.getArray< YBlock >();
			expect( yblocks2.length ).toBe( 1 );

			const block = yblocks2.get( 0 );
			const attrs = block.get( 'attributes' ) as YBlockAttributes;
			const bodyYArray = attrs.get( 'body' ) as Y.Array< unknown >;
			const body = bodyYArray.toJSON() as {
				cells: { content: string; tag: string }[];
			}[];

			expect( body ).toHaveLength( 2 );
			expect( body[ 0 ].cells[ 0 ].content ).toBe( '1' );
			expect( body[ 0 ].cells[ 1 ].content ).toBe( '2' );
			expect( body[ 1 ].cells[ 0 ].content ).toBe( '3' );
			expect( body[ 1 ].cells[ 1 ].content ).toBe( '4' );

			doc2.destroy();
		} );

		it( 'preserves table cell content with HTML formatting', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						hasFixedLayout: true,
						head: [
							{
								cells: [
									{
										content: RichTextData.fromHTMLString(
											'<strong>Header</strong>'
										),
										tag: 'th',
									},
								],
							},
						],
						body: [
							{
								cells: [
									{
										content: RichTextData.fromHTMLString(
											'<a href="https://example.com">Link</a>'
										),
										tag: 'td',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			// Round-trip through encode/decode.
			const encoded = Y.encodeStateAsUpdate( doc );
			const doc2 = new Y.Doc();
			Y.applyUpdate( doc2, encoded );

			const yblocks2 = doc2.getArray< YBlock >();
			const block = yblocks2.get( 0 );
			const attrs = block.get( 'attributes' ) as YBlockAttributes;

			const headYArray = attrs.get( 'head' ) as Y.Array< unknown >;
			const head = headYArray.toJSON() as {
				cells: { content: string }[];
			}[];
			expect( head[ 0 ].cells[ 0 ].content ).toBe(
				'<strong>Header</strong>'
			);

			const bodyYArray = attrs.get( 'body' ) as Y.Array< unknown >;
			const body = bodyYArray.toJSON() as {
				cells: { content: string }[];
			}[];
			expect( body[ 0 ].cells[ 0 ].content ).toBe(
				'<a href="https://example.com">Link</a>'
			);

			doc2.destroy();
		} );

		it( 'stores table body as nested Y types (Y.Array of Y.Maps with Y.Text)', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						hasFixedLayout: true,
						body: [
							{
								cells: [
									{
										content:
											RichTextData.fromPlainText( 'A1' ),
										tag: 'td',
									},
									{
										content:
											RichTextData.fromPlainText( 'B1' ),
										tag: 'td',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' );

			// body should be a Y.Array, not a plain array.
			expect( body ).toBeInstanceOf( Y.Array );

			// Each row should be a Y.Map.
			const row = ( body as Y.Array< unknown > ).get( 0 );
			expect( row ).toBeInstanceOf( Y.Map );

			// Each row's cells should be a Y.Array.
			const cells = ( row as Y.Map< unknown > ).get( 'cells' );
			expect( cells ).toBeInstanceOf( Y.Array );

			// Each cell should be a Y.Map with Y.Text content.
			const cell = ( cells as Y.Array< unknown > ).get( 0 );
			expect( cell ).toBeInstanceOf( Y.Map );

			const content = ( cell as Y.Map< unknown > ).get(
				'content'
			) as Y.Text;
			expect( content ).toBeInstanceOf( Y.Text );
			expect( content.toString() ).toBe( 'A1' );

			// tag should be a plain string value.
			expect( ( cell as Y.Map< unknown > ).get( 'tag' ) ).toBe( 'td' );
		} );

		it( 'merges table cell edits in-place without replacing sibling cells', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			// Grab the Y.Text for cell B2 before the update.
			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row1 = body.get( 1 ) as Y.Map< unknown >;
			const cells1 = row1.get( 'cells' ) as Y.Array< unknown >;
			const cellB2 = cells1.get( 1 ) as Y.Map< unknown >;
			const b2Text = cellB2.get( 'content' ) as Y.Text;

			// Edit only cell A1.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1-edited', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			// The Y.Text for B2 should be the exact same object (identity).
			const bodyAfter = attrs.get( 'body' ) as Y.Array< unknown >;
			const row1After = bodyAfter.get( 1 ) as Y.Map< unknown >;
			const cells1After = row1After.get( 'cells' ) as Y.Array< unknown >;
			const cellB2After = cells1After.get( 1 ) as Y.Map< unknown >;
			const b2TextAfter = cellB2After.get( 'content' ) as Y.Text;

			expect( b2TextAfter ).toBe( b2Text );
			expect( b2TextAfter.toString() ).toBe( 'B2' );

			// Cell A1 should be updated.
			const row0After = bodyAfter.get( 0 ) as Y.Map< unknown >;
			const cells0After = row0After.get( 'cells' ) as Y.Array< unknown >;
			const cellA1After = cells0After.get( 0 ) as Y.Map< unknown >;
			const a1Content = cellA1After.get( 'content' ) as Y.Text;
			expect( a1Content.toString() ).toBe( 'A1-edited' );
		} );

		it( 'preserves existing elements and appends new rows when row count increases', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			// Add a second row.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;

			expect( body.length ).toBe( 2 );

			const row1 = body.get( 1 ) as Y.Map< unknown >;
			const cells = ( row1.get( 'cells' ) as Y.Array< unknown > ).get(
				0
			) as Y.Map< unknown >;
			const a2Content = cells.get( 'content' ) as Y.Text;
			expect( a2Content.toString() ).toBe( 'A2' );
		} );

		it( 'concurrent cell edits on different cells are both preserved', () => {
			// Simulate two users editing different cells in the same table.
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			// Set up doc1 (User A).
			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Set up doc2 (User B) by syncing initial state.
			const doc2 = new Y.Doc();
			const yblocks2 = doc2.getArray< YBlock >();
			Y.applyUpdate( doc2, Y.encodeStateAsUpdate( doc ) );

			// User A edits cell A1.
			const userABlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1-userA', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];
			mergeCrdtBlocks( yblocks, userABlocks, null );

			// User B edits cell B1 (concurrently, before syncing A's change).
			const userBBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1-userB', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];
			mergeCrdtBlocks( yblocks2, userBBlocks, null );

			// Sync: apply each other's changes.
			const updateA = Y.encodeStateAsUpdate( doc );
			const updateB = Y.encodeStateAsUpdate( doc2 );
			Y.applyUpdate( doc2, updateA );
			Y.applyUpdate( doc, updateB );

			// Both docs should have both edits preserved.
			for ( const checkBlocks of [ yblocks, yblocks2 ] ) {
				const attrs = checkBlocks
					.get( 0 )
					.get( 'attributes' ) as YBlockAttributes;
				const body = (
					attrs.get( 'body' ) as Y.Array< unknown >
				 ).toJSON() as { cells: { content: string }[] }[];

				expect( body[ 0 ].cells[ 0 ].content ).toBe( 'A1-userA' );
				expect( body[ 0 ].cells[ 1 ].content ).toBe( 'B1-userB' );
			}

			doc2.destroy();
		} );

		it( 'concurrent cell edit is preserved when another user appends a row', () => {
			// Two users: A edits a cell, B appends a row. After sync,
			// A's edit should be preserved alongside the new row.
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			// Set up doc1 (User A).
			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Set up doc2 (User B) by syncing initial state.
			const doc2 = new Y.Doc();
			const yblocks2 = doc2.getArray< YBlock >();
			Y.applyUpdate( doc2, Y.encodeStateAsUpdate( doc ) );

			// User A edits cell A1.
			const userABlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1-userA', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];
			mergeCrdtBlocks( yblocks, userABlocks, null );

			// User B appends a third row (concurrently, before syncing).
			const userBBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A3', tag: 'td' },
									{ content: 'B3', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];
			mergeCrdtBlocks( yblocks2, userBBlocks, null );

			// Sync: apply each other's changes.
			const updateA = Y.encodeStateAsUpdate( doc );
			const updateB = Y.encodeStateAsUpdate( doc2 );
			Y.applyUpdate( doc2, updateA );
			Y.applyUpdate( doc, updateB );

			// Both docs should have A's cell edit and B's new row.
			for ( const checkBlocks of [ yblocks, yblocks2 ] ) {
				const attrs = checkBlocks
					.get( 0 )
					.get( 'attributes' ) as YBlockAttributes;
				const body = (
					attrs.get( 'body' ) as Y.Array< unknown >
				 ).toJSON() as { cells: { content: string }[] }[];

				expect( body.length ).toBe( 3 );
				expect( body[ 0 ].cells[ 0 ].content ).toBe( 'A1-userA' );
				expect( body[ 0 ].cells[ 1 ].content ).toBe( 'B1' );
				expect( body[ 1 ].cells[ 0 ].content ).toBe( 'A2' );
				expect( body[ 2 ].cells[ 0 ].content ).toBe( 'A3' );
			}

			doc2.destroy();
		} );

		it( 'concurrent cell edit is preserved when another user deletes a different row', () => {
			// Two users: A edits a cell in row 1, B deletes row 2.
			// After sync, A's edit should survive and row 2 should be gone.
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A3', tag: 'td' },
									{ content: 'B3', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			// Set up doc1 (User A).
			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Set up doc2 (User B) by syncing initial state.
			const doc2 = new Y.Doc();
			const yblocks2 = doc2.getArray< YBlock >();
			Y.applyUpdate( doc2, Y.encodeStateAsUpdate( doc ) );

			// User A edits cell A1 in row 1.
			const userABlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1-userA', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A2', tag: 'td' },
									{ content: 'B2', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A3', tag: 'td' },
									{ content: 'B3', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];
			mergeCrdtBlocks( yblocks, userABlocks, null );

			// User B deletes row 2 (the middle row).
			const userBBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{ content: 'A1', tag: 'td' },
									{ content: 'B1', tag: 'td' },
								],
							},
							{
								cells: [
									{ content: 'A3', tag: 'td' },
									{ content: 'B3', tag: 'td' },
								],
							},
						],
					},
					innerBlocks: [],
				},
			];
			mergeCrdtBlocks( yblocks2, userBBlocks, null );

			// Sync: apply each other's changes.
			const updateA = Y.encodeStateAsUpdate( doc );
			const updateB = Y.encodeStateAsUpdate( doc2 );
			Y.applyUpdate( doc2, updateA );
			Y.applyUpdate( doc, updateB );

			// Both docs should have A's cell edit and B's row deletion.
			for ( const checkBlocks of [ yblocks, yblocks2 ] ) {
				const attrs = checkBlocks
					.get( 0 )
					.get( 'attributes' ) as YBlockAttributes;
				const body = (
					attrs.get( 'body' ) as Y.Array< unknown >
				 ).toJSON() as { cells: { content: string }[] }[];

				expect( body.length ).toBe( 2 );
				expect( body[ 0 ].cells[ 0 ].content ).toBe( 'A1-userA' );
				expect( body[ 1 ].cells[ 0 ].content ).toBe( 'A3' );
			}

			doc2.destroy();
		} );

		it( 'preserves Y.Map identity for untouched rows when a row is appended', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Capture a reference to the Y.Map for the first row.
			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row0Before = body.get( 0 ) as Y.Map< unknown >;

			// Append a second row.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			// The first row's Y.Map should be the exact same object.
			const row0After = body.get( 0 ) as Y.Map< unknown >;
			expect( row0After ).toBe( row0Before );

			// And the new row should exist.
			expect( body.length ).toBe( 2 );
			const row1 = body.get( 1 ) as Y.Map< unknown >;
			const cells = ( row1.get( 'cells' ) as Y.Array< unknown > ).get(
				0
			) as Y.Map< unknown >;
			const content = cells.get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'A2' );
		} );

		it( 'preserves Y.Map identity when a row is prepended', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row0Before = body.get( 0 ) as Y.Map< unknown >;
			const row1Before = body.get( 1 ) as Y.Map< unknown >;

			// Prepend a new row.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'NEW', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( body.length ).toBe( 3 );

			const bodyJson = body.toJSON() as {
				cells: { content: string }[];
			}[];
			expect( bodyJson[ 0 ].cells[ 0 ].content ).toBe( 'NEW' );
			expect( bodyJson[ 1 ].cells[ 0 ].content ).toBe( 'A1' );
			expect( bodyJson[ 2 ].cells[ 0 ].content ).toBe( 'A2' );

			// Original rows should be the same Y.Map objects (shifted).
			expect( body.get( 1 ) ).toBe( row0Before );
			expect( body.get( 2 ) ).toBe( row1Before );
		} );

		it( 'preserves Y.Map identity when a row is inserted in the middle', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A3', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row0Before = body.get( 0 ) as Y.Map< unknown >;
			const row1Before = body.get( 1 ) as Y.Map< unknown >;

			// Insert a new row in the middle.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A3', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( body.length ).toBe( 3 );

			const bodyJson = body.toJSON() as {
				cells: { content: string }[];
			}[];
			expect( bodyJson[ 0 ].cells[ 0 ].content ).toBe( 'A1' );
			expect( bodyJson[ 1 ].cells[ 0 ].content ).toBe( 'A2' );
			expect( bodyJson[ 2 ].cells[ 0 ].content ).toBe( 'A3' );

			// Original rows should be preserved.
			expect( body.get( 0 ) ).toBe( row0Before );
			expect( body.get( 2 ) ).toBe( row1Before );
		} );

		it( 'preserves Y.Map identity when a row is deleted from the end', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A3', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row0Before = body.get( 0 ) as Y.Map< unknown >;
			const row1Before = body.get( 1 ) as Y.Map< unknown >;

			// Delete the last row.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( body.length ).toBe( 2 );

			const bodyJson = body.toJSON() as {
				cells: { content: string }[];
			}[];
			expect( bodyJson[ 0 ].cells[ 0 ].content ).toBe( 'A1' );
			expect( bodyJson[ 1 ].cells[ 0 ].content ).toBe( 'A2' );

			// Remaining rows should be the same Y.Map objects.
			expect( body.get( 0 ) ).toBe( row0Before );
			expect( body.get( 1 ) ).toBe( row1Before );
		} );

		it( 'updates all elements in-place when every row changes', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'A1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'A2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row0Before = body.get( 0 ) as Y.Map< unknown >;
			const row1Before = body.get( 1 ) as Y.Map< unknown >;

			// Replace all row contents.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'X1', tag: 'td' } ],
							},
							{
								cells: [ { content: 'X2', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( body.length ).toBe( 2 );

			const bodyJson = body.toJSON() as {
				cells: { content: string }[];
			}[];
			expect( bodyJson[ 0 ].cells[ 0 ].content ).toBe( 'X1' );
			expect( bodyJson[ 1 ].cells[ 0 ].content ).toBe( 'X2' );

			// Y.Map objects should be updated in-place, not recreated.
			expect( body.get( 0 ) ).toBe( row0Before );
			expect( body.get( 1 ) ).toBe( row1Before );
		} );

		it( 'migrates plain array to Y.Array on first update', () => {
			// Manually set up a block with a plain array body (old format).
			const block = new Y.Map() as unknown as YBlock;
			block.set( 'name' as any, 'core/table' );
			block.set( 'clientId' as any, 'table-migration' );
			block.set( 'innerBlocks' as any, new Y.Array() );

			const attrs = new Y.Map();
			attrs.set( 'hasFixedLayout', true );
			// Store body as a plain array (pre-migration format).
			attrs.set( 'body', [
				{ cells: [ { content: 'old', tag: 'td' } ] },
			] );
			block.set( 'attributes' as any, attrs );

			doc.transact( () => {
				yblocks.push( [ block ] );
			} );

			// The body is currently a plain array.
			expect( attrs.get( 'body' ) ).not.toBeInstanceOf( Y.Array );

			// Now merge blocks, which should trigger migration.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						hasFixedLayout: true,
						body: [
							{
								cells: [ { content: 'migrated', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			// After migration, body should be a Y.Array.
			const bodyAfter = attrs.get( 'body' );
			expect( bodyAfter ).toBeInstanceOf( Y.Array );

			const bodyJson = ( bodyAfter as Y.Array< unknown > ).toJSON() as {
				cells: { content: string }[];
			}[];
			expect( bodyJson[ 0 ].cells[ 0 ].content ).toBe( 'migrated' );
		} );

		it( 'preserves non-rich-text cell properties alongside Y.Text content', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{
										content: 'Header',
										tag: 'th',
										scope: 'col',
										align: 'center',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row = body.get( 0 ) as Y.Map< unknown >;
			const cells = row.get( 'cells' ) as Y.Array< unknown >;
			const cell = cells.get( 0 ) as Y.Map< unknown >;

			// Rich-text content should be Y.Text.
			const content = cell.get( 'content' ) as Y.Text;
			expect( content ).toBeInstanceOf( Y.Text );
			expect( content.toString() ).toBe( 'Header' );

			// Plain string properties should be stored as-is.
			expect( cell.get( 'tag' ) ).toBe( 'th' );
			expect( cell.get( 'scope' ) ).toBe( 'col' );
			expect( cell.get( 'align' ) ).toBe( 'center' );

			// Update only the content, verify other properties remain.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{
										content: 'Updated Header',
										tag: 'th',
										scope: 'col',
										align: 'center',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const cellAfter = (
				(
					( attrs.get( 'body' ) as Y.Array< unknown > ).get(
						0
					) as Y.Map< unknown >
				 ).get( 'cells' ) as Y.Array< unknown >
			 ).get( 0 ) as Y.Map< unknown >;

			expect( ( cellAfter.get( 'content' ) as Y.Text ).toString() ).toBe(
				'Updated Header'
			);
			expect( cellAfter.get( 'tag' ) ).toBe( 'th' );
			expect( cellAfter.get( 'scope' ) ).toBe( 'col' );
			expect( cellAfter.get( 'align' ) ).toBe( 'center' );
		} );

		it( 'deletes removed properties from Y.Map cells', () => {
			const tableBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{
										content: 'Header',
										tag: 'th',
										scope: 'col',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, tableBlocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const body = attrs.get( 'body' ) as Y.Array< unknown >;
			const row = body.get( 0 ) as Y.Map< unknown >;
			const cells = row.get( 'cells' ) as Y.Array< unknown >;
			const cell = cells.get( 0 ) as Y.Map< unknown >;

			// Scope should exist initially.
			expect( cell.get( 'scope' ) ).toBe( 'col' );

			// Update without the scope property.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [
									{
										content: 'Header',
										tag: 'th',
									},
								],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const cellAfter = (
				(
					( attrs.get( 'body' ) as Y.Array< unknown > ).get(
						0
					) as Y.Map< unknown >
				 ).get( 'cells' ) as Y.Array< unknown >
			 ).get( 0 ) as Y.Map< unknown >;

			// Scope should be deleted.
			expect( cellAfter.get( 'scope' ) ).toBeUndefined();
			// Other properties should remain.
			expect( cellAfter.get( 'tag' ) ).toBe( 'th' );
			expect( ( cellAfter.get( 'content' ) as Y.Text ).toString() ).toBe(
				'Header'
			);
		} );

		it( 'rebuilds Y.Array when element is wrong type (partial migration)', () => {
			// Manually set up a block with a Y.Array whose elements are
			// plain values instead of Y.Maps (simulating a partial migration).
			const block = new Y.Map() as unknown as YBlock;
			block.set( 'name' as any, 'core/table' );
			block.set( 'clientId' as any, 'table-partial' );
			block.set( 'innerBlocks' as any, new Y.Array() );

			const attrs = new Y.Map();
			// Create a Y.Array with a plain object element (not a Y.Map).
			const bodyArray = new Y.Array();
			bodyArray.insert( 0, [
				{ cells: [ { content: 'plain', tag: 'td' } ] },
			] );
			attrs.set( 'body', bodyArray );
			block.set( 'attributes' as any, attrs );

			doc.transact( () => {
				yblocks.push( [ block ] );
			} );

			// The element should be a plain object, not a Y.Map.
			expect( bodyArray.get( 0 ) ).not.toBeInstanceOf( Y.Map );

			// Merge, which should detect the wrong type and rebuild.
			const updatedBlocks: Block[] = [
				{
					name: 'core/table',
					attributes: {
						body: [
							{
								cells: [ { content: 'rebuilt', tag: 'td' } ],
							},
						],
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const bodyAfter = attrs.get( 'body' ) as Y.Array< unknown >;
			expect( bodyAfter ).toBeInstanceOf( Y.Array );

			// After rebuild, elements should be proper Y.Maps.
			const row = bodyAfter.get( 0 );
			expect( row ).toBeInstanceOf( Y.Map );

			const cells = ( row as Y.Map< unknown > ).get(
				'cells'
			) as Y.Array< unknown >;
			const cell = cells.get( 0 ) as Y.Map< unknown >;
			expect( cell ).toBeInstanceOf( Y.Map );
			expect( ( cell.get( 'content' ) as Y.Text ).toString() ).toBe(
				'rebuilt'
			);
		} );
	} );

	describe( 'object+query attributes', () => {
		it( 'creates Y.Map for object+query attributes with Y.Text sub-values', () => {
			const blocks: Block[] = [
				{
					name: 'core/test-object-query',
					attributes: {
						metadata: {
							title: 'Hello',
							value: 'world',
						},
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const metadata = attrs.get( 'metadata' );

			// Should be a Y.Map, not a plain object.
			expect( metadata ).toBeInstanceOf( Y.Map );

			const metadataMap = metadata as Y.Map< unknown >;

			// title is rich-text, so it should be Y.Text.
			expect( metadataMap.get( 'title' ) ).toBeInstanceOf( Y.Text );
			expect( ( metadataMap.get( 'title' ) as Y.Text ).toString() ).toBe(
				'Hello'
			);

			// value is a plain string, so it should remain a string.
			expect( metadataMap.get( 'value' ) ).toBe( 'world' );
		} );

		it( 'merges object+query attribute in-place preserving Y.Map identity', () => {
			const blocks: Block[] = [
				{
					name: 'core/test-object-query',
					attributes: {
						metadata: {
							title: 'Original',
							value: 'v1',
						},
					},
					innerBlocks: [],
					clientId: 'obj-query-1',
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const metadataBefore = attrs.get( 'metadata' ) as Y.Map< unknown >;
			const titleBefore = metadataBefore.get( 'title' ) as Y.Text;

			// Update the metadata.
			const updatedBlocks: Block[] = [
				{
					name: 'core/test-object-query',
					attributes: {
						metadata: {
							title: 'Updated',
							value: 'v2',
						},
					},
					innerBlocks: [],
					clientId: 'obj-query-1',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const metadataAfter = attrs.get( 'metadata' ) as Y.Map< unknown >;

			// The Y.Map should be the same object (in-place merge).
			expect( metadataAfter ).toBe( metadataBefore );

			// The Y.Text for title should be the same object (merged in-place).
			const titleAfter = metadataAfter.get( 'title' ) as Y.Text;
			expect( titleAfter ).toBe( titleBefore );
			expect( titleAfter.toString() ).toBe( 'Updated' );

			// Plain value should be updated.
			expect( metadataAfter.get( 'value' ) ).toBe( 'v2' );
		} );

		it( 'deletes removed properties from object+query Y.Map', () => {
			const blocks: Block[] = [
				{
					name: 'core/test-object-query',
					attributes: {
						metadata: {
							title: 'Keep',
							value: 'remove-me',
						},
					},
					innerBlocks: [],
					clientId: 'obj-query-2',
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const attrs = yblocks
				.get( 0 )
				.get( 'attributes' ) as YBlockAttributes;
			const metadata = attrs.get( 'metadata' ) as Y.Map< unknown >;
			expect( metadata.get( 'value' ) ).toBe( 'remove-me' );

			// Update without the value property.
			const updatedBlocks: Block[] = [
				{
					name: 'core/test-object-query',
					attributes: {
						metadata: {
							title: 'Keep',
						},
					},
					innerBlocks: [],
					clientId: 'obj-query-2',
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			expect( metadata.get( 'value' ) ).toBeUndefined();
			expect( ( metadata.get( 'title' ) as Y.Text ).toString() ).toBe(
				'Keep'
			);
		} );

		it( 'upgrades plain value to Y.Map when schema requires it', () => {
			// Manually set up a block with a plain object attribute
			// where the schema expects object+query (Y.Map).
			const block = new Y.Map() as unknown as YBlock;
			block.set( 'name' as any, 'core/test-object-query' );
			block.set( 'clientId' as any, 'obj-upgrade' );
			block.set( 'innerBlocks' as any, new Y.Array() );

			const attrs = new Y.Map();
			// Store metadata as a plain object (pre-migration).
			attrs.set( 'metadata', { title: 'plain', value: 'old' } );
			block.set( 'attributes' as any, attrs );

			doc.transact( () => {
				yblocks.push( [ block ] );
			} );

			// metadata should be a plain object currently.
			expect( attrs.get( 'metadata' ) ).not.toBeInstanceOf( Y.Map );

			// Merge, which should upgrade to Y.Map.
			const updatedBlocks: Block[] = [
				{
					name: 'core/test-object-query',
					attributes: {
						metadata: {
							title: 'upgraded',
							value: 'new',
						},
					},
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, updatedBlocks, null );

			const metadataAfter = attrs.get( 'metadata' );
			expect( metadataAfter ).toBeInstanceOf( Y.Map );

			const metadataMap = metadataAfter as Y.Map< unknown >;
			expect( metadataMap.get( 'title' ) ).toBeInstanceOf( Y.Text );
			expect( ( metadataMap.get( 'title' ) as Y.Text ).toString() ).toBe(
				'upgraded'
			);
			expect( metadataMap.get( 'value' ) ).toBe( 'new' );
		} );
	} );

	describe( 'emoji handling', () => {
		// Emoji like 😀 (U+1F600) are surrogate pairs in UTF-16 (.length === 2).
		// The CRDT sync must preserve them without corruption (no U+FFFD / '�').

		it( 'preserves emoji in initial block content', () => {
			const blocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello 😀 World' },
					innerBlocks: [],
				},
			];

			mergeCrdtBlocks( yblocks, blocks, null );

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Hello 😀 World' );
		} );

		it( 'handles inserting emoji into existing rich-text', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello 😀 World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			// Cursor after 'Hello 😀' = 6 + 2 = 8
			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 8 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Hello 😀 World' );
		} );

		it( 'handles deleting emoji from rich-text', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello 😀 World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'Hello  World' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			// Cursor at position 6 (after 'Hello ', emoji was deleted)
			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 6 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'Hello  World' );
		} );

		it( 'handles typing after emoji in rich-text', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'a😀b' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: 'a😀xb' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			// Cursor after 'a😀x' = 1 + 2 + 1 = 4
			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 4 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( 'a😀xb' );
		} );

		it( 'handles multiple emoji in rich-text updates', () => {
			const initialBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: '😀🎉🚀' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			mergeCrdtBlocks( yblocks, initialBlocks, null );

			// Insert ' hello ' between first and second emoji
			const updatedBlocks: Block[] = [
				{
					name: 'core/paragraph',
					attributes: { content: '😀 hello 🎉🚀' },
					innerBlocks: [],
					clientId: 'block-1',
				},
			];

			// Cursor after '😀 hello ' = 2 + 7 = 9
			mergeCrdtBlocks(
				yblocks,
				updatedBlocks,
				createCursorSelection( 9 )
			);

			const block = yblocks.get( 0 );
			const content = (
				block.get( 'attributes' ) as YBlockAttributes
			 ).get( 'content' ) as Y.Text;
			expect( content.toString() ).toBe( '😀 hello 🎉🚀' );
		} );
	} );

	describe( 'mergeRichTextUpdate - emoji handling', () => {
		it( 'preserves emoji when appending text', () => {
			const yText = doc.getText( 'test' );
			yText.insert( 0, '😀' );

			mergeRichTextUpdate( yText, '😀x' );

			expect( yText.toString() ).toBe( '😀x' );
		} );

		it( 'preserves emoji when inserting before emoji', () => {
			const yText = doc.getText( 'test' );
			yText.insert( 0, '😀' );

			mergeRichTextUpdate( yText, 'x😀' );

			expect( yText.toString() ).toBe( 'x😀' );
		} );

		it( 'preserves emoji when replacing text around emoji', () => {
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'a😀b' );

			mergeRichTextUpdate( yText, 'a😀c', asHtmlStringIndex( 4 ) );

			expect( yText.toString() ).toBe( 'a😀c' );
		} );

		it( 'handles inserting emoji into plain text', () => {
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'ab' );

			mergeRichTextUpdate( yText, 'a😀b', asHtmlStringIndex( 3 ) );

			expect( yText.toString() ).toBe( 'a😀b' );
		} );

		it( 'handles deleting emoji', () => {
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'a😀b' );

			mergeRichTextUpdate( yText, 'ab', asHtmlStringIndex( 1 ) );

			expect( yText.toString() ).toBe( 'ab' );
		} );

		it( 'handles text with multiple emoji', () => {
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'Hello 😀 World 🎉' );

			mergeRichTextUpdate(
				yText,
				'Hello 😀 Beautiful World 🎉',
				asHtmlStringIndex( 19 )
			);

			expect( yText.toString() ).toBe( 'Hello 😀 Beautiful World 🎉' );
		} );

		it( 'handles compound emoji (flag emoji)', () => {
			// Flag emoji like 🏳️‍🌈 are compound and has .length === 6 in JavaScript
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'a🏳️‍🌈b' );

			mergeRichTextUpdate( yText, 'a🏳️‍🌈xb', asHtmlStringIndex( 7 ) );

			expect( yText.toString() ).toBe( 'a🏳️‍🌈xb' );
		} );

		it( 'handles emoji with skin tone modifier', () => {
			// 👋🏽 is U+1F44B U+1F3FD (wave + medium skin tone), .length === 4
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'Hi 👋🏽' );

			mergeRichTextUpdate( yText, 'Hi 👋🏽!', asHtmlStringIndex( 6 ) );

			expect( yText.toString() ).toBe( 'Hi 👋🏽!' );
		} );

		it( 'keeps peers in sync when replacing a happy face with a neutral face', () => {
			const docA = new Y.Doc();
			const docB = new Y.Doc();
			const textA = docA.getText( 'content' );
			textA.insert( 0, 'a 😀 b' );
			Y.applyUpdate( docB, Y.encodeStateAsUpdate( docA ) );
			mergeRichTextUpdate( textA, 'a 😐 b' );
			Y.applyUpdate( docB, Y.encodeStateAsUpdate( docA ) );
			expect( textA.toString() ).toBe( 'a 😐 b' );
			expect( docB.getText( 'content' ).toString() ).toBe( 'a 😐 b' );
		} );

		it( 'keeps peers in sync when concurrently formatting text containing emoji', () => {
			const docA = new Y.Doc();
			const docB = new Y.Doc();
			const textA = docA.getText( 'content' );
			const textB = docB.getText( 'content' );

			textA.insert( 0, 'the 😀 quick brown fox' );
			Y.applyUpdate( docB, Y.encodeStateAsUpdate( docA ) );

			// Peer A wraps "quick" in strong
			mergeRichTextUpdate(
				textA,
				'the 😀 <strong>quick</strong> brown fox'
			);

			// Peer B wraps "😀 quick" in em
			mergeRichTextUpdate( textB, 'the <em>😀 quick</em> brown fox' );

			// Synchronize peers
			Y.applyUpdate( docA, Y.encodeStateAsUpdate( docB ) );
			Y.applyUpdate( docB, Y.encodeStateAsUpdate( docA ) );

			expect( textA.toString() ).toBe( textB.toString() );
			// Emojis and tags must not be corrupted
			expect( textA.toString() ).toContain( '😀' );
			expect( textA.toString() ).not.toContain( '\uFFFD' );
		} );
	} );

	describe( 'mergeRichTextUpdate - concurrent formatting on overlapping text', () => {
		it( 'does not interleave or garble tags when peers format overlapping text', () => {
			const peerADoc = new Y.Doc();
			const peerBDoc = new Y.Doc();

			const textA = peerADoc.getText( 'content' );
			const textB = peerBDoc.getText( 'content' );

			const base = 'the quick brown fox';
			textA.insert( 0, base );
			Y.applyUpdate( peerBDoc, Y.encodeStateAsUpdate( peerADoc ) );

			// Peer A wraps "quick" in strong
			mergeRichTextUpdate(
				textA,
				'the <strong data-test="strong">quick</strong> brown fox'
			);

			// Peer B wraps "ick brown" in a link
			mergeRichTextUpdate(
				textB,
				'the qu<a href="https://example.com">ick brown</a> fox'
			);

			// Synchronize the two peers
			const updateA = Y.encodeStateAsUpdate( peerADoc );
			const updateB = Y.encodeStateAsUpdate( peerBDoc );
			Y.applyUpdate( peerADoc, updateB );
			Y.applyUpdate( peerBDoc, updateA );

			expect( textA.toString() ).toBe( textB.toString() );
			const merged = textA.toString();
			// Tags should not interleave (e.g. `<str<a` or `<a<strong` or broken attributes)
			expect( merged ).not.toMatch( /<[^>]*<|>[^<]*>/ );
		} );

		it( 'prevents tag shredding when attributes share substrings with formatted text (href collision)', () => {
			const peerADoc = new Y.Doc();
			const peerBDoc = new Y.Doc();

			const textA = peerADoc.getText( 'content' );
			const textB = peerBDoc.getText( 'content' );

			const base = 'the href brown fox';
			textA.insert( 0, base );
			Y.applyUpdate( peerBDoc, Y.encodeStateAsUpdate( peerADoc ) );

			// Peer A bolds "href"
			mergeRichTextUpdate( textA, 'the <strong>href</strong> brown fox' );

			// Peer B links "href brown"
			mergeRichTextUpdate(
				textB,
				'the <a href="https://example.com/">href brown</a> fox'
			);

			// Synchronize the two peers
			const updateA = Y.encodeStateAsUpdate( peerADoc );
			const updateB = Y.encodeStateAsUpdate( peerBDoc );
			Y.applyUpdate( peerADoc, updateB );
			Y.applyUpdate( peerBDoc, updateA );

			expect( textA.toString() ).toBe( textB.toString() );
			const merged = textA.toString();

			// Tags should be atomic and never shredded (e.g. `<a href</strong>="..."`)
			expect( merged ).not.toContain( '<a href</strong>' );
			expect( merged ).toContain( '<a href="https://example.com/">' );
			expect( merged ).toContain( '<strong>' );
			expect( merged ).toContain( '</strong>' );
			expect( merged ).toContain( '</a>' );
			expect( merged ).not.toMatch( /<[^>]*<|>[^<]*>/ );
		} );

		it( 'handles attributes containing angle brackets inside quotes atomically', () => {
			const peerADoc = new Y.Doc();
			const peerBDoc = new Y.Doc();

			const textA = peerADoc.getText( 'content' );
			const textB = peerBDoc.getText( 'content' );

			const base = 'the quick brown fox';
			textA.insert( 0, base );
			Y.applyUpdate( peerBDoc, Y.encodeStateAsUpdate( peerADoc ) );

			// Peer A inserts tag with angle bracket inside quote
			mergeRichTextUpdate(
				textA,
				'the <span title="a > b">quick</span> brown fox'
			);

			// Peer B adds emphasis to "quick brown"
			mergeRichTextUpdate( textB, 'the <em>quick brown</em> fox' );

			const updateA = Y.encodeStateAsUpdate( peerADoc );
			const updateB = Y.encodeStateAsUpdate( peerBDoc );
			Y.applyUpdate( peerADoc, updateB );
			Y.applyUpdate( peerBDoc, updateA );

			expect( textA.toString() ).toBe( textB.toString() );
			const merged = textA.toString();

			expect( merged ).toContain( '<span title="a > b">' );
			expect( merged ).toContain( '</span>' );
			expect( merged ).toContain( '<em>' );
			expect( [
				'the <span title="a > b"><em>quick</span> brown</em> fox',
				'the <em><span title="a > b">quick</span> brown</em> fox',
			] ).toContain( merged );
		} );

		it( 'keeps both changes when two peers change different attributes of the same link', () => {
			const peerADoc = new Y.Doc();
			const peerBDoc = new Y.Doc();
			const textA = peerADoc.getText( 'content' );
			const textB = peerBDoc.getText( 'content' );
			textA.insert(
				0,
				'see <a href="https://old.example/">the docs</a> now'
			);
			Y.applyUpdate( peerBDoc, Y.encodeStateAsUpdate( peerADoc ) );
			// Peer A changes the link URL.
			mergeRichTextUpdate(
				textA,
				'see <a href="https://new.example/">the docs</a> now'
			);
			// Peer B sets the same link to open in a new tab.
			mergeRichTextUpdate(
				textB,
				'see <a href="https://old.example/" target="_blank" rel="noreferrer noopener">the docs</a> now'
			);
			// Synchronize the two peers
			const updateA = Y.encodeStateAsUpdate( peerADoc );
			const updateB = Y.encodeStateAsUpdate( peerBDoc );
			Y.applyUpdate( peerADoc, updateB );
			Y.applyUpdate( peerBDoc, updateA );
			expect( textA.toString() ).toBe( textB.toString() );
			expect( textA.toString() ).toBe(
				'see <a href="https://new.example/" target="_blank" rel="noreferrer noopener">the docs</a> now'
			);
		} );
	} );

	describe( 'mergeRichTextUpdate - rapid typing', () => {
		it( 'appends repeated text one character at a time with cursor hints', () => {
			const text =
				'987654321098765432109876543210987654321098765432109876543210';
			const yText = doc.getText( 'test' );
			yText.insert( 0, 'p1' );

			for ( let i = 1; i <= text.length; i++ ) {
				const value = `p1${ text.slice( 0, i ) }`;
				mergeRichTextUpdate(
					yText,
					value,
					asHtmlStringIndex( value.length )
				);
			}

			expect( yText.toString() ).toBe( `p1${ text }` );
		} );
	} );

	describe( 'supplementary plane characters (non-emoji)', () => {
		// Characters above U+FFFF are stored as surrogate pairs in UTF-16,
		// so .length === 2 per character. The diff library v8 counts them
		// as 1 grapheme cluster, causing the same mismatch as emoji.

		describe( 'mergeCrdtBlocks', () => {
			it( 'handles CJK Extension B characters (rare kanji)', () => {
				// 𠮷 (U+20BB7) is a real character used in Japanese names.
				// Surrogate pair: .length === 2.
				const initialBlocks: Block[] = [
					{
						name: 'core/paragraph',
						attributes: { content: '𠮷野家' },
						innerBlocks: [],
						clientId: 'block-1',
					},
				];

				mergeCrdtBlocks( yblocks, initialBlocks, null );

				const updatedBlocks: Block[] = [
					{
						name: 'core/paragraph',
						attributes: { content: '𠮷野家は美味しい' },
						innerBlocks: [],
						clientId: 'block-1',
					},
				];

				// Cursor after '𠮷野家は美味しい' = 2+1+1+1+1+1+1+1 = 9
				mergeCrdtBlocks(
					yblocks,
					updatedBlocks,
					createCursorSelection( 9 )
				);

				const block = yblocks.get( 0 );
				const content = (
					block.get( 'attributes' ) as YBlockAttributes
				 ).get( 'content' ) as Y.Text;
				expect( content.toString() ).toBe( '𠮷野家は美味しい' );
			} );

			it( 'handles mathematical symbols from supplementary plane', () => {
				// 𝐀 (U+1D400) — .length === 2
				const initialBlocks: Block[] = [
					{
						name: 'core/paragraph',
						attributes: { content: 'Let 𝐀 be' },
						innerBlocks: [],
						clientId: 'block-1',
					},
				];

				mergeCrdtBlocks( yblocks, initialBlocks, null );

				const updatedBlocks: Block[] = [
					{
						name: 'core/paragraph',
						attributes: { content: 'Let 𝐀 be a matrix' },
						innerBlocks: [],
						clientId: 'block-1',
					},
				];

				mergeCrdtBlocks(
					yblocks,
					updatedBlocks,
					createCursorSelection( 18 )
				);

				const block = yblocks.get( 0 );
				const content = (
					block.get( 'attributes' ) as YBlockAttributes
				 ).get( 'content' ) as Y.Text;
				expect( content.toString() ).toBe( 'Let 𝐀 be a matrix' );
			} );
		} );

		describe( 'mergeRichTextUpdate', () => {
			it( 'preserves CJK Extension B characters when appending', () => {
				const yText = doc.getText( 'test' );
				yText.insert( 0, '𠮷' );

				mergeRichTextUpdate( yText, '𠮷x' );

				expect( yText.toString() ).toBe( '𠮷x' );
			} );

			it( 'handles inserting after CJK Extension B character', () => {
				const yText = doc.getText( 'test' );
				yText.insert( 0, 'a𠮷b' );

				mergeRichTextUpdate( yText, 'a𠮷xb', asHtmlStringIndex( 4 ) );

				expect( yText.toString() ).toBe( 'a𠮷xb' );
			} );

			it( 'handles mathematical symbols from supplementary plane', () => {
				// 𝐀 (U+1D400) — .length === 2
				const yText = doc.getText( 'test' );
				yText.insert( 0, 'a𝐀b' );

				mergeRichTextUpdate( yText, 'a𝐀xb', asHtmlStringIndex( 4 ) );

				expect( yText.toString() ).toBe( 'a𝐀xb' );
			} );

			it( 'handles mixed surrogate pairs and BMP text', () => {
				// 𠮷 (CJK Ext B) + 😀 (emoji) — both surrogate pairs
				const yText = doc.getText( 'test' );
				yText.insert( 0, '𠮷😀' );

				mergeRichTextUpdate( yText, '𠮷😀!' );

				expect( yText.toString() ).toBe( '𠮷😀!' );
			} );

			it( 'handles musical symbols (supplementary plane)', () => {
				// 𝄞 (U+1D11E, Musical Symbol G Clef) — .length === 2
				const yText = doc.getText( 'test' );
				yText.insert( 0, 'a𝄞b' );

				mergeRichTextUpdate( yText, 'a𝄞xb', asHtmlStringIndex( 4 ) );

				expect( yText.toString() ).toBe( 'a𝄞xb' );
			} );
		} );
	} );
} );

describe( 'getCachedRichTextData', () => {
	let spy: ReturnType< typeof vi.spyOn >;

	beforeEach( () => {
		spy = vi.spyOn( RichTextData, 'fromHTMLString' );
	} );

	afterEach( () => {
		spy.mockRestore();
	} );

	it( 'does not call fromHTMLString again for the same HTML string', () => {
		getCachedRichTextData( '<strong>cached-hit</strong>' );
		getCachedRichTextData( '<strong>cached-hit</strong>' );

		expect( spy ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'calls fromHTMLString for each unique HTML string', () => {
		getCachedRichTextData( '<strong>cached-miss-a</strong>' );
		getCachedRichTextData( '<em>cached-miss-b</em>' );

		expect( spy ).toHaveBeenCalledTimes( 2 );
	} );

	it( 'calls fromHTMLString again for an evicted entry', () => {
		const cacheSize = 10;
		const getCachedValue = createRichTextDataCache( cacheSize );

		const firstString = 'eviction-test-first';

		getCachedValue( firstString );

		for ( let i = 1; i < cacheSize; i++ ) {
			getCachedValue( `eviction-test-${ i }` );
		}

		// This should push firstString out of the cache.
		getCachedValue( 'eviction-test-overflow' );

		spy.mockClear();

		// firstString was evicted, so fromHTMLString should be called again.
		getCachedValue( firstString );
		expect( spy ).toHaveBeenCalledTimes( 1 );

		// The overflow entry is still cached, so fromHTMLString should not be called.
		getCachedValue( 'eviction-test-overflow' );
		expect( spy ).toHaveBeenCalledTimes( 1 );
	} );

	describe( 'serialization', () => {
		const htmlInputs = [
			'',
			'plain text',
			'<strong>bold</strong>',
			'<em><strong>nested</strong> formats</em>',
			'<strong>over<em>lap</strong>ping</em>',
			'<a href="https://example.com" title="t">link</a>',
			'<a title="t" href="https://example.com">link</a>',
			'line<br>break',
			'line<br/>break',
			'&amp; &lt; &gt; &quot; &#39; &nbsp; " \' <',
			'&eacute;&#233;é 😀',
			'  leading and trailing  ',
			'<span class="b a" data-x="1">span</span>',
			'<!-- comment -->text',
			'<img src="https://example.com/a.png" alt="">',
			'<strong></strong>',
			'<code>&lt;code&gt;</code>',
		];

		it.each( htmlInputs )(
			'keeps the serialization of %j on the cached value',
			( html ) => {
				const getCachedValue = createRichTextDataCache( 50 );
				const value = getCachedValue( html );

				expect( value.originalHTML ).toBe(
					RichTextData.fromHTMLString( html ).toHTMLString()
				);
			}
		);

		it.each( htmlInputs )(
			'serializes %j the same as a freshly parsed value',
			( html ) => {
				const getCachedValue = createRichTextDataCache( 50 );
				const fresh = RichTextData.fromHTMLString( html );

				expect( getCachedValue( html ).toHTMLString() ).toBe(
					fresh.toHTMLString()
				);
				expect( String( getCachedValue( html ) ) ).toBe(
					String( fresh )
				);
			}
		);
	} );
} );
