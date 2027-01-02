import { describe, expect, it } from 'vitest';
import type { Block } from '@wordpress/blocks';
import { areBlocksDirty, haveNotes } from '../are-blocks-dirty';

describe( 'areBlocksDirty', () => {
	it( 'should be clean if the blocks are the same', () => {
		expect(
			areBlocksDirty(
				[
					{ name: 'core/paragraph', content: 'I am not dirty.' },
				] as unknown as Block[],
				[
					{ name: 'core/paragraph', content: 'I am not dirty.' },
				] as unknown as Block[]
			)
		).toBe( false );
	} );

	it( `should be dirty if the blocks' attributes are different`, () => {
		expect(
			areBlocksDirty(
				[
					{ name: 'core/paragraph', content: 'I am not dirty.' },
				] as unknown as Block[],
				[
					{ name: 'core/paragraph', content: 'I am actually dirty.' },
				] as unknown as Block[]
			)
		).toBe( true );
	} );

	it( `should be dirty if the blocks' attributes don't match`, () => {
		expect(
			areBlocksDirty(
				[ { name: 'core/paragraph' }, { dropCap: false } ] as Block[],
				[
					{ name: 'core/paragraph' },
					{ content: 'I am actually dirty.' },
				] as Block[]
			)
		).toBe( true );
	} );

	it( `should be dirty if the blocks' inner blocks are dirty`, () => {
		expect(
			areBlocksDirty(
				[
					{
						name: 'core/social-links',
						innerBlocks: [
							{
								name: 'core/social-link',
								url: 'www.wordpress.org',
							},
						],
					},
				] as unknown as Block[],
				[
					{
						name: 'core/social-links',
						innerBlocks: [
							{
								name: 'core/social-link',
								service: 'wordpress',
								url: 'www.wordpress.org',
							},
							{
								name: 'core/social-link',
								service: 'wordpress',
								url: 'make.wordpress.org',
							},
						],
					},
				] as unknown as Block[]
			)
		).toBe( true );
	} );

	describe( 'Controlled Page List block specific exceptions', () => {
		it( 'should be clean if only page list inner blocks have changed', () => {
			expect(
				areBlocksDirty(
					[
						{ name: 'core/paragraph' },
						{
							name: 'core/page-list',
							innerBlocks: [],
						},
					] as unknown as Block[],
					[
						{ name: 'core/paragraph' },
						{
							name: 'core/page-list',
							innerBlocks: [ { name: 'core/page-list-item' } ],
						},
					] as Block[]
				)
			).toBe( false );
		} );

		it( 'should be dirty if other blocks have changed alongside page list inner blocks', () => {
			expect(
				areBlocksDirty(
					[
						{
							name: 'core/paragraph',
							content: 'This is some text',
						},
						{
							name: 'core/page-list',
							innerBlocks: [],
						},
					] as unknown as Block[],
					[
						{
							name: 'core/paragraph',
							content: 'This is some text that has changed',
						},
						{
							name: 'core/page-list',
							innerBlocks: [ { name: 'core/page-list-item' } ],
						},
					] as Block[]
				)
			).toBe( true );
		} );
	} );

	describe( 'Notes and suggestions', () => {
		const link = ( attributes: Record< string, unknown > ) =>
			[
				{
					name: 'core/navigation-submenu',
					attributes: {},
					innerBlocks: [
						{
							name: 'core/navigation-link',
							attributes,
							innerBlocks: [],
						},
					],
				},
			] as unknown as Block[];
		const pending = link( {
			label: 'About',
			metadata: { noteId: 1, suggestion: { type: 'pending-attributes' } },
		} );

		it( 'should be clean if only a note or a suggestion was added or removed', () => {
			const plain = link( { label: 'About' } );
			expect( areBlocksDirty( plain, pending ) ).toBe( false );
			expect( areBlocksDirty( pending, plain ) ).toBe( false );
			expect(
				areBlocksDirty(
					pending,
					link( { label: 'About', metadata: undefined } )
				)
			).toBe( false );
		} );

		it( 'should be dirty if anything else changed', () => {
			expect( areBlocksDirty( pending, link( { label: 'Us' } ) ) ).toBe(
				true
			);
			expect(
				areBlocksDirty(
					pending,
					link( { label: 'About', metadata: { name: 'Us' } } )
				)
			).toBe( true );
		} );

		it( 'should find a note or a suggestion on an inner block', () => {
			expect( haveNotes( pending ) ).toBe( true );
			expect( haveNotes( link( { metadata: { noteId: [ 1 ] } } ) ) ).toBe(
				true
			);
			expect( haveNotes( link( { metadata: { name: 'Us' } } ) ) ).toBe(
				false
			);
		} );
	} );
} );
