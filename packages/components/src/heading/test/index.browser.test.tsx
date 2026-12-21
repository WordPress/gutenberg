import { describe, expect, test } from 'vitest';
import { screen } from '@testing-library/react';
import { render } from 'vitest-browser-react';
import '@wordpress/theme/design-tokens.css';
import { Heading } from '../';

describe( 'props', () => {
	test( 'should render correctly', async () => {
		await render( <Heading>Code is Poetry</Heading> );
		const heading = screen.getByRole( 'heading' );
		expect( heading.tagName ).toBe( 'H2' );
		expect( heading ).toHaveTextContent( 'Code is Poetry' );
		expect( getComputedStyle( heading ).fontWeight ).toBe( '600' );
	} );

	test( 'should render level as a number', async () => {
		await render( <Heading>Code is Poetry</Heading> );
		await render( <Heading level={ 4 }>Code is Poetry</Heading> );
		expect(
			getComputedStyle( screen.getByRole( 'heading', { level: 2 } ) )
				.fontSize
		).toBe( '25.35px' );
		expect(
			getComputedStyle( screen.getByRole( 'heading', { level: 4 } ) )
				.fontSize
		).toBe( '16.25px' );
	} );

	test( 'should render level as a string', async () => {
		await render( <Heading>Code is Poetry</Heading> );
		await render( <Heading level="4">Code is Poetry</Heading> );
		expect(
			getComputedStyle( screen.getByRole( 'heading', { level: 2 } ) )
				.fontSize
		).toBe( '25.35px' );
		expect(
			getComputedStyle( screen.getByRole( 'heading', { level: 4 } ) )
				.fontSize
		).toBe( '16.25px' );
	} );

	test( 'should use the strong content color unless a color is passed', async () => {
		await render(
			<div
				style={
					{
						// eslint-disable-next-line @wordpress/no-setting-ds-tokens -- This fixture supplies the token consumed by Heading.
						'--wpds-color-foreground-content-neutral-strong':
							'rgb(1, 2, 3)',
					} as React.CSSProperties
				}
			>
				<Heading>Default</Heading>
				<Heading color="rgb(4, 5, 6)">Custom</Heading>
			</div>
		);
		expect( getComputedStyle( screen.getByText( 'Default' ) ).color ).toBe(
			'rgb(1, 2, 3)'
		);
		expect( getComputedStyle( screen.getByText( 'Custom' ) ).color ).toBe(
			'rgb(4, 5, 6)'
		);
	} );

	test( 'should allow as prop', async () => {
		await render(
			<Heading level="1" as="span">
				Code is Poetry
			</Heading>
		);
		expect( screen.getByRole( 'heading' ).tagName ).toBe( 'SPAN' );
	} );

	test( 'should render a11y props when not using a semantic element', async () => {
		await render(
			<Heading level="3" as="div">
				Code is Poetry
			</Heading>
		);
		expect(
			screen.getByRole( 'heading', { level: 3 } )
		).toBeInTheDocument();
	} );

	test( 'should not render a11y props when using a semantic element', async () => {
		await render(
			<Heading level="1" as="h4">
				Code is Poetry
			</Heading>
		);
		expect( screen.getByRole( 'heading' ) ).not.toHaveAttribute( 'role' );
		expect( screen.getByRole( 'heading' ) ).not.toHaveAttribute(
			'aria-level'
		);
	} );
} );
