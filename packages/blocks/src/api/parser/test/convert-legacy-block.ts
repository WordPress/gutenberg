import { describe, expect, it } from 'vitest';
import { convertLegacyBlockNameAndAttributes } from '../convert-legacy-block';

describe( 'convertLegacyBlockNameAndAttributes', () => {
	describe( 'Cover minimum height', () => {
		it( 'should copy the legacy minimum height to the dimensions block support', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/cover', {
					minHeight: 100,
					minHeightUnit: 'vh',
				} )
			).toEqual( [
				'core/cover',
				{
					minHeight: 100,
					minHeightUnit: 'vh',
					style: { dimensions: { minHeight: '100vh' } },
				},
			] );
		} );

		it( 'should default to pixels when no unit is set', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/cover',
				{ minHeight: 300 }
			);

			expect( attributes.style ).toEqual( {
				dimensions: { minHeight: '300px' },
			} );
		} );

		it( 'should keep other styles', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/cover',
				{
					minHeight: 50,
					minHeightUnit: '%',
					style: {
						color: { text: '#000' },
						dimensions: { aspectRatio: '16/9' },
					},
				}
			);

			expect( attributes.style ).toEqual( {
				color: { text: '#000' },
				dimensions: { aspectRatio: '16/9', minHeight: '50%' },
			} );
		} );

		it( 'should not override an existing block support value', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/cover',
				{
					minHeight: 100,
					minHeightUnit: 'vh',
					style: {
						dimensions: { minHeight: 'var:preset|dimension|full' },
					},
				}
			);

			expect( attributes.style ).toEqual( {
				dimensions: { minHeight: 'var:preset|dimension|full' },
			} );
		} );

		it( 'should convert the legacy Cover Image block', () => {
			const [ name, attributes ] = convertLegacyBlockNameAndAttributes(
				'core/cover-image',
				{ minHeight: 400, minHeightUnit: 'px' }
			);

			expect( name ).toBe( 'core/cover' );
			expect( attributes.style ).toEqual( {
				dimensions: { minHeight: '400px' },
			} );
		} );
	} );

	describe( 'Legacy text alignment', () => {
		it( 'should copy the legacy text alignment to the typography block support', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/paragraph', {
					content: 'Hello',
					textAlign: 'center',
				} )
			).toEqual( [
				'core/paragraph',
				{
					content: 'Hello',
					textAlign: 'center',
					style: { typography: { textAlign: 'center' } },
				},
			] );
		} );

		it( 'should keep other typography styles', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/heading',
				{
					textAlign: 'right',
					style: { typography: { fontSize: '20px' } },
				}
			);

			expect( attributes.style ).toEqual( {
				typography: { fontSize: '20px', textAlign: 'right' },
			} );
		} );

		it( 'should not override an existing block support value', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/paragraph',
				{
					textAlign: 'center',
					style: { typography: { textAlign: 'left' } },
				}
			);

			expect( attributes.style ).toEqual( {
				typography: { textAlign: 'left' },
			} );
		} );

		it( 'should not change blocks without the legacy attribute', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/paragraph', {
					content: 'Hello',
				} )
			).toEqual( [ 'core/paragraph', { content: 'Hello' } ] );
		} );
	} );

	describe( 'Button width and border radius', () => {
		it( 'should copy the legacy width to the dimensions block support', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/button', {
					text: 'Click',
					width: 50,
				} )
			).toEqual( [
				'core/button',
				{
					text: 'Click',
					width: 50,
					style: { dimensions: { width: '50%' } },
				},
			] );
		} );

		it( 'should copy the legacy border radius to the border block support', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/button',
				{ text: 'Click', borderRadius: 10 }
			);

			expect( attributes.style ).toEqual( {
				border: { radius: '10px' },
			} );
		} );

		it( 'should not override existing block support values', () => {
			const [ , attributes ] = convertLegacyBlockNameAndAttributes(
				'core/button',
				{
					width: 50,
					borderRadius: 10,
					style: {
						dimensions: { width: '75%' },
						border: { radius: '2px' },
					},
				}
			);

			expect( attributes.style ).toEqual( {
				dimensions: { width: '75%' },
				border: { radius: '2px' },
			} );
		} );

		it( 'should not change other blocks', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/group', {
					width: 50,
					borderRadius: 10,
				} )
			).toEqual( [ 'core/group', { width: 50, borderRadius: 10 } ] );
		} );
	} );

	describe( 'Buttons and Navigation flex layout', () => {
		it( 'should copy the legacy Buttons layout attributes to the flex layout', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/buttons', {
					contentJustification: 'center',
				} )
			).toEqual( [
				'core/buttons',
				{
					contentJustification: 'center',
					layout: { type: 'flex', justifyContent: 'center' },
				},
			] );
		} );

		it( 'should copy the legacy Navigation layout attributes to the flex layout', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/navigation', {
					itemsJustification: 'right',
					orientation: 'vertical',
				} )
			).toEqual( [
				'core/navigation',
				{
					itemsJustification: 'right',
					orientation: 'vertical',
					layout: {
						type: 'flex',
						justifyContent: 'right',
						orientation: 'vertical',
					},
				},
			] );
		} );

		it( 'should not override an existing layout', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/buttons', {
					contentJustification: 'center',
					orientation: 'vertical',
					layout: { type: 'flex', justifyContent: 'left' },
				} )
			).toEqual( [
				'core/buttons',
				{
					contentJustification: 'center',
					orientation: 'vertical',
					layout: {
						type: 'flex',
						justifyContent: 'left',
					},
				},
			] );
		} );
	} );

	describe( 'Latest Posts layout', () => {
		it( 'should copy the legacy grid layout to the layout block support', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/latest-posts', {
					postLayout: 'grid',
					columns: 3,
				} )
			).toEqual( [
				'core/latest-posts',
				{
					postLayout: 'grid',
					columns: 3,
					layout: { type: 'grid', columnCount: 3 },
				},
			] );
		} );

		it( 'should copy the legacy list layout to the layout block support', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/latest-posts', {
					postLayout: 'list',
				} )
			).toEqual( [
				'core/latest-posts',
				{
					postLayout: 'list',
					layout: { type: 'default' },
				},
			] );
		} );

		it( 'should not override an existing layout', () => {
			expect(
				convertLegacyBlockNameAndAttributes( 'core/latest-posts', {
					postLayout: 'grid',
					columns: 2,
					layout: { type: 'flex' },
				} )
			).toEqual( [
				'core/latest-posts',
				{
					postLayout: 'grid',
					columns: 2,
					layout: { type: 'flex' },
				},
			] );
		} );
	} );
} );
