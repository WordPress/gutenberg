import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from '@wordpress/element';
import type { GlobalStylesConfig } from '@wordpress/global-styles-engine';
import { ENTER, SPACE } from '@wordpress/keycodes';
import { GlobalStylesContext } from '../../context';
import Variation from '../variation';

globalThis.wpVitest.mockMatchMedia();
globalThis.wpVitest.mockResizeObserver();

const variationWithBase = ( title: string, color: string ) => ( {
	title,
	settings: {
		color: {
			palette: { theme: [ { slug: 'base', color, name: 'Base' } ] },
		},
	},
} );

const warm = variationWithBase( 'Warm', '#fbf7f0' );
const night = variationWithBase( 'Night', '#141414' );
const forest = variationWithBase( 'Forest', '#2f4f2f' );

// Styles that match none of the variations.
const noStyles = { styles: {}, settings: {} };

/**
 * Renders a card for each variation, and keeps the chosen one as the site's styles.
 *
 * @param props             Component props.
 * @param props.initialUser The site's styles before any choice.
 * @param props.onChange    Called with each chosen variation.
 */
function Cards( {
	initialUser,
	onChange,
}: {
	initialUser: GlobalStylesConfig;
	onChange: ( config: GlobalStylesConfig ) => void;
} ) {
	const [ user, setUser ] = useState( initialUser );
	return (
		<GlobalStylesContext.Provider
			value={ {
				user,
				base: noStyles,
				merged: user,
				onChange: ( config ) => {
					setUser( config );
					onChange( config );
				},
			} }
		>
			{ [ warm, night, forest ].map( ( variation ) => (
				<Variation key={ variation.title } variation={ variation }>
					{ () => null }
				</Variation>
			) ) }
		</GlobalStylesContext.Provider>
	);
}

const chosenCards = () =>
	screen
		.getAllByRole( 'button' )
		.filter( ( card ) => card.getAttribute( 'aria-current' ) === 'true' )
		.map( ( card ) => card.getAttribute( 'aria-label' ) );

/**
 * Presses a key on the card with the given name.
 *
 * @param name    The card's name.
 * @param key     The key's `key` value.
 * @param keyCode The key's code.
 * @return Whether the key's default action was prevented.
 */
function press( name: string, key: string, keyCode: number ) {
	return ! fireEvent.keyDown( screen.getByRole( 'button', { name } ), {
		key,
		keyCode,
	} );
}

const keys = [
	{ name: 'Enter', key: 'Enter', keyCode: ENTER },
	{ name: 'Space', key: ' ', keyCode: SPACE },
];

describe( 'Variation', () => {
	it.each( keys )(
		'chooses a variation with $name when none is chosen, without the key’s default action',
		( { key, keyCode } ) => {
			const onChange = vi.fn();
			render( <Cards initialUser={ noStyles } onChange={ onChange } /> );

			expect( chosenCards() ).toEqual( [] );

			const prevented = press( 'Night', key, keyCode );

			expect( prevented ).toBe( true );
			expect( onChange.mock.calls ).toEqual( [ [ night ] ] );
			expect( chosenCards() ).toEqual( [ 'Night' ] );
		}
	);

	it.each( keys )(
		'switches the chosen variation with $name',
		( { key, keyCode } ) => {
			const onChange = vi.fn();
			render( <Cards initialUser={ warm } onChange={ onChange } /> );

			expect( chosenCards() ).toEqual( [ 'Warm' ] );

			press( 'Forest', key, keyCode );
			expect( chosenCards() ).toEqual( [ 'Forest' ] );

			press( 'Night', key, keyCode );
			expect( chosenCards() ).toEqual( [ 'Night' ] );

			press( 'Warm', key, keyCode );
			expect( chosenCards() ).toEqual( [ 'Warm' ] );

			expect( onChange.mock.calls ).toEqual( [
				[ forest ],
				[ night ],
				[ warm ],
			] );
		}
	);
} );

describe( 'Variation disabled', () => {
	/**
	 * Renders disabled cards for each variation, with Warm chosen.
	 *
	 * @param onChange Called with each chosen variation.
	 */
	function setUpDisabledCards( onChange = vi.fn() ) {
		render(
			<GlobalStylesContext.Provider
				value={ {
					user: warm,
					base: noStyles,
					merged: warm,
					onChange,
				} }
			>
				{ [ warm, night, forest ].map( ( variation ) => (
					<Variation
						key={ variation.title }
						variation={ variation }
						disabled
					>
						{ () => null }
					</Variation>
				) ) }
			</GlobalStylesContext.Provider>
		);
	}

	it( 'marks every card as disabled and takes it out of the Tab order', () => {
		setUpDisabledCards();

		const cards = screen.getAllByRole( 'button' );

		expect( cards ).toHaveLength( 3 );
		for ( const card of cards ) {
			expect( card ).toHaveAttribute( 'aria-disabled', 'true' );
			expect( card ).toHaveAttribute( 'tabindex', '-1' );
		}
	} );

	it( 'ignores clicks, Enter and Space', () => {
		const onChange = vi.fn();
		setUpDisabledCards( onChange );

		fireEvent.click( screen.getByRole( 'button', { name: 'Night' } ) );
		for ( const { key, keyCode } of keys ) {
			press( 'Forest', key, keyCode );
		}

		expect( onChange ).not.toHaveBeenCalled();
		expect( chosenCards() ).toEqual( [ 'Warm' ] );
	} );

	it( 'still shows which card is chosen', () => {
		setUpDisabledCards();

		expect( chosenCards() ).toEqual( [ 'Warm' ] );
	} );
} );
