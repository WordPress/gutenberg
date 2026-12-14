import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ENTER, SPACE } from '@wordpress/keycodes';
import { GlobalStylesContext } from '../../context';
import Variation from '../variation';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const warm = {
	title: 'Warm',
	settings: {
		color: {
			palette: {
				theme: [ { slug: 'base', color: '#fbf7f0', name: 'Base' } ],
			},
		},
	},
};

/**
 * Renders a variation card whose choice goes to the given callback.
 *
 * @param onChange Called with the chosen variation.
 */
function setUpCard( onChange: ( config: unknown ) => void ) {
	render(
		<GlobalStylesContext.Provider
			value={ {
				user: { styles: {}, settings: {} },
				base: { styles: {}, settings: {} },
				merged: { styles: {}, settings: {} },
				onChange,
			} }
		>
			<Variation variation={ warm }>{ () => null }</Variation>
		</GlobalStylesContext.Provider>
	);
	return screen.getByRole( 'button', { name: 'Warm' } );
}

describe( 'Variation', () => {
	it.each( [
		[ 'Enter', ENTER ],
		[ 'Space', SPACE ],
	] )(
		'chooses the variation with %s, without the key’s default action',
		( key, keyCode ) => {
			const onChange = vi.fn();
			const card = setUpCard( onChange );

			const notPrevented = fireEvent.keyDown( card, {
				key: key === 'Space' ? ' ' : key,
				keyCode,
			} );

			expect( onChange ).toHaveBeenCalledWith( warm );
			expect( notPrevented ).toBe( false );
		}
	);
} );
