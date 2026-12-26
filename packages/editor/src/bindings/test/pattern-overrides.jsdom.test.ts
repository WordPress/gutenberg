import { describe, expect, it } from 'vitest';
import patternOverridesBindings from '../pattern-overrides';
import type { BindingSelect } from '../types';

describe( 'pattern-overrides bindings', () => {
	const blockAttributes = {
		content: 'original content',
		metadata: {
			name: 'Editable Paragraph',
			bindings: {
				content: { source: 'core/pattern-overrides' },
			},
		},
	};

	const makeSelect = ( attributes: Record< string, unknown > | null ) =>
		( () => ( {
			getBlockAttributes: () => attributes,
		} ) ) as unknown as BindingSelect;

	describe( 'getValues', () => {
		it( 'returns the current attribute value when there is no override', () => {
			const values = patternOverridesBindings.getValues( {
				select: makeSelect( blockAttributes ),
				clientId: 'block-1',
				context: {},
				bindings: {
					content: { source: 'core/pattern-overrides' },
				},
			} );

			expect( values ).toEqual( { content: 'original content' } );
		} );

		it( 'returns the override value when the context provides one', () => {
			const values = patternOverridesBindings.getValues( {
				select: makeSelect( blockAttributes ),
				clientId: 'block-1',
				context: {
					'pattern/overrides': {
						'Editable Paragraph': { content: 'overridden' },
					},
				},
				bindings: {
					content: { source: 'core/pattern-overrides' },
				},
			} );

			expect( values ).toEqual( { content: 'overridden' } );
		} );

		describe( 'overridden image', () => {
			const getUrl = (
				override: Record< string, unknown >,
				sizeSlug: string,
				record?: Record< string, unknown >
			) => {
				const select = ( () => ( {
					getBlockAttributes: () => ( {
						sizeSlug,
						metadata: { name: 'Image' },
					} ),
					getEntityRecord: () => record,
				} ) ) as unknown as BindingSelect;

				return patternOverridesBindings.getValues( {
					select,
					clientId: 'block-1',
					context: { 'pattern/overrides': { Image: override } },
					bindings: { url: { source: 'core/pattern-overrides' } },
				} ).url;
			};
			const override = { id: 1, url: 'image-150x150.jpg' };
			const record = {
				source_url: 'image.jpg',
				media_details: {
					sizes: { medium: { source_url: 'image-300x200.jpg' } },
				},
			};

			it( 'uses the resolution of the pattern block', () => {
				expect( getUrl( override, 'medium', record ) ).toBe(
					'image-300x200.jpg'
				);
			} );

			it( 'uses the full file when the size does not exist', () => {
				expect( getUrl( override, 'full', record ) ).toBe(
					'image.jpg'
				);
			} );

			it( 'keeps the stored URL while the media is not loaded', () => {
				expect( getUrl( override, 'full' ) ).toBe(
					'image-150x150.jpg'
				);
			} );

			it( 'ignores the image id without a URL override', () => {
				expect( getUrl( { id: 1 }, 'full', record ) ).toBeUndefined();
				expect(
					getUrl( { id: 1, url: '' }, 'full', record )
				).toBeUndefined();
			} );

			it( 'keeps the stored URL without an image id', () => {
				expect(
					getUrl( { id: '', url: 'external.jpg' }, 'full', record )
				).toBe( 'external.jpg' );
			} );
		} );

		it( 'does not throw when block attributes are unavailable', () => {
			expect( () =>
				patternOverridesBindings.getValues( {
					select: makeSelect( null ),
					clientId: 'missing-client-id',
					context: {},
					bindings: {
						__default: { source: 'core/pattern-overrides' },
					},
				} )
			).not.toThrow();
		} );
	} );
} );
