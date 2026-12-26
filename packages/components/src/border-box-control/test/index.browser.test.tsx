import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-react';
import { isRTL } from '@wordpress/i18n';
import { BorderBoxControl } from '..';

// Mock `isRTL` so the tests can switch the control order without touching locale data.
vi.mock( import( '@wordpress/i18n' ), async ( importOriginal ) => {
	const original = await importOriginal();
	return {
		...original,
		isRTL: vi.fn( () => false ),
	};
} );
const mockedIsRTL = vi.mocked( isRTL );

const LEFT_COLOR = 'rgb(189, 133, 0)';
const RIGHT_COLOR = 'rgb(230, 80, 84)';

const borders = {
	top: { color: '#f6f7f7', style: 'solid', width: '1px' },
	right: { color: '#e65054', style: 'solid', width: '1px' },
	bottom: { color: '#72aee6', style: 'solid', width: '1px' },
	left: { color: '#bd8500', style: 'solid', width: '1px' },
};

async function getVisualizerStyle( dir: 'ltr' | 'rtl' ) {
	mockedIsRTL.mockReturnValue( dir === 'rtl' );

	const { container } = await render(
		<div dir={ dir }>
			<BorderBoxControl
				label="Border Box"
				colors={ [ { name: 'Gray', color: '#f6f7f7' } ] }
				value={ borders }
				onChange={ () => {} }
			/>
		</div>
	);

	const visualizer = container.querySelector(
		'[style*="--wp-components-border-box-visualizer-left"]'
	);
	expect( visualizer ).not.toBeNull();

	return getComputedStyle( visualizer! );
}

describe( 'BorderBoxControl visualizer', () => {
	it.each( [ 'ltr', 'rtl' ] as const )(
		'should keep the left and right borders on their physical sides in %s',
		async ( dir ) => {
			const style = await getVisualizerStyle( dir );

			expect( style.borderLeftColor ).toBe( LEFT_COLOR );
			expect( style.borderRightColor ).toBe( RIGHT_COLOR );
		}
	);
} );
