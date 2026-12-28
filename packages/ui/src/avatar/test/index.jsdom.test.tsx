import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import warning from '@wordpress/warning';
import { Avatar } from '../index';

vi.mock( import( '@wordpress/warning' ), () => ( { default: vi.fn() } ) );

afterEach( () => vi.useRealTimers() );

it( 'uses the action label when rendered as a link', () => {
	render(
		<Avatar
			name="Alex Morgan"
			aria-label="Open profile"
			render={ ( { children, ...props } ) => (
				<a { ...props } href="/profile">
					{ children }
				</a>
			) }
		/>
	);
	expect(
		screen.getByRole( 'link', { name: 'Open profile' } )
	).toBeInTheDocument();
} );

it( 'passes the loading behavior to the image only', () => {
	const { rerender } = render(
		<Avatar name="Alex Morgan" src="/portrait.png" />
	);
	expect( screen.getByAltText( '' ) ).not.toHaveAttribute( 'loading' );

	rerender(
		<Avatar name="Alex Morgan" src="/portrait.png" loading="lazy" />
	);
	expect( screen.getByAltText( '' ) ).toHaveAttribute( 'loading', 'lazy' );
	expect(
		screen.getByRole( 'img', { name: 'Alex Morgan' } )
	).not.toHaveAttribute( 'loading' );
} );

describe( 'Avatar fallback', () => {
	it.each( [ undefined, '' ] )(
		'shows the fallback immediately with src=%s despite the internal delay',
		( src ) => {
			render( <Avatar name="Alex Morgan" src={ src } /> );
			expect( screen.getByText( 'AM' ) ).toBeInTheDocument();
		}
	);

	it( 'retains the internal delay while an image is loading', () => {
		vi.useFakeTimers();
		render( <Avatar name="Alex Morgan" src="/portrait.png" /> );
		expect( screen.queryByText( 'AM' ) ).not.toBeInTheDocument();
		act( () => vi.advanceTimersByTime( 299 ) );
		expect( screen.queryByText( 'AM' ) ).not.toBeInTheDocument();
		act( () => vi.advanceTimersByTime( 1 ) );
		expect( screen.getByText( 'AM' ) ).toBeInTheDocument();
	} );

	it( 'shows the fallback when an image fails before the delay ends', () => {
		render( <Avatar name="Alex Morgan" src="/portrait.png" /> );
		fireEvent.error( screen.getByAltText( '' ) );
		expect( screen.getByText( 'AM' ) ).toBeInTheDocument();
	} );
} );

describe( 'Avatar initials', () => {
	it( 'updates initials when the name or locale changes', () => {
		const { rerender } = render(
			<Avatar name="Alex Morgan" locale="en" />
		);
		expect( screen.getByText( 'AM' ) ).toBeInTheDocument();
		rerender( <Avatar name="ipek ışık" locale="en" /> );
		expect( screen.getByText( 'II' ) ).toBeInTheDocument();
		rerender( <Avatar name="ipek ışık" locale="tr" /> );
		expect( screen.getByText( 'İI' ) ).toBeInTheDocument();
	} );

	it.each( [
		[ '  Alex   Morgan  ', 'AM' ],
		[ 'Alex', 'A' ],
		[ 'Alex Morgan Smith', 'AS' ],
		[ '\u200BAlex Morgan', 'AM' ],
		[ 'ßeta Jones', 'SJ' ],
		[ 'e\u0301lodie Marie Dubois', 'E\u0301D' ],
		[ '李 小龙', '李小' ],
		[ '👩🏽‍💻 Alex Morgan', '👩🏽‍💻M' ],
	] )(
		'shows complete first and last initials for %s',
		( name, initials ) => {
			render( <Avatar name={ name } /> );
			expect( screen.getByText( initials ) ).toBeInTheDocument();
		}
	);

	it.each( [ undefined, '', '   ', '\u200B' ] )(
		'leaves the fallback empty and warns for a blank name %s',
		( name ) => {
			// Missing names can still reach the component from JavaScript consumers.
			render( <Avatar name={ name! } aria-label="Unknown person" /> );
			expect(
				screen.getByRole( 'img', { name: 'Unknown person' } )
			).toHaveTextContent( '' );
			expect( warning ).toHaveBeenCalledWith(
				'Avatar: `name` has no displayable characters. Provide a name with visible characters for the initials and accessible label.'
			);
		}
	);
} );
