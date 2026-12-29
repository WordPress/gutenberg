import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
	type BlockConfiguration,
	createBlock,
	parse,
	registerBlockType,
	serialize,
	switchToBlockType,
	unregisterBlockType,
} from '@wordpress/blocks';
import type { RichTextData } from '@wordpress/rich-text';
import * as code from '../';
import type { CodeAttributes } from '../types';
import * as paragraph from '../../paragraph';
import type { ParagraphAttributes } from '../../paragraph/types';

describe( 'core/code transforms', () => {
	beforeAll( () => {
		registerBlockType(
			{
				...code.metadata,
				name: code.name,
			} as BlockConfiguration< CodeAttributes >,
			code.settings
		);
		registerBlockType(
			{
				...paragraph.metadata,
				name: paragraph.name,
			} as BlockConfiguration< ParagraphAttributes >,
			paragraph.settings
		);
	} );

	afterAll( () => {
		unregisterBlockType( code.name );
		unregisterBlockType( paragraph.name );
	} );

	describe( 'from core/paragraph', () => {
		it( 'strips a single wrapping <code> tag', () => {
			const [ paragraphBlock ] = parse(
				'<!-- wp:paragraph -->\n<p><code>Hello World</code></p>\n<!-- /wp:paragraph -->'
			);

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect( codeBlock.name ).toBe( 'core/code' );
			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( 'Hello World' );
			expect( serialize( codeBlock ) ).toBe(
				'<!-- wp:code -->\n<pre class="wp-block-code"><code>Hello World</code></pre>\n<!-- /wp:code -->'
			);
		} );

		it( 'strips a wrapping <code> tag surrounded only by whitespace', () => {
			const [ paragraphBlock ] = parse(
				'<!-- wp:paragraph -->\n<p>\n\t<code>Hello World</code>\n</p>\n<!-- /wp:paragraph -->'
			);

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( 'Hello World' );
		} );

		it( 'preserves escaped HTML entities inside a wrapping <code> tag', () => {
			const [ paragraphBlock ] = parse(
				'<!-- wp:paragraph -->\n<p><code>&lt;div&gt;Hi&lt;/div&gt;</code></p>\n<!-- /wp:paragraph -->'
			);

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( '&lt;div>Hi&lt;/div>' );
			expect( serialize( codeBlock ) ).toBe(
				'<!-- wp:code -->\n<pre class="wp-block-code"><code>&lt;div>Hi&lt;/div></code></pre>\n<!-- /wp:code -->'
			);
		} );

		it( 'strips a wrapping <code> tag with attributes', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: '<code class="language-js">const x = 1;</code>',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( 'const x = 1;' );
		} );

		it( 'strips an empty wrapping <code> tag', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: '<code></code>',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( '' );
		} );

		it( 'strips only the outer <code> tag when nested', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: '<code><code>Hello World</code></code>',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( '<code>Hello World</code>' );
		} );

		it( 'preserves inner formatting inside a wrapping <code> tag', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: '<code>Hello <strong>World</strong></code>',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( 'Hello <strong>World</strong>' );
		} );

		it( 'keeps inline <code> tags when mixed with text', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: 'Use <code>foo</code> here',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( 'Use <code>foo</code> here' );
		} );

		it( 'keeps multiple sibling <code> tags', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: '<code>foo</code> and <code>bar</code>',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( '<code>foo</code> and <code>bar</code>' );
		} );

		it( 'preserves plain text paragraphs unchanged', () => {
			const paragraphBlock = createBlock( 'core/paragraph', {
				content: 'Hello World',
			} );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( 'Hello World' );
		} );

		it( 'preserves empty content', () => {
			const paragraphBlock = createBlock( 'core/paragraph' );

			const [ codeBlock ] = switchToBlockType(
				paragraphBlock,
				'core/code'
			)!;

			expect(
				( codeBlock.attributes.content as RichTextData ).toString()
			).toBe( '' );
		} );
	} );
} );
