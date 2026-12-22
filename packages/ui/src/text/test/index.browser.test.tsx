import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-react';
import { screen } from '@testing-library/react';
import '@wordpress/theme/design-tokens.css';
import { Text } from '../index';

const STRONG = 'rgb(1, 1, 1)';
const INHERITED = 'rgb(2, 2, 2)';

const style = {
	// eslint-disable-next-line @wordpress/no-setting-ds-tokens -- The strong and normal tokens have the same value, so this fixture gives the strong one its own.
	'--wpds-color-foreground-content-neutral-strong': STRONG,
	color: INHERITED,
} as React.CSSProperties;

const getColor = ( text: string ) =>
	getComputedStyle( screen.getByText( text ) ).color;

describe( 'Text color', () => {
	it( 'depends on the rendered element, not on the variant', async () => {
		await render(
			<div style={ style }>
				<Text>Body variant</Text>
				<Text variant="heading-md">Heading variant</Text>
				<Text render={ <h2 /> }>Body heading element</Text>
				<Text variant="heading-md" render={ <h2 /> }>
					Heading element
				</Text>
			</div>
		);

		expect( getColor( 'Body variant' ) ).toBe( INHERITED );
		expect( getColor( 'Heading variant' ) ).toBe( INHERITED );
		expect( getColor( 'Body heading element' ) ).toBe( STRONG );
		expect( getColor( 'Heading element' ) ).toBe( STRONG );
	} );
} );
