import { beforeAll, describe, expect, it } from 'vitest';
import { store as blockEditorStore } from '@wordpress/block-editor';
import postDataBindings from '../post-data';
import type { BindingSelect } from '../types';

describe( 'post-data bindings', () => {
	describe( 'getValues', () => {
		describe( 'for regular blocks using block context', () => {
			let select: BindingSelect;
			beforeAll( () => {
				select = ( ( store: unknown ) => {
					if ( store === blockEditorStore ) {
						return {
							getBlockName: ( clientId: string ) =>
								clientId === '123abc456'
									? 'core/post-date'
									: undefined,
							getBlockAttributes: () => ( {} ),
						};
					}
					return {
						getEditedEntityRecord: (
							kind: string,
							name: string,
							recordId: number
						) =>
							name === 'post' && recordId === 123
								? {
										date: '2024-03-02 00:00:00',
										modified: '2025-06-07 00:00:00',
										link: 'https://example.com/post',
										unknown: 'Unknown field value',
									}
								: false,
					};
				} ) as unknown as BindingSelect;
			} );

			it( 'should return entity field values when they exist, and field name for unknown fields', () => {
				const values = postDataBindings.getValues( {
					select,
					context: { postId: 123, postType: 'post' },
					bindings: {
						datetime: {
							source: 'core/post-date',
							args: { field: 'date' },
						},
						modified: {
							source: 'core/post-date',
							args: { field: 'modified' },
						},
						url: {
							source: 'core/post-date',
							args: { field: 'link' },
						},
						content: {
							source: 'core/post-date',
							args: { field: 'unknown' },
						},
					},
					clientId: '123abc456',
				} );

				expect( values ).toStrictEqual( {
					datetime: '2024-03-02 00:00:00',
					modified: '2025-06-07 00:00:00',
					url: 'https://example.com/post',
					content: 'unknown',
				} );
			} );

			it( 'should fall back to field labels when entity value does not exist, and to field name for unknown fields', () => {
				const values = postDataBindings.getValues( {
					select,
					context: { postId: 456, postType: 'post' },
					bindings: {
						datetime: {
							source: 'core/post-date',
							args: { field: 'date' },
						},
						modified: {
							source: 'core/post-date',
							args: { field: 'modified' },
						},
						url: {
							source: 'core/post-date',
							args: { field: 'link' },
						},
						content: {
							source: 'core/post-date',
							args: { field: 'unknown' },
						},
					},
					clientId: '123abc456',
				} );

				expect( values ).toStrictEqual( {
					datetime: 'Post Date',
					modified: 'Post Modified Date',
					url: 'Post Link',
					content: 'unknown',
				} );
			} );
		} );

		describe( 'for navigation blocks using block attributes', () => {
			it( 'should use block attributes instead of context', () => {
				const select = ( ( store: unknown ) => {
					if ( store === blockEditorStore ) {
						return {
							getBlockName: () => 'core/navigation-link',
							getBlockAttributes: () => ( {
								id: 456,
								type: 'page',
							} ),
						};
					}
					return {
						getEditedEntityRecord: (
							_kind: string,
							type: string,
							id: number
						) => {
							if ( type !== 'page' || id !== 456 ) {
								return {};
							}
							return {
								link: 'https://example.com/page',
							};
						},
					};
				} ) as unknown as BindingSelect;

				const values = postDataBindings.getValues( {
					select,
					context: { postId: 123, postType: 'post' },
					bindings: {
						url: {
							source: 'core/post-date',
							args: { field: 'link' },
						},
					},
					clientId: '123abc456',
				} );

				expect( values.url ).toBe( 'https://example.com/page' );
			} );
		} );
	} );

	describe( 'getFieldsList', () => {
		it( 'should return the list of available post data fields when the Date block is selected, and postId and postType are provided via context', () => {
			const select = ( () => ( {
				getSelectedBlock: () => ( {
					name: 'core/post-date',
				} ),
			} ) ) as unknown as BindingSelect;

			const fields = postDataBindings.getFieldsList( {
				context: { postId: 123, postType: 'post' },
				select,
			} );

			expect( fields ).toEqual( [
				{
					label: 'Post Date',
					args: { field: 'date' },
					type: 'string',
				},
				{
					label: 'Post Modified Date',
					args: { field: 'modified' },
					type: 'string',
				},
				{
					label: 'Post Link',
					args: { field: 'link' },
					type: 'string',
				},
			] );
		} );

		it( 'should return an empty array when the Date block is selected but no postId context is provided', () => {
			const select = ( () => ( {
				getSelectedBlock: () => ( {
					name: 'core/post-date',
				} ),
			} ) ) as unknown as BindingSelect;

			const fields = postDataBindings.getFieldsList( {
				context: { postType: 'post' },
				select,
			} );

			expect( fields ).toEqual( [] );
		} );

		it( 'should return an empty array when any other block than the Date block is selected', () => {
			const select = ( () => ( {
				getSelectedBlock: () => ( {
					name: 'core/paragraph',
				} ),
			} ) ) as unknown as BindingSelect;

			const fields = postDataBindings.getFieldsList( {
				context: { postId: 123, postType: 'post' },
				select,
			} );

			expect( fields ).toEqual( [] );
		} );
	} );

	describe( 'canUserEditValue', () => {
		const select = ( ( store: unknown ) =>
			store === blockEditorStore
				? {
						getSelectedBlockClientId: () => '123abc456',
						getBlockName: () => 'core/post-date',
					}
				: { canUser: () => true } ) as unknown as BindingSelect;
		const context = { postId: 123, postType: 'post' };

		it( 'should return true when the user can edit the post', () => {
			expect(
				postDataBindings.canUserEditValue( { select, context } )
			).toBe( true );
		} );

		it( 'should return false when the post is read-only', () => {
			expect(
				postDataBindings.canUserEditValue( {
					select,
					context: { ...context, postIsReadOnly: true },
				} )
			).toBe( false );
		} );
	} );
} );
