import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useSettings, useStyleOverride } from '@wordpress/block-editor';
import useLayoutCustomProperties from '../use-layout-custom-properties';

const mockGetResponsiveMediaQueries = vi.fn();

vi.mock( import( '@wordpress/block-editor' ), ( () => ( {
	useSettings: vi.fn(),
	useStyleOverride: vi.fn(),
} ) ) as never );

vi.mock( import( '@wordpress/global-styles-engine' ), ( () => ( {
	privateApis: {},
} ) ) as never );

vi.mock( import( '../../../lock-unlock' ), ( () => ( {
	unlock: () => ( {
		getResponsiveMediaQueries: ( ...args: unknown[] ) =>
			mockGetResponsiveMediaQueries( ...args ),
	} ),
} ) ) as never );

describe( 'Navigation layout custom properties', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		vi.mocked( useSettings ).mockReturnValue( [
			{ mobile: 480, tablet: 782 },
		] as never );
		mockGetResponsiveMediaQueries.mockReturnValue( {
			'@tablet': '@media (480px < width <= 782px)',
			'@mobile': '@media (width <= 480px)',
		} );
	} );

	describe( 'vertical layouts', () => {
		it.each( [
			[ 'left', 'initial', 'flex-start' ],
			[ 'center', 'center', 'center' ],
			[ 'right', 'flex-end', 'flex-end' ],
			[ 'space-between', 'space-between', 'flex-start' ],
		] )(
			'reproduces the vertical %s class cascade',
			( justifyContent, justify, align ) => {
				renderHook( () =>
					useLayoutCustomProperties( {
						clientId: 'test',
						style: {
							'@mobile': {
								layout: {
									orientation: 'vertical',
									justifyContent,
									flexWrap: 'nowrap',
								},
							},
						},
					} )
				);

				const { css } = vi
					.mocked( useStyleOverride )
					.mock.calls.at( -1 )![ 0 ] as {
					css: string;
				};
				expect( css ).toContain(
					'--navigation-layout-direction: column;'
				);
				expect( css ).toContain( '--navigation-layout-wrap: nowrap;' );
				expect( css ).toContain(
					`--navigation-layout-justify: ${ justify };`
				);
				expect( css ).toContain(
					`--navigation-layout-align: ${ align };`
				);
			}
		);
	} );

	describe( 'horizontal layouts', () => {
		it.each( [
			[ 'left', 'flex-start' ],
			[ 'center', 'center' ],
			[ 'right', 'flex-end' ],
			[ 'space-between', 'space-between' ],
			[ 'space-around', 'space-around' ],
			[ 'space-evenly', 'space-evenly' ],
		] )( 'maps %s justification to %s', ( justifyContent, justify ) => {
			renderHook( () =>
				useLayoutCustomProperties( {
					clientId: 'test',
					style: {
						'@mobile': {
							layout: { justifyContent },
						},
					},
				} )
			);

			const { css } = vi
				.mocked( useStyleOverride )
				.mock.calls.at( -1 )![ 0 ] as {
				css: string;
			};
			expect( css ).toContain(
				`--navigation-layout-justification-setting: ${ justify };`
			);
			expect( css ).toContain(
				`--navigation-layout-justify: ${ justify };`
			);
		} );
	} );

	describe( 'responsive styles', () => {
		it( 'merges viewport overrides with the base layout', () => {
			renderHook( () =>
				useLayoutCustomProperties( {
					clientId: 'test',
					layout: {
						justifyContent: 'right',
						flexWrap: 'nowrap',
					},
					style: {
						'@mobile': {
							layout: { orientation: 'vertical' },
						},
					},
				} )
			);

			expect( useStyleOverride ).toHaveBeenCalledWith( {
				css: '@media (width <= 480px){#block-test {--navigation-layout-justification-setting: flex-end;--navigation-layout-direction: column;--navigation-layout-wrap: nowrap;--navigation-layout-justify: flex-end;--navigation-layout-align: flex-end;}}',
			} );
		} );

		it( 'uses default values for explicit viewport resets', () => {
			renderHook( () =>
				useLayoutCustomProperties( {
					clientId: 'test',
					layout: { justifyContent: 'right' },
					style: {
						'@tablet': {
							layout: { justifyContent: null },
						},
					},
				} )
			);

			expect( useStyleOverride ).toHaveBeenCalledWith( {
				css: expect.stringContaining(
					'--navigation-layout-justify: flex-start;'
				),
			} );
		} );

		it( 'does not emit styles without a viewport layout override', () => {
			renderHook( () =>
				useLayoutCustomProperties( {
					clientId: 'test',
					style: {
						'@mobile': { spacing: { blockGap: '10px' } },
					},
				} )
			);

			expect( useStyleOverride ).toHaveBeenCalledWith( { css: '' } );
		} );
	} );
} );
