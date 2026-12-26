import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import useHasFixedOrientation from '../use-has-fixed-orientation';

vi.mock( import( '@wordpress/block-editor' ), ( () => ( {
	useSettings: vi.fn( () => [ undefined ] ),
} ) ) as never );

vi.mock( import( '@wordpress/global-styles-engine' ), ( () => ( {
	privateApis: {},
} ) ) as never );

vi.mock( import( '../../../lock-unlock' ), ( () => ( {
	unlock: () => ( {
		getResponsiveMediaQueries: () => ( {
			'@tablet': '@media (480px < width <= 782px)',
			'@mobile': '@media (width <= 480px)',
		} ),
	} ),
} ) ) as never );

describe( 'useHasFixedOrientation', () => {
	it.each( [
		[ 'a horizontal menu', undefined, undefined, true ],
		[ 'a vertical menu', { orientation: 'vertical' }, undefined, true ],
		[
			'a viewport that turns the menu horizontal',
			{ orientation: 'vertical' },
			{ '@mobile': { layout: { orientation: 'horizontal' } } },
			false,
		],
		[
			'a viewport that resets the orientation',
			{ orientation: 'vertical' },
			{ '@tablet': { layout: { orientation: null } } },
			false,
		],
		[
			'a viewport that overrides another layout setting',
			{ orientation: 'vertical' },
			{ '@mobile': { layout: { justifyContent: 'center' } } },
			true,
		],
		[
			'a viewport that resets the orientation of a horizontal menu',
			undefined,
			{ '@tablet': { layout: { orientation: null } } },
			true,
		],
		[
			'a viewport that turns a horizontal menu vertical',
			{ orientation: 'horizontal' },
			{ '@mobile': { layout: { orientation: 'vertical' } } },
			false,
		],
	] )( 'handles %s', ( _description, layout, style, expected ) => {
		const { result } = renderHook( () =>
			useHasFixedOrientation( layout, style )
		);

		expect( result.current ).toBe( expected );
	} );
} );
